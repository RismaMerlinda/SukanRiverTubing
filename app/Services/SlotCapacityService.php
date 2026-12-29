<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\Setting;
use App\Models\SlotHold;
use Illuminate\Support\Facades\DB;

class SlotCapacityService
{
    public const INACTIVE_RESERVATION_STATUSES = ['BATAL', 'KADALUARSA', 'GAGAL'];

    public function __construct(
        protected RealtimeEventService $realtime
    ) {}

    public function getDailyMaxCapacity(?string $date = null, ?Schedule $schedule = null): ?int
    {
        return null;
    }

    public function getIdealGroupSize(): int
    {
        return max(1, (int) Setting::get('idealGroupSize', 7));
    }

    public function getDailyBookedParticipants(string $date, ?string $excludeReservationId = null): int
    {
        $scheduleIds = Schedule::where('date', $date)->pluck('id');
        if ($scheduleIds->isEmpty()) {
            return 0;
        }

        return (int) Reservation::whereIn('schedule_id', $scheduleIds)
            ->when($excludeReservationId, fn ($q) => $q->where('id', '!=', $excludeReservationId))
            ->whereNotIn('reservation_status', self::INACTIVE_RESERVATION_STATUSES)
            ->where('late_payment_conflict', false)
            ->sum('participant_count');
    }

    /**
     * Release any expired temporary slot holds and update affected schedule capacities.
     */
    public function releaseExpiredHolds(?string $scheduleId = null): array
    {
        $expiredQuery = SlotHold::where('status', 'HELD')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', now())
            ->whereDoesntHave('reservation.payment', function ($q) {
                $q->whereIn('payment_status', ['WAITING_VERIFICATION', 'PAID']);
            });

        if ($scheduleId) {
            $expiredQuery->where('schedule_id', $scheduleId);
        }

        if (!$expiredQuery->exists()) {
            return [];
        }

        $released = DB::transaction(function () use ($scheduleId) {
            $query = SlotHold::where('status', 'HELD')
                ->whereNotNull('expires_at')
                ->where('expires_at', '<=', now())
                ->whereDoesntHave('reservation.payment', function ($q) {
                    $q->whereIn('payment_status', ['WAITING_VERIFICATION', 'PAID']);
                })
                ->lockForUpdate();

            if ($scheduleId) {
                $query->where('schedule_id', $scheduleId);
            }

            $holds = $query->get();
            $affected = [];

            foreach ($holds as $hold) {
                $hold->status = 'EXPIRED';
                $hold->released_at = now();
                $hold->save();

                $reservation = Reservation::where('id', $hold->reservation_id)->lockForUpdate()->first();
                if ($reservation && $reservation->reservation_status === 'MENUNGGU_PEMBAYARAN') {
                    $reservation->reservation_status = 'KADALUARSA';
                    $reservation->save();
                    app(GroupingService::class)->recalculateForReservation($reservation, 'SISTEM');
                }

                $payment = Payment::where('reservation_id', $hold->reservation_id)->lockForUpdate()->first();
                if ($payment && in_array($payment->payment_status, ['UNPAID', 'PENDING', 'REJECTED'], true)) {
                    $payment->payment_status = 'EXPIRED';
                    $payment->expired_at = $payment->expired_at ?? now();
                    $payment->save();
                }

                PaymentTransaction::where('reservation_id', $hold->reservation_id)
                    ->whereIn('payment_status', ['PENDING', 'REJECTED'])
                    ->update([
                        'payment_status' => 'EXPIRED',
                        'transaction_status' => 'expire',
                    ]);

                $affected[] = [
                    'schedule_id' => $hold->schedule_id,
                    'reservation_id' => $hold->reservation_id,
                    'reservation_code' => $reservation?->reservation_code,
                ];
            }

            $scheduleIds = collect($affected)->pluck('schedule_id')->unique()->all();
            foreach ($scheduleIds as $sid) {
                $schedule = Schedule::where('id', $sid)->lockForUpdate()->first();
                if ($schedule) {
                    $this->syncScheduleStatus($schedule);
                }
            }

            return $affected;
        });

        foreach ($released as $item) {
            $this->realtime->emit('reservation.expired', [
                'reservation_id' => $item['reservation_id'],
                'reservation_code' => $item['reservation_code'],
                'schedule_id' => $item['schedule_id'],
            ], $item['schedule_id'], $item['reservation_id']);
        }

        $scheduleIds = collect($released)->pluck('schedule_id')->unique()->all();
        foreach ($scheduleIds as $sid) {
            $schedule = Schedule::find($sid);
            if ($schedule) {
                $this->realtime->emitScheduleCapacity($schedule, $this->getScheduleMetrics($schedule));
            }
        }

        return $released;
    }

    /**
     * Synchronize schedule.status (AKTIF vs PENUH) from session capacity and active bookings (no daily cap).
     */
    public function syncScheduleStatus(Schedule $schedule): Schedule
    {
        $metrics = $this->getScheduleMetrics($schedule);
        $targetStatus = $metrics['remaining'] <= 0 ? 'PENUH' : 'AKTIF';

        if ($schedule->status !== $targetStatus && in_array($schedule->status, ['AKTIF', 'PENUH'], true)) {
            $schedule->status = $targetStatus;
            $schedule->save();
        }

        return $schedule;
    }

    /**
     * Calculate exact capacity metrics for a session (default 7 participants, no fixed daily limit).
     */
    public function getScheduleMetrics(Schedule $schedule): array
    {
        $booked = (int) Reservation::where('schedule_id', $schedule->id)
            ->whereNotIn('reservation_status', self::INACTIVE_RESERVATION_STATUSES)
            ->where('late_payment_conflict', false)
            ->sum('participant_count');

        $held = (int) SlotHold::where('schedule_id', $schedule->id)
            ->where('status', 'HELD')
            ->where(function ($q) {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->sum('participant_count');

        $confirmed = max(0, $booked - $held);
        $capacity = max(1, (int) ($schedule->capacity ?? 7));
        $remaining = max(0, $capacity - $booked);
        $dailyBooked = $this->getDailyBookedParticipants($schedule->date);
        $percentage = $capacity > 0 ? min(100, (int) round(($booked / $capacity) * 100)) : 0;

        $almostFullThreshold = max(1, (int) floor($capacity * 0.25));
        $availability = $schedule->status === 'TIDAK_AKTIF'
            ? 'TIDAK_AKTIF'
            : (($schedule->status === 'PENUH' || $remaining <= 0)
                ? 'PENUH'
                : (($remaining <= $almostFullThreshold || $percentage >= 75) ? 'HAMPIR_PENUH' : 'TERSEDIA'));

        return [
            'id' => $schedule->id,
            'schedule_id' => $schedule->id,
            'template_id' => $schedule->template_id,
            'date' => $schedule->date,
            'time' => substr($schedule->time, 0, 5),
            'capacity' => $capacity,
            'daily_capacity' => null,
            'daily_booked' => $dailyBooked,
            'daily_remaining' => null,
            'ideal_group_size' => $this->getIdealGroupSize(),
            'currentParticipants' => $booked,
            'booked' => $booked,
            'confirmed' => $confirmed,
            'held' => $held,
            'session_remaining' => $remaining,
            'remaining' => $remaining,
            'available' => $remaining,
            'percentage' => $percentage,
            'status' => $schedule->status,
            'availability' => $availability,
            'is_full' => $schedule->status === 'PENUH' || $remaining <= 0,
        ];
    }
}
