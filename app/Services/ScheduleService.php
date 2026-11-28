<?php

namespace App\Services;

use App\Models\Reservation;
use App\Models\Schedule;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;

class ScheduleService
{
    public function getActiveSchedules(?string $date = null, ?string $month = null): array
    {
        $query = Schedule::query();

        if ($date) {
            $query->where('date', $date);
        } elseif ($month) {
            $query->where('date', 'LIKE', "{$month}-%");
        } else {
            $query->where('date', '>=', now()->toDateString())
                  ->where('date', '<=', now()->addDays(60)->toDateString());
        }

        $schedules = $query->orderBy('date')->orderBy('time')->get();

        return $schedules->map(function (Schedule $schedule) {
            $booked = Reservation::where('schedule_id', $schedule->id)
                ->where('reservation_status', '!=', 'BATAL')
                ->sum('participant_count');

            $capacity = (int) ($schedule->capacity ?: 7);
            $available = max(0, $capacity - (int) $booked);
            $percentage = $capacity > 0 ? (int) round(($booked / $capacity) * 100) : 0;

            $availability = ($schedule->status === 'PENUH' || $available <= 0)
                ? 'PENUH'
                : ($available <= 2 || $percentage >= 70 ? 'HAMPIR_PENUH' : 'TERSEDIA');

            return [
                'id' => $schedule->id,
                'schedule_id' => $schedule->id,
                'date' => $schedule->date,
                'time' => substr($schedule->time, 0, 5),
                'capacity' => $capacity,
                'currentParticipants' => (int) $booked,
                'booked' => (int) $booked,
                'remaining' => (int) $available,
                'available' => (int) $available,
                'percentage' => $percentage,
                'status' => $schedule->status,
                'availability' => $availability,
                'is_full' => $available <= 0,
            ];
        })->toArray();
    }

    public function getCalendarSummary(?string $month = null): array
    {
        $month = $month ?: now()->format('Y-m');
        $schedules = Schedule::where('date', 'LIKE', "{$month}-%")
            ->orderBy('date')
            ->orderBy('time')
            ->get();

        $grouped = [];

        foreach ($schedules as $schedule) {
            $date = $schedule->date;
            if (!isset($grouped[$date])) {
                $grouped[$date] = [
                    'date' => $date,
                    'schedule_count' => 0,
                    'total_capacity' => 0,
                    'total_booked' => 0,
                    'total_remaining' => 0,
                    'available_sessions' => 0,
                    'full_sessions' => 0,
                    'status' => 'TERSEDIA',
                ];
            }

            $booked = (int) Reservation::where('schedule_id', $schedule->id)
                ->where('reservation_status', '!=', 'BATAL')
                ->sum('participant_count');

            $remaining = max(0, $schedule->capacity - $booked);
            $isFull = $schedule->status === 'PENUH' || $remaining <= 0;

            $grouped[$date]['schedule_count']++;
            $grouped[$date]['total_capacity'] += $schedule->capacity;
            $grouped[$date]['total_booked'] += $booked;
            $grouped[$date]['total_remaining'] += $remaining;

            if ($isFull) {
                $grouped[$date]['full_sessions']++;
            } else {
                $grouped[$date]['available_sessions']++;
            }
        }

        // Determine aggregated status for each date
        foreach ($grouped as $date => &$info) {
            $count = $info['schedule_count'];
            $full = $info['full_sessions'];
            $rem = $info['total_remaining'];
            $cap = $info['total_capacity'];

            if ($count === 0) {
                $info['status'] = 'TIDAK_ADA';
            } elseif ($full >= $count || $rem <= 0) {
                $info['status'] = 'PENUH';
            } elseif ($rem <= ($count * 2) || ($cap > 0 && ($info['total_booked'] / $cap) >= 0.7)) {
                $info['status'] = 'HAMPIR_PENUH';
            } else {
                $info['status'] = 'TERSEDIA';
            }
        }

        return $grouped;
    }

    public function getScheduleDetail(string $id): ?array
    {
        $schedule = Schedule::find($id);
        if (!$schedule) {
            return null;
        }

        $booked = Reservation::where('schedule_id', $schedule->id)
            ->where('reservation_status', '!=', 'BATAL')
            ->sum('participant_count');

        $capacity = (int) ($schedule->capacity ?: 7);
        $available = max(0, $capacity - (int) $booked);
        $percentage = $capacity > 0 ? (int) round(($booked / $capacity) * 100) : 0;

        $availability = ($schedule->status === 'PENUH' || $available <= 0)
            ? 'PENUH'
            : ($available <= 2 || $percentage >= 70 ? 'HAMPIR_PENUH' : 'TERSEDIA');

        return [
            'id' => $schedule->id,
            'schedule_id' => $schedule->id,
            'date' => $schedule->date,
            'time' => substr($schedule->time, 0, 5),
            'capacity' => $capacity,
            'currentParticipants' => (int) $booked,
            'booked' => (int) $booked,
            'remaining' => (int) $available,
            'available' => (int) $available,
            'percentage' => $percentage,
            'status' => $schedule->status,
            'availability' => $availability,
            'is_full' => $available <= 0,
        ];
    }

    public function createSchedule(array $data): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $data['date'],
            'time' => $data['time'],
            'capacity' => $data['capacity'] ?? 7,
            'status' => $data['status'] ?? 'AKTIF',
        ]);
    }

    public function updateSchedule(string $id, array $data): Schedule
    {
        $schedule = Schedule::findOrFail($id);
        $schedule->update($data);
        return $schedule;
    }

    public function deleteSchedule(string $id): void
    {
        $schedule = Schedule::findOrFail($id);
        $schedule->delete();
    }
}
