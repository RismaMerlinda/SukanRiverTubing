<?php

namespace App\Services;

use App\Models\Group;
use App\Models\GroupMember;
use App\Models\GroupStatusHistory;
use App\Models\Guide;
use App\Models\GuideAssignment;
use App\Models\Reservation;
use App\Models\Schedule;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GroupingService
{
    public function __construct(
        protected RealtimeEventService $realtime
    ) {}

    /**
     * Automatically mark active (non-DONE) groups as OVERDUE when their schedule datetime has passed.
     */
    public function syncOverdueConditions(): void
    {
        $activeGroups = Group::with('schedule')
            ->where('progress_status', '!=', 'DONE')
            ->where('condition_status', '!=', 'OVERDUE')
            ->get();

        $now = now();

        foreach ($activeGroups as $group) {
            if (!$group->schedule || !$group->schedule->date || !$group->schedule->time) {
                continue;
            }

            try {
                $departureAt = Carbon::createFromFormat('Y-m-d H:i', "{$group->schedule->date} {$group->schedule->time}");
            } catch (\Throwable) {
                continue;
            }

            if ($departureAt->lte($now)) {
                $previous = $group->condition_status;
                $group->condition_status = 'OVERDUE';
                $group->save();

                GroupStatusHistory::create([
                    'id' => (string) Str::uuid(),
                    'group_id' => $group->id,
                    'change_type' => 'CONDITION',
                    'previous_status' => $previous,
                    'new_status' => 'OVERDUE',
                    'changed_by' => 'SISTEM',
                    'note' => 'Waktu keberangkatan telah melewati batas — kondisi otomatis menjadi Overdue.',
                ]);
            }
        }
    }

    public function getGroups(?string $scheduleId = null): array
    {
        $this->syncOverdueConditions();

        $query = Group::with([
            'schedule',
            'members.reservation.payment',
            'assignments.guide',
            'histories' => fn ($q) => $q->orderBy('created_at', 'desc'),
        ])->orderBy('created_at', 'desc');

        if ($scheduleId) {
            $query->where('schedule_id', $scheduleId);
        }

        return $query->get()->map(fn (Group $group) => $this->formatGroup($group))->toArray();
    }

    public function formatGroup(Group $group): array
    {
        $group->loadMissing([
            'schedule',
            'members.reservation.payment',
            'assignments.guide',
            'histories' => fn ($q) => $q->orderBy('created_at', 'desc'),
        ]);

        $totalParticipants = (int) $group->members->sum('participant_count');
        $memberCount = $group->members->count();
        $firstMember = $group->members->first();

        $totalAmount = 0;
        $amountPaid = 0;
        $paidCount = 0;
        $totalCount = 0;

        foreach ($group->members as $member) {
            $res = $member->reservation;
            if (!$res) {
                continue;
            }
            $totalCount++;
            $payment = $res->payment;
            $resTotal = (int) ($payment?->total_amount ?? $res->total_price ?? 0);
            $resPaid = (int) ($payment?->amount_paid ?? 0);
            $totalAmount += $resTotal;
            $amountPaid += $resPaid;
            if ($payment && $payment->payment_status === 'PAID') {
                $paidCount++;
            }
        }

        $remainingAmount = max(0, $totalAmount - $amountPaid);
        $paymentLabel = 'BELUM LUNAS';
        if ($totalCount > 0 && $paidCount === $totalCount) {
            $paymentLabel = 'LUNAS';
        } elseif ($paidCount > 0) {
            $paymentLabel = "LUNAS {$paidCount}/{$totalCount}";
        }

        // Choose active (DITUGASKAN) assignment first, otherwise latest non-cancelled assignment
        $nonCancelledAssignments = $group->assignments
            ->where('assignment_status', '!=', 'DIBATALKAN')
            ->sortByDesc('assigned_at')
            ->values();
        $activeAssignment = $nonCancelledAssignments->firstWhere('assignment_status', 'DITUGASKAN')
            ?? $nonCancelledAssignments->first();

        // Operational readiness badge matching reference
        $readinessLabel = 'Menunggu Peserta';
        if ($group->progress_status === 'DONE' || $group->status === 'SELESAI') {
            $readinessLabel = 'Terkonfirmasi';
        } elseif ($totalParticipants >= 7 || $group->status === 'LENGKAP') {
            $readinessLabel = 'Siap Berangkat';
        } elseif ($group->members->contains(fn ($m) => $m->reservation?->grouping_status === 'SIAP_BERANGKAT')) {
            $readinessLabel = 'Siap Berangkat';
        }

        $lastHistory = $group->histories->first();

        return [
            'id' => $group->id,
            'group_code' => $group->group_code,
            'schedule_id' => $group->schedule_id,
            'schedule' => $group->schedule,
            'status' => $group->status,
            'progress_status' => $group->progress_status,
            'condition_status' => $group->condition_status,
            'readiness_label' => $readinessLabel,
            'total_participants' => $totalParticipants,
            'member_count' => $memberCount,
            'main_customer' => $firstMember?->reservation?->name ?? '-',
            'main_reservation_code' => $firstMember?->reservation?->reservation_code ?? '-',
            'payment_summary' => [
                'paid_count' => $paidCount,
                'total_count' => $totalCount,
                'unpaid_count' => max(0, $totalCount - $paidCount),
                'total_amount' => $totalAmount,
                'amount_paid' => $amountPaid,
                'remaining_amount' => $remainingAmount,
                'all_paid' => $totalCount > 0 && $paidCount === $totalCount,
                'label' => $paymentLabel,
            ],
            'active_assignment' => $activeAssignment,
            'members' => $group->members->values(),
            'assignments' => $nonCancelledAssignments,
            'histories' => $group->histories->values(),
            'created_at' => $group->created_at,
            'updated_at' => $group->updated_at,
            'last_activity' => $lastHistory?->created_at ?? $group->updated_at ?? $group->created_at,
        ];
    }

    public function createGroup(string $scheduleId, array $reservationIds = [], string $changedBy = 'Admin'): Group
    {
        $group = DB::transaction(function () use ($scheduleId, $reservationIds, $changedBy) {
            $schedule = Schedule::findOrFail($scheduleId);
            if ($schedule->status === 'TIDAK_AKTIF') {
                throw new \InvalidArgumentException('Tidak dapat membuat kloter untuk jadwal yang tidak aktif.');
            }

            $todayCode = date('ymd');
            $seq = Group::where('group_code', 'like', "GRP-{$todayCode}-%")->count() + 1;
            $groupCode = sprintf('GRP-%s-%03d', $todayCode, $seq);
            while (Group::where('group_code', $groupCode)->exists()) {
                $seq++;
                $groupCode = sprintf('GRP-%s-%03d', $todayCode, $seq);
            }

            $group = Group::create([
                'id' => (string) Str::uuid(),
                'group_code' => $groupCode,
                'schedule_id' => $scheduleId,
                'status' => 'MENUNGGU',
                'progress_status' => 'NEW',
                'condition_status' => 'NORMAL',
            ]);

            GroupStatusHistory::create([
                'id' => (string) Str::uuid(),
                'group_id' => $group->id,
                'change_type' => 'PROGRESS',
                'previous_status' => null,
                'new_status' => 'NEW',
                'changed_by' => $changedBy ?: 'Sistem',
                'note' => 'Kelompok baru dibuat',
            ]);

            $uniqueResIds = array_values(array_unique(array_filter($reservationIds)));
            if (!empty($uniqueResIds)) {
                $reservations = Reservation::whereIn('id', $uniqueResIds)->lockForUpdate()->get();
                if ($reservations->count() !== count($uniqueResIds)) {
                    throw new \InvalidArgumentException('Sebagian reservasi yang dipilih tidak ditemukan.');
                }

                $runningTotal = 0;
                $addedLabels = [];
                foreach ($reservations as $reservation) {
                    if (in_array($reservation->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL', 'SELESAI'], true)) {
                        throw new \InvalidArgumentException("Reservasi {$reservation->reservation_code} berstatus {$reservation->reservation_status} dan tidak dapat dikelompokkan.");
                    }
                    if ($reservation->schedule_id !== $scheduleId) {
                        throw new \InvalidArgumentException("Reservasi {$reservation->reservation_code} tidak berada pada jadwal yang dipilih.");
                    }
                    if (GroupMember::where('reservation_id', $reservation->id)->exists()) {
                        throw new \InvalidArgumentException("Reservasi {$reservation->reservation_code} sudah tergabung ke dalam kelompok lain.");
                    }
                    if ($runningTotal + $reservation->participant_count > 7 && count($uniqueResIds) > 1) {
                        throw new \InvalidArgumentException('Total peserta penggabungan melebihi batas maksimal 7 orang per kelompok.');
                    }

                    GroupMember::create([
                        'id' => (string) Str::uuid(),
                        'group_id' => $group->id,
                        'reservation_id' => $reservation->id,
                        'participant_count' => $reservation->participant_count,
                    ]);

                    $reservation->grouping_status = 'TERKELOMPOK';
                    $reservation->save();

                    $runningTotal += $reservation->participant_count;
                    $addedLabels[] = "{$reservation->reservation_code} ({$reservation->participant_count} org)";
                }

                if ($runningTotal >= 7) {
                    $group->status = 'LENGKAP';
                    $group->save();
                }

                GroupStatusHistory::create([
                    'id' => (string) Str::uuid(),
                    'group_id' => $group->id,
                    'change_type' => 'MEMBER',
                    'previous_status' => '0',
                    'new_status' => (string) $runningTotal,
                    'changed_by' => $changedBy,
                    'note' => 'Peserta ditambahkan: ' . implode(', ', $addedLabels),
                ]);
            }

            return $group;
        });

        $this->realtime->emit('schedule.capacity.updated', [
            'group_id' => $group->id,
            'schedule_id' => $group->schedule_id,
        ], $group->schedule_id);

        return $group;
    }

    public function addMember(string $groupId, string $reservationId, string $changedBy = 'Admin'): GroupMember
    {
        $member = DB::transaction(function () use ($groupId, $reservationId, $changedBy) {
            $group = Group::lockForUpdate()->findOrFail($groupId);
            $reservation = Reservation::lockForUpdate()->findOrFail($reservationId);

            if ($group->progress_status === 'DONE') {
                throw new \InvalidArgumentException('Tidak dapat menambah peserta ke kelompok yang sudah selesai. Buka kembali kelompok terlebih dahulu.');
            }

            if (in_array($reservation->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                throw new \InvalidArgumentException('Reservasi yang dibatalkan atau kadaluarsa tidak dapat dimasukkan ke kloter.');
            }

            if ($reservation->schedule_id !== $group->schedule_id) {
                throw new \InvalidArgumentException('Reservasi harus memiliki jadwal yang sama dengan kloter.');
            }

            if (GroupMember::where('reservation_id', $reservation->id)->exists()) {
                throw new \InvalidArgumentException('Reservasi ini sudah tergabung ke dalam kloter.');
            }

            $currentParticipants = (int) GroupMember::where('group_id', $group->id)->sum('participant_count');
            if ($currentParticipants + $reservation->participant_count > 7) {
                throw new \InvalidArgumentException("Kapasitas kloter melebihi batas maksimal 7 peserta (saat ini terisi {$currentParticipants} orang).");
            }

            $member = GroupMember::create([
                'id' => (string) Str::uuid(),
                'group_id' => $group->id,
                'reservation_id' => $reservation->id,
                'participant_count' => $reservation->participant_count,
            ]);

            $reservation->grouping_status = 'TERKELOMPOK';
            $reservation->save();

            if ($currentParticipants + $reservation->participant_count >= 7 && $group->status !== 'SELESAI') {
                $group->status = 'LENGKAP';
                $group->save();
            }

            GroupStatusHistory::create([
                'id' => (string) Str::uuid(),
                'group_id' => $group->id,
                'change_type' => 'MEMBER',
                'previous_status' => (string) $currentParticipants,
                'new_status' => (string) ($currentParticipants + $reservation->participant_count),
                'changed_by' => $changedBy,
                'note' => "Menambahkan {$reservation->reservation_code} ({$reservation->name}, {$reservation->participant_count} org)",
            ]);

            return $member;
        });

        return $member;
    }

    public function removeMember(string $groupId, string $reservationId, string $changedBy = 'Admin'): void
    {
        DB::transaction(function () use ($groupId, $reservationId, $changedBy) {
            $group = Group::lockForUpdate()->findOrFail($groupId);
            if ($group->progress_status === 'DONE') {
                throw new \InvalidArgumentException('Tidak dapat mengeluarkan peserta dari kelompok yang sudah selesai.');
            }

            $member = GroupMember::where('group_id', $group->id)
                ->where('reservation_id', $reservationId)
                ->lockForUpdate()
                ->firstOrFail();

            $reservation = Reservation::lockForUpdate()->findOrFail($reservationId);
            $prevTotal = (int) GroupMember::where('group_id', $group->id)->sum('participant_count');

            $member->delete();

            $reservation->grouping_status = $this->defaultGroupingStatus($reservation);
            $reservation->save();

            $newTotal = max(0, $prevTotal - $reservation->participant_count);
            if ($newTotal < 7 && $group->status === 'LENGKAP') {
                $group->status = 'MENUNGGU';
                $group->save();
            }

            GroupStatusHistory::create([
                'id' => (string) Str::uuid(),
                'group_id' => $group->id,
                'change_type' => 'MEMBER',
                'previous_status' => (string) $prevTotal,
                'new_status' => (string) $newTotal,
                'changed_by' => $changedBy,
                'note' => "Mengeluarkan {$reservation->reservation_code} ({$reservation->name}, {$reservation->participant_count} org)",
            ]);
        });
    }

    public function updateStatus(string $groupId, array $data, string $changedBy = 'Admin'): Group
    {
        return DB::transaction(function () use ($groupId, $data, $changedBy) {
            $group = Group::with('schedule')->lockForUpdate()->findOrFail($groupId);
            $prevProgress = $group->progress_status;
            $prevCondition = $group->condition_status;

            if (isset($data['status'])) {
                $group->status = $data['status'];
            }

            $progressChanged = false;
            if (isset($data['progress_status']) && $data['progress_status'] !== $prevProgress) {
                $newProgress = $data['progress_status'];

                if (!empty($data['strict_flow']) && $prevProgress === 'NEW' && $newProgress === 'DONE') {
                    throw new \InvalidArgumentException('Pengelompokan baru harus diproses (Sedang Diproses) terlebih dahulu sebelum diselesaikan.');
                }

                $group->progress_status = $newProgress;
                $progressChanged = true;

                if ($newProgress === 'DONE') {
                    $group->status = 'SELESAI';
                } elseif ($prevProgress === 'DONE' && $newProgress === 'IN_PROGRESS') {
                    $totalParticipants = (int) GroupMember::where('group_id', $group->id)->sum('participant_count');
                    $group->status = $totalParticipants >= 7 ? 'LENGKAP' : 'MENUNGGU';
                }
            }

            $conditionChangedByAdmin = false;
            if (isset($data['condition_status']) && $data['condition_status'] !== $prevCondition) {
                if ($prevCondition === 'OVERDUE' && $group->progress_status !== 'DONE') {
                    throw new \InvalidArgumentException('Kondisi Overdue ditentukan otomatis oleh sistem. Selesaikan pengelompokan agar kondisi kembali normal.');
                }
                $group->condition_status = $data['condition_status'];
                $conditionChangedByAdmin = true;
            }

            // System automatic condition synchronization on DONE or reopen
            $systemConditionNote = null;
            $systemConditionNew = null;
            if ($group->progress_status === 'DONE' && $group->condition_status === 'OVERDUE') {
                $group->condition_status = 'NORMAL';
                $systemConditionNew = 'NORMAL';
                $systemConditionNote = 'Pengelompokan telah selesai — kondisi kembali normal.';
            } elseif ($progressChanged && $group->progress_status !== 'DONE' && $group->schedule) {
                try {
                    $departureAt = Carbon::createFromFormat('Y-m-d H:i', "{$group->schedule->date} {$group->schedule->time}");
                    if ($departureAt->lte(now()) && $group->condition_status !== 'OVERDUE') {
                        $group->condition_status = 'OVERDUE';
                        $systemConditionNew = 'OVERDUE';
                        $systemConditionNote = 'Kelompok dibuka kembali dan waktu keberangkatan telah terlewati — kondisi kembali Overdue.';
                    }
                } catch (\Throwable) {
                    // ignore date parsing error
                }
            }

            $group->save();

            if ($group->progress_status === 'DONE') {
                $assignments = GuideAssignment::where('group_id', $group->id)->get();
                foreach ($assignments as $assignment) {
                    if ($assignment->assignment_status !== 'SELESAI' && $assignment->assignment_status !== 'DIBATALKAN') {
                        $assignment->assignment_status = 'SELESAI';
                        $assignment->completed_at = $assignment->completed_at ?? now();
                        $assignment->save();
                    }

                    $hasOtherActive = GuideAssignment::where('guide_id', $assignment->guide_id)
                        ->where('id', '!=', $assignment->id)
                        ->where('assignment_status', 'DITUGASKAN')
                        ->exists();

                    if (!$hasOtherActive) {
                        $guide = Guide::find($assignment->guide_id);
                        if ($guide && $guide->status === 'DITUGASKAN') {
                            $guide->status = 'TERSEDIA';
                            $guide->save();
                        }
                    }
                }
            }

            if ($progressChanged || (! $conditionChangedByAdmin && isset($data['note']))) {
                $defaultNote = match ($group->progress_status) {
                    'IN_PROGRESS' => $prevProgress === 'DONE'
                        ? 'Pengelompokan dibuka kembali untuk diproses ulang.'
                        : 'Pengelompokan mulai diproses admin.',
                    'DONE' => 'Pengelompokan selesai dan dikonfirmasi.',
                    default => 'Status grup diperbarui.',
                };

                GroupStatusHistory::create([
                    'id' => (string) Str::uuid(),
                    'group_id' => $group->id,
                    'change_type' => 'PROGRESS',
                    'previous_status' => $prevProgress,
                    'new_status' => $group->progress_status,
                    'changed_by' => $changedBy,
                    'note' => !empty($data['note']) ? $data['note'] : $defaultNote,
                ]);
            }

            if ($conditionChangedByAdmin) {
                GroupStatusHistory::create([
                    'id' => (string) Str::uuid(),
                    'group_id' => $group->id,
                    'change_type' => 'CONDITION',
                    'previous_status' => $prevCondition,
                    'new_status' => $group->condition_status,
                    'changed_by' => $changedBy,
                    'note' => !empty($data['note'])
                        ? $data['note']
                        : ($group->condition_status === 'PENDING'
                            ? 'Ditandai Pending — menunggu peserta, pembayaran, atau konfirmasi.'
                            : 'Kondisi dikembalikan ke Normal.'),
                ]);
            }

            if ($systemConditionNew !== null) {
                GroupStatusHistory::create([
                    'id' => (string) Str::uuid(),
                    'group_id' => $group->id,
                    'change_type' => 'CONDITION',
                    'previous_status' => $prevCondition,
                    'new_status' => $systemConditionNew,
                    'changed_by' => 'SISTEM',
                    'note' => $systemConditionNote,
                ]);
            }

            return $group;
        });
    }

    public function confirmGroup(string $groupId, string $changedBy = 'Admin'): Group
    {
        return $this->updateStatus($groupId, [
            'progress_status' => 'DONE',
            'status' => 'SELESAI',
            'note' => 'Kelompok dikonfirmasi oleh admin.',
        ], $changedBy);
    }

    public function dissolveGroup(string $groupId): void
    {
        DB::transaction(function () use ($groupId) {
            $group = Group::with(['members.reservation', 'assignments'])->lockForUpdate()->findOrFail($groupId);

            // Release any active guide assignments cleanly
            foreach ($group->assignments as $assignment) {
                if ($assignment->assignment_status === 'DITUGASKAN') {
                    $assignment->assignment_status = 'DIBATALKAN';
                    if ($assignment->payment_status === 'BELUM_DIPROSES') {
                        $assignment->payment_status = 'DIBATALKAN';
                    }
                    $assignment->save();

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
            }

            foreach ($group->members as $member) {
                $reservation = $member->reservation;
                if ($reservation) {
                    $reservation->grouping_status = $this->defaultGroupingStatus($reservation);
                    $reservation->save();
                }
                $member->delete();
            }

            GroupStatusHistory::where('group_id', $group->id)->delete();
            $group->delete();
        });
    }

    /**
     * Generate automatic grouping recommendations for ungrouped waiting reservations on the same schedule.
     */
    public function getRecommendations(): array
    {
        $unassigned = Reservation::with(['schedule', 'payment'])
            ->where('reservation_status', 'TERKONFIRMASI')
            ->where('late_payment_conflict', false)
            ->whereDoesntHave('groupMember')
            ->whereHas('schedule', fn ($q) => $q->where('status', '!=', 'TIDAK_AKTIF'))
            ->orderBy('created_at', 'asc')
            ->get();

        $openGroupsBySchedule = Group::with(['schedule', 'members'])
            ->where('progress_status', '!=', 'DONE')
            ->get()
            ->filter(fn (Group $g) => $g->members->sum('participant_count') < 7)
            ->groupBy('schedule_id');

        $recommendations = [];

        foreach ($unassigned->groupBy('schedule_id') as $scheduleId => $items) {
            $schedule = $items->first()->schedule;
            if (!$schedule) {
                continue;
            }

            // 1. Check if any item fits into an existing open group on the same schedule
            $openGroups = $openGroupsBySchedule->get($scheduleId, collect());
            $usedIds = [];

            foreach ($openGroups as $openGroup) {
                $currentTotal = (int) $openGroup->members->sum('participant_count');
                $remaining = 7 - $currentTotal;
                $selectedForGroup = [];
                $addedPax = 0;

                foreach ($items as $res) {
                    if (in_array($res->id, $usedIds, true)) {
                        continue;
                    }
                    if ($addedPax + $res->participant_count <= $remaining) {
                        $selectedForGroup[] = $res;
                        $addedPax += $res->participant_count;
                        $usedIds[] = $res->id;
                    }
                }

                if (!empty($selectedForGroup)) {
                    $newTotal = $currentTotal + $addedPax;
                    $recommendations[] = [
                        'id' => "add-{$openGroup->id}",
                        'type' => 'ADD_TO_GROUP',
                        'schedule_id' => $scheduleId,
                        'schedule' => $schedule,
                        'target_group_id' => $openGroup->id,
                        'target_group_code' => $openGroup->group_code,
                        'existing_participants' => $currentTotal,
                        'reservation_ids' => collect($selectedForGroup)->pluck('id')->values()->all(),
                        'reservations' => collect($selectedForGroup)->map(fn (Reservation $r) => [
                            'id' => $r->id,
                            'reservation_code' => $r->reservation_code,
                            'name' => $r->name,
                            'participant_count' => $r->participant_count,
                            'payment_status' => $r->payment?->payment_status,
                        ])->values()->all(),
                        'total_participants' => $newTotal,
                        'remaining_slots' => max(0, 7 - $newTotal),
                        'is_ideal_full' => $newTotal === 7,
                        'reason' => "Tambahkan " . count($selectedForGroup) . " reservasi ({$addedPax} org) ke {$openGroup->group_code} (saat ini {$currentTotal}/7 org).",
                    ];
                }
            }

            // 2. Pair/combine remaining unassigned reservations on the same schedule
            $remainingItems = $items->filter(fn (Reservation $r) => !in_array($r->id, $usedIds, true))->values();
            $consumed = [];

            // Prioritize reservations with >= 7 participants as single complete groups if any
            foreach ($remainingItems as $res) {
                if ($res->participant_count >= 7) {
                    $consumed[] = $res->id;
                    $recommendations[] = [
                        'id' => "single-{$res->id}",
                        'type' => 'NEW_GROUP',
                        'schedule_id' => $scheduleId,
                        'schedule' => $schedule,
                        'target_group_id' => null,
                        'target_group_code' => null,
                        'existing_participants' => 0,
                        'reservation_ids' => [$res->id],
                        'reservations' => [[
                            'id' => $res->id,
                            'reservation_code' => $res->reservation_code,
                            'name' => $res->name,
                            'participant_count' => $res->participant_count,
                            'payment_status' => $res->payment?->payment_status,
                        ]],
                        'total_participants' => $res->participant_count,
                        'remaining_slots' => max(0, 7 - $res->participant_count),
                        'is_ideal_full' => true,
                        'reason' => "Rombongan {$res->name} sudah memenuhi minimal 7 peserta — siap dibuatkan kloter.",
                    ];
                }
            }

            // Greedy pack remaining < 7 reservations into batches of up to 7 (require >= 2 reservations to recommend combining)
            $pool = $remainingItems->filter(fn (Reservation $r) => !in_array($r->id, $consumed, true))
                ->sortByDesc('participant_count')
                ->values();

            while ($pool->count() >= 2) {
                $batch = [];
                $batchTotal = 0;
                $nextPool = collect();

                foreach ($pool as $candidate) {
                    if ($batchTotal + $candidate->participant_count <= 7) {
                        $batch[] = $candidate;
                        $batchTotal += $candidate->participant_count;
                    } else {
                        $nextPool->push($candidate);
                    }
                }

                if (count($batch) >= 2) {
                    $recommendations[] = [
                        'id' => 'merge-' . $scheduleId . '-' . count($recommendations),
                        'type' => 'NEW_GROUP',
                        'schedule_id' => $scheduleId,
                        'schedule' => $schedule,
                        'target_group_id' => null,
                        'target_group_code' => null,
                        'existing_participants' => 0,
                        'reservation_ids' => collect($batch)->pluck('id')->values()->all(),
                        'reservations' => collect($batch)->map(fn (Reservation $r) => [
                            'id' => $r->id,
                            'reservation_code' => $r->reservation_code,
                            'name' => $r->name,
                            'participant_count' => $r->participant_count,
                            'payment_status' => $r->payment?->payment_status,
                        ])->values()->all(),
                        'total_participants' => $batchTotal,
                        'remaining_slots' => max(0, 7 - $batchTotal),
                        'is_ideal_full' => $batchTotal === 7,
                        'reason' => $batchTotal === 7
                            ? 'Gabungan ' . count($batch) . ' reservasi mencapai kapasitas ideal 7/7 peserta.'
                            : 'Gabungan ' . count($batch) . " reservasi pada jadwal yang sama ({$batchTotal}/7 peserta).",
                    ];
                    $pool = $nextPool->values();
                } else {
                    break;
                }
            }
        }

        // Sort ideal 7/7 recommendations first, then by schedule date
        usort($recommendations, function ($a, $b) {
            if ($a['is_ideal_full'] !== $b['is_ideal_full']) {
                return $b['is_ideal_full'] <=> $a['is_ideal_full'];
            }
            return strcmp(
                ($a['schedule']->date ?? '') . ' ' . ($a['schedule']->time ?? ''),
                ($b['schedule']->date ?? '') . ' ' . ($b['schedule']->time ?? '')
            );
        });

        return $recommendations;
    }

    public function applyRecommendation(array $data, string $changedBy = 'Admin'): Group
    {
        if (!empty($data['target_group_id'])) {
            $groupId = $data['target_group_id'];
            foreach ($data['reservation_ids'] as $reservationId) {
                $this->addMember($groupId, $reservationId, $changedBy);
            }
            return Group::findOrFail($groupId);
        }

        return $this->createGroup($data['schedule_id'], $data['reservation_ids'], $changedBy);
    }

    protected function defaultGroupingStatus(Reservation $reservation): string
    {
        if ($reservation->grouping_option === 'COMPLETE' || $reservation->participant_count >= 7) {
            return 'KELOMPOK_LENGKAP';
        }
        if ($reservation->grouping_option === 'DEPART_NOW') {
            return 'SIAP_BERANGKAT';
        }
        return 'MENUNGGU_PENGELOMPOKAN';
    }
}
