<?php

namespace App\Services;

use App\Models\Group;
use App\Models\GroupMember;
use App\Models\GroupStatusHistory;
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
        $todayCode = date('ymd');
        $countToday = Group::whereDate('created_at', now()->toDateString())->count() + 1;
        $groupCode = sprintf('GRP-%s-%03d', $todayCode, $countToday);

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
    }

    public function addMember(string $groupId, string $reservationId): GroupMember
    {
        return DB::transaction(function () use ($groupId, $reservationId) {
            $group = Group::findOrFail($groupId);
            $reservation = Reservation::findOrFail($reservationId);

            $member = GroupMember::create([
                'id' => (string) Str::uuid(),
                'group_id' => $group->id,
                'reservation_id' => $reservation->id,
                'participant_count' => $reservation->participant_count,
            ]);

            $reservation->grouping_status = 'TERKELOMPOK';
            $reservation->save();

            return $member;
        });
    }

    public function updateStatus(string $groupId, array $data, string $changedBy = 'Admin'): Group
    {
        return DB::transaction(function () use ($groupId, $data, $changedBy) {
            $group = Group::findOrFail($groupId);
            $prevStatus = $group->progress_status;

            if (isset($data['status'])) {
                $group->status = $data['status'];
            }
            if (isset($data['progress_status'])) {
                $group->progress_status = $data['progress_status'];
            }
            if (isset($data['condition_status'])) {
                $group->condition_status = $data['condition_status'];
            }
            $group->save();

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
