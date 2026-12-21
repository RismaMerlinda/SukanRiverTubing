<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\SlotHold;
use Illuminate\Support\Facades\DB;

class SlotCapacityService
{
    public const INACTIVE_RESERVATION_STATUSES = ['BATAL', 'KADALUARSA', 'GAGAL'];

    public function __construct(
        protected RealtimeEventService $realtime
    ) {}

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

        // Emit realtime events outside transaction so subscribers observe committed DB state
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
     * Synchronize schedule.status (AKTIF vs PENUH) from active bookings + holds.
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
     * Calculate exact capacity metrics for a schedule.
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
        $capacity = min(7, max(1, (int) ($schedule->capacity ?: 7)));
        $available = max(0, $capacity - $booked);
        $percentage = $capacity > 0 ? min(100, (int) round(($booked / $capacity) * 100)) : 0;

        $availability = ($schedule->status === 'PENUH' || $available <= 0)
            ? 'PENUH'
            : ($available <= 2 || $percentage >= 70 ? 'HAMPIR_PENUH' : 'TERSEDIA');

        return [
            'id' => $schedule->id,
            'schedule_id' => $schedule->id,
            'date' => $schedule->date,
            'time' => substr($schedule->time, 0, 5),
            'capacity' => $capacity,
            'currentParticipants' => $booked,
            'booked' => $booked,
            'confirmed' => $confirmed,
            'held' => $held,
            'remaining' => $available,
            'available' => $available,
            'percentage' => $percentage,
            'status' => $schedule->status,
            'availability' => $availability,
            'is_full' => $available <= 0,
        ];
    }
}
