<?php

namespace App\Services;

use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\Setting;
use Illuminate\Support\Facades\DB;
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
        app(ScheduleGeneratorService::class)->ensureRollingHorizon();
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
            $maxPeriodEnd = \App\Models\ScheduleTemplate::where('is_active', true)->max('end_date');
            $endLimit = $maxPeriodEnd && $maxPeriodEnd > now()->addDays(90)->toDateString()
                ? $maxPeriodEnd
                : now()->addDays(120)->toDateString();

            $query->where('date', '>=', now()->toDateString())
                  ->where('date', '<=', $endLimit);
        }

        $schedules = $query->orderBy('date')->orderBy('time')->get();

        return $schedules->map(fn (Schedule $schedule) => $this->slotCapacity->getScheduleMetrics($schedule))->toArray();
    }

    public function getAdminSchedules(array $filters = []): array
    {
        app(ScheduleGeneratorService::class)->ensureRollingHorizon();
        $this->slotCapacity->releaseExpiredHolds();

        $query = Schedule::query();

        if (!empty($filters['date'])) {
            $query->where('date', $filters['date']);
        } else {
            if (!empty($filters['start_date'])) {
                $query->where('date', '>=', $filters['start_date']);
            }
            if (!empty($filters['end_date'])) {
                $query->where('date', '<=', $filters['end_date']);
            }
            if (!empty($filters['month'])) {
                $query->where('date', 'LIKE', "{$filters['month']}-%");
            }
        }

        if (!empty($filters['status'])) {
            $query->where('status', strtoupper((string) $filters['status']));
        }

        if (!empty($filters['template_id'])) {
            $query->where('template_id', $filters['template_id']);
        }

        $perPage = min(100, max(5, (int) ($filters['per_page'] ?? 20)));
        $paginated = $query->orderBy('date')->orderBy('time')->paginate($perPage);

        $items = collect($paginated->items())
            ->map(fn (Schedule $s) => $this->slotCapacity->getScheduleMetrics($s))
            ->values()
            ->all();

        $today = now()->toDateString();
        $todayBooked = $this->slotCapacity->getDailyBookedParticipants($today);

        return [
            'data' => $items,
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'summary' => [
                'total_slots' => Schedule::count(),
                'active_slots' => Schedule::where('status', '!=', 'TIDAK_AKTIF')->where('date', '>=', $today)->count(),
                'inactive_slots' => Schedule::where('status', 'TIDAK_AKTIF')->count(),
                'ideal_group_size' => $this->slotCapacity->getIdealGroupSize(),
                'today_booked' => $todayBooked,
            ],
        ];
    }

    public function getCalendarSummary(?string $month = null, bool $includeInactive = false): array
    {
        app(ScheduleGeneratorService::class)->ensureRollingHorizon();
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

            if ($count === 0) {
                $info['status'] = 'TIDAK_ADA';
            } elseif ($full >= $count || $info['total_remaining'] <= 0) {
                $info['status'] = 'PENUH';
            } elseif ($info['total_capacity'] > 0 && ($info['total_booked'] / $info['total_capacity']) >= 0.75) {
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

        $capacity = max(1, (int) ($data['capacity'] ?? 7));

        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $data['date'],
            'time' => $data['time'],
            'capacity' => $capacity,
            'daily_capacity' => null,
            'status' => ($data['status'] ?? 'AKTIF') === 'TIDAK_AKTIF' ? 'TIDAK_AKTIF' : 'AKTIF',
            'template_id' => $data['template_id'] ?? null,
        ]);

        $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));

        return $schedule;
    }

    public function updateSchedule(string $id, array $data): Schedule
    {
        $schedule = Schedule::findOrFail($id);

        $hasActiveReservations = Reservation::where('schedule_id', $schedule->id)
            ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
            ->where('late_payment_conflict', false)
            ->exists();

        if ((isset($data['date']) && $data['date'] !== $schedule->date) || (isset($data['time']) && $data['time'] !== substr($schedule->time, 0, 5))) {
            if ($hasActiveReservations) {
                throw new InvalidArgumentException('Tanggal atau jam jadwal tidak dapat diubah karena sudah memiliki reservasi aktif.');
            }
            $newDate = $data['date'] ?? $schedule->date;
            $newTime = $data['time'] ?? $schedule->time;
            $dup = Schedule::where('id', '!=', $schedule->id)
                ->where('date', $newDate)
                ->where('time', $newTime)
                ->exists();
            if ($dup) {
                throw new InvalidArgumentException("Slot jadwal untuk {$newDate} jam {$newTime} sudah ada.");
            }
        }

        if (isset($data['capacity'])) {
            $newCapacity = max(1, (int) $data['capacity']);
            $activeBooked = (int) Reservation::where('schedule_id', $schedule->id)
                ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                ->where('late_payment_conflict', false)
                ->sum('participant_count');

            if ($newCapacity < $activeBooked) {
                throw new InvalidArgumentException("Kuota tidak dapat dikurangi di bawah jumlah peserta terdaftar ({$activeBooked} orang).");
            }
            $data['capacity'] = $newCapacity;
        }
        unset($data['daily_capacity']);

        $schedule->update($data);

        if ($schedule->status !== 'TIDAK_AKTIF') {
            $this->slotCapacity->syncScheduleStatus($schedule);
        }

        $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));

        return $schedule;
    }

    public function bulkUpdate(array $ids, array $data): array
    {
        $updated = [];
        $skipped = [];

        DB::transaction(function () use ($ids, $data, &$updated, &$skipped) {
            $schedules = Schedule::whereIn('id', $ids)->lockForUpdate()->get();
            foreach ($schedules as $schedule) {
                try {
                    $payload = [];
                    if (isset($data['capacity'])) {
                        $payload['capacity'] = (int) $data['capacity'];
                    }
                    if (isset($data['daily_capacity'])) {
                        $payload['daily_capacity'] = (int) $data['daily_capacity'];
                    }
                    if (isset($data['status'])) {
                        $payload['status'] = $data['status'];
                    }
                    $this->updateSchedule($schedule->id, $payload);
                    $updated[] = $schedule->id;
                } catch (InvalidArgumentException $e) {
                    $skipped[] = [
                        'id' => $schedule->id,
                        'label' => "{$schedule->date} {$schedule->time}",
                        'reason' => $e->getMessage(),
                    ];
                }
            }
        });

        return [
            'updated_count' => count($updated),
            'skipped_count' => count($skipped),
            'skipped' => $skipped,
        ];
    }

    public function bulkDelete(array $ids): array
    {
        $deleted = 0;
        $skipped = [];

        DB::transaction(function () use ($ids, &$deleted, &$skipped) {
            $schedules = Schedule::whereIn('id', $ids)->lockForUpdate()->get();
            foreach ($schedules as $schedule) {
                $hasActive = Reservation::where('schedule_id', $schedule->id)
                    ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                    ->exists();
                if ($hasActive) {
                    $skipped[] = [
                        'id' => $schedule->id,
                        'label' => "{$schedule->date} {$schedule->time}",
                        'reason' => 'Memiliki reservasi aktif.',
                    ];
                    continue;
                }
                $schedule->delete();
                $deleted++;
            }
        });

        return [
            'deleted_count' => $deleted,
            'skipped_count' => count($skipped),
            'skipped' => $skipped,
        ];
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

    public function updateFutureSameTime(string $id, array $data): array
    {
        $anchor = Schedule::findOrFail($id);
        $today = now()->toDateString();
        $fromDate = max($today, $anchor->date);
        $timePrefix = substr($anchor->time, 0, 5);

        $endDate = \App\Models\ScheduleTemplate::where('is_active', true)->max('end_date')
            ?: Schedule::max('date')
            ?: $fromDate;

        $slots = Schedule::whereBetween('date', [$fromDate, $endDate])
            ->where('time', 'LIKE', "{$timePrefix}%")
            ->get();

        $updated = 0;
        $skipped = 0;

        DB::transaction(function () use ($slots, $data, &$updated, &$skipped) {
            foreach ($slots as $s) {
                try {
                    $this->updateSchedule($s->id, $data);
                    $updated++;
                } catch (InvalidArgumentException) {
                    $skipped++;
                }
            }
        });

        return [
            'target' => $anchor->fresh(),
            'updated' => $updated,
            'skipped' => $skipped,
        ];
    }
}
