<?php

namespace App\Services;

use App\Models\Admin;
use App\Models\Group;
use App\Models\GroupMember;
use App\Models\GroupStatusHistory;
use App\Models\Guide;
use App\Models\GuideAssignment;
use App\Models\GuideHonorHistory;
use App\Models\Setting;
use App\Services\SlotCapacityService;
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
            $totalHonor = (int) $guide->assignments->whereIn('payment_status', ['SUDAH_DIBAYAR', 'DIBAYAR'])->sum('rate');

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

        $configuredRate = Setting::get('guideHonorRate');
        $resolvedRate = array_key_exists('rate', $data) && $data['rate'] !== null
            ? (int) $data['rate']
            : (is_numeric($configuredRate) ? (int) $configuredRate : 0);

        return Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => $guideCode,
            'name' => $data['name'],
            'phone' => $data['phone'],
            'rate' => $resolvedRate,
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
        if (GuideHonorHistory::where('guide_id', $guide->id)->exists()) {
            throw new \InvalidArgumentException('Pemandu memiliki riwayat pembayaran honor tercatat dan tidak dapat dihapus. Ubah status menjadi TIDAK_AKTIF.');
        }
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

            $duplicateGuideGroup = GuideAssignment::where('guide_id', $guide->id)
                ->where('group_id', $data['group_id'])
                ->whereIn('assignment_status', ['DITUGASKAN', 'SELESAI'])
                ->exists();

            if ($duplicateGuideGroup) {
                throw new \InvalidArgumentException('Pemandu ini sudah memiliki penugasan pada kelompok yang sama.');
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
                    if (in_array($prevAssignment->payment_status, ['BELUM_DIBAYAR', 'BELUM_DIPROSES'], true)) {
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

            $systemRateMode = Setting::get('guideHonorRateMode', 'PER_GUIDE');
            $systemRate = Setting::get('guideHonorRate');
            if ($systemRateMode === 'SYSTEM' && is_numeric($systemRate) && (int) $systemRate > 0) {
                $honorRate = (int) $systemRate;
            } elseif ($guide->rate !== null && (int) $guide->rate > 0) {
                $honorRate = (int) $guide->rate;
            } else {
                $honorRate = is_numeric($systemRate) ? (int) $systemRate : 0;
            }

            $actualGroupParticipants = (int) GroupMember::with('reservation')
                ->where('group_id', $data['group_id'])
                ->get()
                ->filter(fn ($m) => $m->reservation && !in_array($m->reservation->reservation_status, SlotCapacityService::INACTIVE_RESERVATION_STATUSES, true))
                ->sum(fn ($m) => (int) ($m->reservation?->participant_count ?? $m->participant_count));

            $assignment = GuideAssignment::create([
                'id' => (string) Str::uuid(),
                'guide_id' => $guide->id,
                'group_id' => $data['group_id'],
                'schedule_id' => $data['schedule_id'],
                'assignment_date' => $data['assignment_date'],
                'start_time' => $data['start_time'],
                'participant_count' => $actualGroupParticipants > 0 ? $actualGroupParticipants : ($data['participant_count'] ?? 0),
                'rate' => $honorRate,
                'assignment_status' => 'DITUGASKAN',
                'payment_status' => 'BELUM_DIBAYAR',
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
        return GuideAssignment::with([
            'guide',
            'group.members.reservation.payment',
            'schedule',
            'honorHistories',
        ])
            ->orderBy('assignment_date', 'desc')
            ->orderBy('start_time', 'desc')
            ->orderBy('created_at', 'desc')
            ->get()
            ->toArray();
    }

    public function getHonorSummary(): array
    {
        $assignments = GuideAssignment::all();
        $validAssignments = $assignments->filter(fn ($a) => $a->assignment_status !== 'DIBATALKAN');
        $unpaidAssignments = $validAssignments->filter(fn ($a) => in_array($a->payment_status, ['BELUM_DIBAYAR', 'BELUM_DIPROSES'], true));
        $readyToPayAssignments = $unpaidAssignments->filter(fn ($a) => $a->assignment_status === 'SELESAI');
        $paidAssignments = $assignments->filter(fn ($a) => in_array($a->payment_status, ['SUDAH_DIBAYAR', 'DIBAYAR'], true));

        return [
            'total_honor' => (int) $validAssignments->sum('rate'),
            'total_unpaid' => (int) $unpaidAssignments->sum('rate'),
            'ready_to_pay_amount' => (int) $readyToPayAssignments->sum('rate'),
            'total_paid' => (int) $paidAssignments->sum('rate'),
            'total_count' => $validAssignments->count(),
            'unpaid_count' => $unpaidAssignments->count(),
            'ready_to_pay_count' => $readyToPayAssignments->count(),
            'paid_count' => $paidAssignments->count(),
            'cancelled_count' => $assignments->where('assignment_status', 'DIBATALKAN')->count(),
        ];
    }

    public function getHonorRateConfig(): array
    {
        $rawRate = Setting::get('guideHonorRate');
        $mode = Setting::get('guideHonorRateMode', 'PER_GUIDE');

        return [
            'guideHonorRate' => is_numeric($rawRate) ? (int) $rawRate : null,
            'guideHonorRateMode' => in_array($mode, ['PER_GUIDE', 'SYSTEM'], true) ? $mode : 'PER_GUIDE',
        ];
    }

    public function updateHonorPayment(string $assignmentId, array $data, ?Admin $admin = null): GuideAssignment
    {
        return DB::transaction(function () use ($assignmentId, $data, $admin) {
            $assignment = GuideAssignment::lockForUpdate()->findOrFail($assignmentId);

            $rawStatus = strtoupper((string) ($data['payment_status'] ?? ''));
            $normalizedStatus = match ($rawStatus) {
                'DIBAYAR', 'SUDAH_DIBAYAR' => 'SUDAH_DIBAYAR',
                'BELUM_DIPROSES', 'BELUM_DIBAYAR' => 'BELUM_DIBAYAR',
                'DIBATALKAN' => 'DIBATALKAN',
                default => throw new \InvalidArgumentException('Status pembayaran honor tidak valid.'),
            };

            if ($normalizedStatus === 'SUDAH_DIBAYAR') {
                if ($assignment->assignment_status !== 'SELESAI') {
                    throw new \InvalidArgumentException('Honor baru dapat diproses setelah status tugas pemandu SELESAI.');
                }

                if (in_array($assignment->payment_status, ['SUDAH_DIBAYAR', 'DIBAYAR'], true)) {
                    throw new \InvalidArgumentException('Pembayaran honor untuk penugasan ini sudah tercatat dan tidak dapat diubah.');
                }

                $paidAt = now();
                $paymentDate = !empty($data['payment_date']) ? $data['payment_date'] : $paidAt->toDateString();
                $paymentMethod = !empty($data['payment_method']) ? strtoupper((string) $data['payment_method']) : 'TUNAI';
                $paymentNote = $data['payment_note'] ?? null;
                $recordedById = $admin?->id;
                $recordedByName = $admin?->name ?? 'Admin';

                $assignment->payment_status = 'SUDAH_DIBAYAR';
                $assignment->payment_date = $paymentDate;
                $assignment->payment_method = $paymentMethod;
                $assignment->payment_note = $paymentNote;
                $assignment->paid_at = $paidAt;
                $assignment->paid_by = $recordedById;
                $assignment->paid_by_name = $recordedByName;
                $assignment->save();

                GuideHonorHistory::create([
                    'id' => (string) Str::uuid(),
                    'guide_assignment_id' => $assignment->id,
                    'guide_id' => $assignment->guide_id,
                    'group_id' => $assignment->group_id,
                    'amount' => (int) $assignment->rate,
                    'payment_status' => 'SUDAH_DIBAYAR',
                    'payment_date' => $paymentDate,
                    'payment_method' => $paymentMethod,
                    'note' => $paymentNote,
                    'recorded_by_id' => $recordedById,
                    'recorded_by_name' => $recordedByName,
                    'paid_at' => $paidAt,
                ]);
            } elseif ($normalizedStatus === 'DIBATALKAN') {
                if (in_array($assignment->payment_status, ['SUDAH_DIBAYAR', 'DIBAYAR'], true)) {
                    throw new \InvalidArgumentException('Honor yang sudah dibayar tidak dapat dibatalkan.');
                }
                $assignment->payment_status = 'DIBATALKAN';
                $assignment->assignment_status = 'DIBATALKAN';
                $assignment->save();
            } else {
                if (in_array($assignment->payment_status, ['SUDAH_DIBAYAR', 'DIBAYAR'], true)) {
                    throw new \InvalidArgumentException('Riwayat pembayaran honor yang sudah tercatat tidak dapat dihapus atau dikembalikan.');
                }
                $assignment->payment_status = 'BELUM_DIBAYAR';
                $assignment->save();
            }

            if (in_array($normalizedStatus, ['SUDAH_DIBAYAR', 'DIBATALKAN'], true)) {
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

            return $assignment->load(['guide', 'group.members.reservation.payment', 'schedule', 'honorHistories']);
        });
    }
}
