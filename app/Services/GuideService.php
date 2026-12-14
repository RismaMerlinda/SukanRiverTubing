<?php

namespace App\Services;

use App\Models\Guide;
use App\Models\GuideAssignment;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GuideService
{
    public function listGuides(): array
    {
        return Guide::withCount('assignments')->orderBy('name')->get()->toArray();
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

    public function assignGuide(array $data): GuideAssignment
    {
        return DB::transaction(function () use ($data) {
            $guide = Guide::lockForUpdate()->findOrFail($data['guide_id']);

            if ($guide->status === 'TIDAK_AKTIF') {
                throw new \InvalidArgumentException('Pemandu berstatus TIDAK_AKTIF tidak dapat ditugaskan.');
            }

            $duplicateSchedule = GuideAssignment::where('guide_id', $guide->id)
                ->where('schedule_id', $data['schedule_id'])
                ->where('assignment_status', 'DITUGASKAN')
                ->exists();

            if ($duplicateSchedule) {
                throw new \InvalidArgumentException('Pemandu ini sudah ditugaskan pada jadwal yang sama.');
            }

            $groupAlreadyAssigned = GuideAssignment::where('group_id', $data['group_id'])
                ->where('assignment_status', 'DITUGASKAN')
                ->exists();

            if ($groupAlreadyAssigned) {
                throw new \InvalidArgumentException('Kloter ini sudah memiliki pemandu yang aktif bertugas.');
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
