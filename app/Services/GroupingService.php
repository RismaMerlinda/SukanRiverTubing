<?php

namespace App\Services;

use App\Models\Group;
use App\Models\GroupMember;
use App\Models\GroupStatusHistory;
use App\Models\Guide;
use App\Models\GuideAssignment;
use App\Models\Reservation;
use App\Models\Schedule;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GroupingService
{
    public function getGroups(?string $scheduleId = null): array
    {
        $query = Group::with([
            'schedule',
            'members.reservation',
            'assignments.guide',
            'histories'
        ])->orderBy('created_at', 'desc');

        if ($scheduleId) {
            $query->where('schedule_id', $scheduleId);
        }

        return $query->get()->map(function (Group $group) {
            $totalParticipants = $group->members->sum('participant_count');
            return [
                'id' => $group->id,
                'group_code' => $group->group_code,
                'schedule_id' => $group->schedule_id,
                'schedule' => $group->schedule,
                'status' => $group->status,
                'progress_status' => $group->progress_status,
                'condition_status' => $group->condition_status,
                'total_participants' => $totalParticipants,
                'members' => $group->members,
                'assignments' => $group->assignments,
                'histories' => $group->histories,
                'created_at' => $group->created_at,
            ];
        })->toArray();
    }

    public function createGroup(string $scheduleId): Group
    {
        return DB::transaction(function () use ($scheduleId) {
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
                'changed_by' => 'Sistem',
                'note' => 'Grup berhasil dibuat',
            ]);

            return $group;
        });
    }

    public function addMember(string $groupId, string $reservationId): GroupMember
    {
        return DB::transaction(function () use ($groupId, $reservationId) {
            $group = Group::lockForUpdate()->findOrFail($groupId);
            $reservation = Reservation::lockForUpdate()->findOrFail($reservationId);

            if (in_array($reservation->status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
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

            return $member;
        });
    }

    public function updateStatus(string $groupId, array $data, string $changedBy = 'Admin'): Group
    {
        return DB::transaction(function () use ($groupId, $data, $changedBy) {
            $group = Group::lockForUpdate()->findOrFail($groupId);
            $prevStatus = $group->progress_status;

            if (isset($data['status'])) {
                $group->status = $data['status'];
            }
            if (isset($data['progress_status'])) {
                $group->progress_status = $data['progress_status'];
                if ($data['progress_status'] === 'DONE') {
                    $group->status = 'SELESAI';
                }
            }
            if (isset($data['condition_status'])) {
                $group->condition_status = $data['condition_status'];
            }
            $group->save();

            if ($group->progress_status === 'DONE') {
                $assignments = GuideAssignment::where('group_id', $group->id)->get();
                foreach ($assignments as $assignment) {
                    if ($assignment->assignment_status !== 'SELESAI') {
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

            GroupStatusHistory::create([
                'id' => (string) Str::uuid(),
                'group_id' => $group->id,
                'change_type' => 'PROGRESS',
                'previous_status' => $prevStatus,
                'new_status' => $group->progress_status,
                'changed_by' => $changedBy,
                'note' => $data['note'] ?? 'Status grup diperbarui',
            ]);

            return $group;
        });
    }
}
