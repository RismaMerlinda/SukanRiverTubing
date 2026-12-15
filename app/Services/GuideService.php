<?php

namespace App\Services;

use App\Models\GroupStatusHistory;
use App\Models\Guide;
use App\Models\GuideAssignment;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GuideService
{
    public function listGuides(?string $scheduleId = null): array
    {
        $guides = Guide::with([
            'assignments' => fn ($q) => $q->with('group')->orderBy('assigned_at', 'desc'),
        ])->withCount('assignments')->orderBy('name')->get();

        return $guides->map(function (Guide $guide) use ($scheduleId) {
            $activeAssignment = $guide->assignments->firstWhere('assignment_status', 'DITUGASKAN');
            $completedAssignments = $guide->assignments->where('assignment_status', 'SELESAI')->count();
            $totalHonor = (int) $guide->assignments->where('payment_status', 'DIBAYAR')->sum('rate');

            $availableForSchedule = true;
            $unavailableReason = null;

            if ($guide->status === 'TIDAK_AKTIF') {
                $availableForSchedule = false;
                $unavailableReason = 'Guide sedang tidak aktif.';
            } elseif ($scheduleId) {
                $assignedOnSameSchedule = $guide->assignments->first(
                    fn ($a) => $a->schedule_id === $scheduleId && $a->assignment_status === 'DITUGASKAN'
                );
                if ($assignedOnSameSchedule) {
                    $availableForSchedule = false;
                    $groupCode = $assignedOnSameSchedule->group?->group_code;
                    $unavailableReason = $groupCode
                        ? "Guide sudah ditugaskan pada jadwal yang sama ({$groupCode})."
                        : 'Guide sudah ditugaskan pada jadwal yang sama.';
                }
            }

            return [
                'id' => $guide->id,
                'guide_code' => $guide->guide_code,
                'name' => $guide->name,
                'phone' => $guide->phone,
                'rate' => (int) $guide->rate,
                'status' => $guide->status,
                'notes' => $guide->notes,
                'created_at' => $guide->created_at,
                'assignments_count' => $guide->assignments_count,
                'completed_assignments' => $completedAssignments,
                'total_honor' => $totalHonor,
                'current_assignment' => $activeAssignment ? [
                    'id' => $activeAssignment->id,
                    'group_id' => $activeAssignment->group_id,
                    'group_code' => $activeAssignment->group?->group_code,
                    'schedule_id' => $activeAssignment->schedule_id,
                    'assignment_date' => $activeAssignment->assignment_date,
                    'start_time' => $activeAssignment->start_time,
                    'participant_count' => $activeAssignment->participant_count,
                ] : null,
                'available_for_schedule' => $availableForSchedule,
                'unavailable_reason' => $unavailableReason,
            ];
        })->toArray();
    }

    public function createGuide(array $data): Guide
    {
        if (!empty($data['guide_code'])) {
            $guideCode = $data['guide_code'];
        } else {
            $seq = Guide::count() + 1;
            $guideCode = sprintf('G-%03d', $seq);
            while (Guide::where('guide_code', $guideCode)->exists()) {
                $seq++;
                $guideCode = sprintf('G-%03d', $seq);
            }
        }

        return Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => $guideCode,
            'name' => $data['name'],
            'phone' => $data['phone'],
            'rate' => $data['rate'] ?? 100000,
            'status' => $data['status'] ?? 'TERSEDIA',
            'notes' => $data['notes'] ?? null,
        ]);
    }

    public function updateGuide(string $id, array $data): Guide
    {
        $guide = Guide::findOrFail($id);
        $guide->update($data);
        return $guide;
    }

    public function deleteGuide(string $id): void
    {
        $guide = Guide::findOrFail($id);
        $guide->delete();
    }

    public function assignGuide(array $data, string $changedBy = 'Admin'): GuideAssignment
    {
        return DB::transaction(function () use ($data, $changedBy) {
            $guide = Guide::lockForUpdate()->findOrFail($data['guide_id']);
            $replace = !empty($data['replace']);

            if ($guide->status === 'TIDAK_AKTIF') {
                throw new \InvalidArgumentException('Pemandu berstatus TIDAK_AKTIF tidak dapat ditugaskan.');
            }

            $duplicateSchedule = GuideAssignment::where('guide_id', $guide->id)
                ->where('schedule_id', $data['schedule_id'])
                ->where('assignment_status', 'DITUGASKAN')
                ->where('group_id', '!=', $data['group_id'])
                ->exists();

            if ($duplicateSchedule) {
                throw new \InvalidArgumentException('Pemandu ini sudah ditugaskan pada jadwal yang sama.');
            }

            $existingActiveAssignments = GuideAssignment::where('group_id', $data['group_id'])
                ->where('assignment_status', 'DITUGASKAN')
                ->lockForUpdate()
                ->get();

            if ($existingActiveAssignments->isNotEmpty()) {
                if (!$replace) {
                    throw new \InvalidArgumentException('Kloter ini sudah memiliki pemandu yang aktif bertugas.');
                }

                foreach ($existingActiveAssignments as $prevAssignment) {
                    if ($prevAssignment->guide_id === $guide->id) {
                        throw new \InvalidArgumentException('Pemandu ini sudah ditugaskan pada kloter ini.');
                    }
                    $prevAssignment->assignment_status = 'DIBATALKAN';
                    if ($prevAssignment->payment_status === 'BELUM_DIPROSES') {
                        $prevAssignment->payment_status = 'DIBATALKAN';
                    }
                    $prevAssignment->save();

                    $hasOtherActive = GuideAssignment::where('guide_id', $prevAssignment->guide_id)
                        ->where('id', '!=', $prevAssignment->id)
                        ->where('assignment_status', 'DITUGASKAN')
                        ->exists();

                    if (!$hasOtherActive) {
                        $prevGuide = Guide::lockForUpdate()->find($prevAssignment->guide_id);
                        if ($prevGuide && $prevGuide->status === 'DITUGASKAN') {
                            $prevGuide->status = 'TERSEDIA';
                            $prevGuide->save();
                        }
                    }
                }
            }

            $assignment = GuideAssignment::create([
                'id' => (string) Str::uuid(),
                'guide_id' => $guide->id,
                'group_id' => $data['group_id'],
                'schedule_id' => $data['schedule_id'],
                'assignment_date' => $data['assignment_date'],
                'start_time' => $data['start_time'],
                'participant_count' => $data['participant_count'] ?? 7,
                'rate' => $guide->rate,
                'assignment_status' => 'DITUGASKAN',
                'payment_status' => 'BELUM_DIPROSES',
            ]);

            $guide->status = 'DITUGASKAN';
            $guide->save();

            GroupStatusHistory::create([
                'id' => (string) Str::uuid(),
                'group_id' => $data['group_id'],
                'change_type' => 'GUIDE',
                'previous_status' => $existingActiveAssignments->isNotEmpty() ? 'REPLACED' : null,
                'new_status' => $guide->guide_code,
                'changed_by' => $changedBy,
                'note' => $existingActiveAssignments->isNotEmpty()
                    ? "Pemandu diganti menjadi {$guide->name} ({$guide->guide_code})."
                    : "Pemandu ditugaskan: {$guide->name} ({$guide->guide_code}).",
            ]);

            return $assignment->load(['guide', 'group', 'schedule']);
        });
    }

    public function getHonorList(): array
    {
        return GuideAssignment::with(['guide', 'group', 'schedule'])
            ->orderBy('assignment_date', 'desc')
            ->orderBy('start_time', 'desc')
            ->get()
            ->toArray();
    }

    public function updateHonorPayment(string $assignmentId, string $status): GuideAssignment
    {
        return DB::transaction(function () use ($assignmentId, $status) {
            $assignment = GuideAssignment::lockForUpdate()->findOrFail($assignmentId);
            $assignment->payment_status = $status;

            if ($status === 'DIBAYAR') {
                $assignment->completed_at = $assignment->completed_at ?? now();
                $assignment->assignment_status = 'SELESAI';
            } elseif ($status === 'DIBATALKAN') {
                $assignment->assignment_status = 'DIBATALKAN';
            }
            $assignment->save();

            if (in_array($status, ['DIBAYAR', 'DIBATALKAN'], true)) {
                $hasOtherActive = GuideAssignment::where('guide_id', $assignment->guide_id)
                    ->where('id', '!=', $assignment->id)
                    ->where('assignment_status', 'DITUGASKAN')
                    ->exists();

                if (!$hasOtherActive) {
                    $guide = Guide::lockForUpdate()->find($assignment->guide_id);
                    if ($guide && $guide->status === 'DITUGASKAN') {
                        $guide->status = 'TERSEDIA';
                        $guide->save();
                    }
                }
            }

            return $assignment;
        });
    }
}
