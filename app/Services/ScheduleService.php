<?php

namespace App\Services;

use App\Models\Reservation;
use App\Models\Schedule;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ScheduleService
{
    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected RealtimeEventService $realtime
    ) {}

    public function getActiveSchedules(?string $date = null, ?string $month = null, bool $includeInactive = false): array
    {
        $this->slotCapacity->releaseExpiredHolds();

        $query = Schedule::query();

        if (!$includeInactive) {
            $query->where('status', '!=', 'TIDAK_AKTIF');
        }

        if ($date) {
            $query->where('date', $date);
        } elseif ($month) {
            $query->where('date', 'LIKE', "{$month}-%");
        } else {
            $query->where('date', '>=', now()->toDateString())
                  ->where('date', '<=', now()->addDays(60)->toDateString());
        }

        $schedules = $query->orderBy('date')->orderBy('time')->get();

        return $schedules->map(fn (Schedule $schedule) => $this->slotCapacity->getScheduleMetrics($schedule))->toArray();
    }

    public function getCalendarSummary(?string $month = null, bool $includeInactive = false): array
    {
        $this->slotCapacity->releaseExpiredHolds();

        $month = $month ?: now()->format('Y-m');
        $query = Schedule::where('date', 'LIKE', "{$month}-%")
            ->orderBy('date')
            ->orderBy('time');

        if (!$includeInactive) {
            $query->where('status', '!=', 'TIDAK_AKTIF');
        }

        $schedules = $query->get();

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

            $metrics = $this->slotCapacity->getScheduleMetrics($schedule);
            $booked = $metrics['booked'];
            $remaining = $metrics['remaining'];
            $capacity = $metrics['capacity'];
            $isFull = $metrics['is_full'];

            $grouped[$date]['schedule_count']++;
            $grouped[$date]['total_capacity'] += $capacity;
            $grouped[$date]['total_booked'] += $booked;
            $grouped[$date]['total_remaining'] += $remaining;

            if ($isFull) {
                $grouped[$date]['full_sessions']++;
            } else {
                $grouped[$date]['available_sessions']++;
            }
        }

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
        $this->slotCapacity->releaseExpiredHolds($id);

        $schedule = Schedule::find($id);
        if (!$schedule) {
            return null;
        }

        return $this->slotCapacity->getScheduleMetrics($schedule);
    }

    public function createSchedule(array $data): Schedule
    {
        $exists = Schedule::where('date', $data['date'])
            ->where('time', $data['time'])
            ->exists();

        if ($exists) {
            throw new InvalidArgumentException('Slot jadwal untuk tanggal dan jam tersebut sudah tersedia.');
        }

        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $data['date'],
            'time' => $data['time'],
            'capacity' => min(7, max(1, (int) ($data['capacity'] ?? 7))),
            'status' => $data['status'] ?? 'AKTIF',
        ]);

        $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));

        return $schedule;
    }

    public function updateSchedule(string $id, array $data): Schedule
    {
        $schedule = Schedule::findOrFail($id);

        if (isset($data['capacity'])) {
            $newCapacity = min(7, max(1, (int) $data['capacity']));
            $activeBooked = (int) Reservation::where('schedule_id', $schedule->id)
                ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                ->where('late_payment_conflict', false)
                ->sum('participant_count');

            if ($newCapacity < $activeBooked) {
                throw new InvalidArgumentException("Kapasitas tidak dapat dikurangi di bawah jumlah peserta terdaftar ({$activeBooked} orang).");
            }
            $data['capacity'] = $newCapacity;
        }

        $schedule->update($data);

        if ($schedule->status !== 'TIDAK_AKTIF') {
            $this->slotCapacity->syncScheduleStatus($schedule);
        }

        $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));

        return $schedule;
    }

    public function deleteSchedule(string $id): void
    {
        $schedule = Schedule::findOrFail($id);

        $hasActiveReservations = Reservation::where('schedule_id', $schedule->id)
            ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
            ->exists();

        if ($hasActiveReservations) {
            throw new InvalidArgumentException('Jadwal tidak dapat dihapus karena masih memiliki reservasi aktif. Ubah status jadwal menjadi TIDAK_AKTIF untuk menutupnya.');
        }

        $schedule->delete();
    }
}
