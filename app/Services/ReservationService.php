<?php

namespace App\Services;

use App\Exceptions\MidtransGatewayException;
use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\Setting;
use App\Models\SlotHold;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

class ReservationService
{
    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected MidtransService $midtrans,
        protected WhatsAppService $whatsApp,
        protected RealtimeEventService $realtime
    ) {}

    /**
     * Create a reservation with atomic DB locking & slot hold.
     * Supports Online Payment (MIDTRANS / FULL_PAYMENT) and Bayar di Lokasi (ONSITE / COD).
     */
    public function createReservation(array $data): array
    {
        $rawMethod = strtoupper((string) ($data['payment_method'] ?? 'MIDTRANS'));
        $isOnsite = in_array($rawMethod, ['ONSITE', 'COD'], true);
        $paymentMethod = $isOnsite ? 'ONSITE' : 'MIDTRANS';

        if (!$isOnsite && !$this->midtrans->isConfigured()) {
            throw new MidtransGatewayException(
                'MIDTRANS_SERVER_KEY belum dikonfigurasi pada environment (.env).',
                'NOT_CONFIGURED',
                422
            );
        }

        // Release any expired holds on this schedule before allocating slots
        $this->slotCapacity->releaseExpiredHolds($data['schedule_id']);

        $created = DB::transaction(function () use ($data, $paymentMethod, $isOnsite) {
            // Lock schedule row to prevent concurrent overbooking
            $schedule = Schedule::where('id', $data['schedule_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($schedule->status === 'TIDAK_AKTIF') {
                throw new InvalidArgumentException('Sesi keberangkatan ini sedang ditutup / tidak aktif.');
            }

            $maxCapacity = min(7, max(1, (int) ($schedule->capacity ?: 7)));
            $requestedCount = (int) $data['participant_count'];

            if ($requestedCount < 1 || $requestedCount > 7) {
                throw new InvalidArgumentException('Jumlah peserta per sesi maksimal 7 orang.');
            }

            // Lock and calculate active booked + held participants
            $bookedCount = (int) Reservation::where('schedule_id', $schedule->id)
                ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                ->where('late_payment_conflict', false)
                ->lockForUpdate()
                ->sum('participant_count');

            if (($bookedCount + $requestedCount) > $maxCapacity) {
                $remaining = max(0, $maxCapacity - $bookedCount);
                if ($remaining <= 0) {
                    throw new InvalidArgumentException('Sesi keberangkatan ini sudah penuh (kapasitas 7 orang).');
                }
                throw new InvalidArgumentException("Sisa slot sesi ini hanya tersedia {$remaining} orang. Anda tidak dapat memesan {$requestedCount} orang.");
            }

            // Always recalculate price server-side from trusted settings (Rp 25.000/person)
            $pricePerPerson = (int) Setting::get('pricePerPerson', 25000);
            $totalPrice = $requestedCount * $pricePerPerson;

            // Generate guaranteed unique reservation code: SRT-YYMMDD-XXX
            $todayCode = date('ymd');
            $latest = Reservation::where('reservation_code', 'LIKE', "SRT-{$todayCode}-%")
                ->orderByDesc('reservation_code')
                ->lockForUpdate()
                ->first();

            $nextNum = 1;
            if ($latest) {
                $parts = explode('-', $latest->reservation_code);
                $lastNum = (int) end($parts);
                $nextNum = $lastNum + 1;
            }

            do {
                $reservationCode = sprintf('SRT-%s-%03d', $todayCode, $nextNum);
                $exists = Reservation::where('reservation_code', $reservationCode)->exists();
                if ($exists) {
                    $nextNum++;
                }
            } while ($exists);

            $groupingOption = $data['grouping_option'] ?? 'WAIT_GROUP';
            $groupingStatus = 'MENUNGGU_PENGELOMPOKAN';
            if ($groupingOption === 'COMPLETE' || $requestedCount >= 7) {
                $groupingStatus = 'KELOMPOK_LENGKAP';
            } elseif ($groupingOption === 'DEPART_NOW') {
                $groupingStatus = 'SIAP_BERANGKAT';
            }

            $holdMinutes = (int) config('services.midtrans.hold_minutes', 15);
            $holdExpiresAt = $isOnsite ? null : now()->addMinutes($holdMinutes);
            $orderId = 'SRT-' . $todayCode . '-' . strtoupper(Str::random(6));

            $reservation = Reservation::create([
                'id' => (string) Str::uuid(),
                'reservation_code' => $reservationCode,
                'schedule_id' => $schedule->id,
                'name' => $data['name'],
                'phone' => $data['phone'],
                'whatsapp_opt_in' => array_key_exists('whatsapp_opt_in', $data) ? (bool) $data['whatsapp_opt_in'] : true,
                'email' => $data['email'] ?? null,
                'participant_count' => $requestedCount,
                'payment_participant_count' => $requestedCount,
                'grouping_option' => $groupingOption,
                'reservation_status' => 'MENUNGGU_PEMBAYARAN',
                'hold_expires_at' => $holdExpiresAt,
                'grouping_status' => $groupingStatus,
                'total_price' => $totalPrice,
            ]);

            $payment = Payment::create([
                'id' => (string) Str::uuid(),
                'reservation_id' => $reservation->id,
                'order_id' => $orderId,
                'payment_method' => $paymentMethod,
                'total_amount' => $totalPrice,
                'amount_paid' => 0,
                'remaining_amount' => $totalPrice,
                'payment_status' => $isOnsite ? 'UNPAID' : 'PENDING',
                'transaction_code' => $orderId,
                'expired_at' => $holdExpiresAt,
            ]);

            $transaction = PaymentTransaction::create([
                'id' => (string) Str::uuid(),
                'reservation_id' => $reservation->id,
                'order_id' => $orderId,
                'payment_method' => $paymentMethod,
                'gross_amount' => $totalPrice,
                'payment_status' => $isOnsite ? 'UNPAID' : 'PENDING',
                'transaction_status' => $isOnsite ? 'cod_pending' : 'pending',
                'expired_at' => $holdExpiresAt,
            ]);

            SlotHold::create([
                'id' => (string) Str::uuid(),
                'schedule_id' => $schedule->id,
                'reservation_id' => $reservation->id,
                'participant_count' => $requestedCount,
                'status' => 'HELD',
                'expires_at' => $holdExpiresAt,
            ]);

            if (($bookedCount + $requestedCount) >= $maxCapacity) {
                $schedule->update(['status' => 'PENUH']);
            }

            return [
                'reservation' => $reservation,
                'payment' => $payment,
                'transaction' => $transaction,
                'schedule' => $schedule,
            ];
        });

        /** @var Reservation $reservation */
        $reservation = $created['reservation'];
        /** @var PaymentTransaction $transaction */
        $transaction = $created['transaction'];
        /** @var Schedule $schedule */
        $schedule = $created['schedule'];

        $snapData = null;
        $checkoutMode = strtolower((string) ($data['checkout_mode'] ?? 'snap'));

        if (!$isOnsite && $checkoutMode !== 'core_api') {
            try {
                $snapData = $this->midtrans->createSnapTransaction($reservation, $transaction);
            } catch (Throwable $e) {
                // Release held slot cleanly if Snap token generation failed so slot is not leaked
                DB::transaction(function () use ($reservation, $transaction, $schedule) {
                    $reservation->update(['reservation_status' => 'GAGAL']);
                    $transaction->update(['payment_status' => 'FAILED', 'transaction_status' => 'snap_error']);
                    Payment::where('reservation_id', $reservation->id)->update(['payment_status' => 'FAILED']);
                    SlotHold::where('reservation_id', $reservation->id)->update([
                        'status' => 'RELEASED',
                        'released_at' => now(),
                    ]);
                    $lockedSchedule = Schedule::where('id', $schedule->id)->lockForUpdate()->first();
                    if ($lockedSchedule) {
                        $this->slotCapacity->syncScheduleStatus($lockedSchedule);
                    }
                });

                if ($e instanceof MidtransGatewayException) {
                    throw $e;
                }

                throw new InvalidArgumentException($e->getMessage());
            }
        } else {
            // Send dedicated COD WhatsApp confirmation (non-blocking)
            $this->whatsApp->sendCodConfirmation($reservation);
        }

        $reservation->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']);

        $this->realtime->emit('payment.updated', [
            'reservation_id' => $reservation->id,
            'reservation_code' => $reservation->reservation_code,
            'payment_status' => $reservation->payment?->payment_status,
            'schedule_id' => $schedule->id,
        ], $schedule->id, $reservation->id);

        $freshSchedule = Schedule::find($schedule->id);
        if ($freshSchedule) {
            $this->realtime->emitScheduleCapacity($freshSchedule, $this->slotCapacity->getScheduleMetrics($freshSchedule));
        }

        return [
            'reservation' => $reservation,
            'snap_token' => $snapData['token'] ?? null,
            'snap_redirect_url' => $snapData['redirect_url'] ?? null,
            'order_id' => $transaction->order_id,
        ];
    }

    public function checkReservation(string $query): Collection
    {
        $this->slotCapacity->releaseExpiredHolds();

        $cleanQuery = trim($query);

        return Reservation::with([
            'schedule',
            'payment.histories',
            'latestTransaction',
            'slotHold',
            'notificationLogs',
            'groupMember.group',
            'changeRequests',
        ])
            ->where(function ($q) use ($cleanQuery) {
                $q->where('reservation_code', 'LIKE', "%{$cleanQuery}%")
                  ->orWhere('phone', 'LIKE', "%{$cleanQuery}%")
                  ->orWhere('email', 'LIKE', "%{$cleanQuery}%");
            })
            ->orderBy('created_at', 'desc')
            ->get();
    }

    public function listReservations(array $filters = []): array
    {
        $this->slotCapacity->releaseExpiredHolds();

        $query = Reservation::with([
            'schedule',
            'payment',
            'latestTransaction',
            'slotHold',
            'notificationLogs',
            'groupMember.group',
        ])->orderBy('created_at', 'desc');

        if (!empty($filters['status'])) {
            $query->where('reservation_status', $filters['status']);
        }

        if (!empty($filters['date'])) {
            $query->whereHas('schedule', function ($q) use ($filters) {
                $q->where('date', $filters['date']);
            });
        }

        if (!empty($filters['search'])) {
            $search = $filters['search'];
            $query->where(function ($q) use ($search) {
                $q->where('reservation_code', 'LIKE', "%{$search}%")
                  ->orWhere('name', 'LIKE', "%{$search}%")
                  ->orWhere('phone', 'LIKE', "%{$search}%");
            });
        }

        $perPage = (int) ($filters['per_page'] ?? 15);
        $paginated = $query->paginate($perPage);

        return [
            'data' => $paginated->items(),
            'current_page' => $paginated->currentPage(),
            'last_page' => $paginated->lastPage(),
            'total' => $paginated->total(),
        ];
    }

    public function updateStatus(string $id, string $status, ?int $actualParticipants = null): Reservation
    {
        $syncResult = DB::transaction(function () use ($id, $status, $actualParticipants) {
            $reservation = Reservation::where('id', $id)->lockForUpdate()->firstOrFail();
            $previousStatus = $reservation->reservation_status;
            $reservation->reservation_status = $status;

            if ($status === 'TERKONFIRMASI') {
                if (!$reservation->confirmed_at) {
                    $reservation->confirmed_at = now();
                }
                $reservation->hold_expires_at = null;
            }
            if ($actualParticipants !== null) {
                $reservation->actual_participant_count = $actualParticipants;
            }
            $reservation->save();

            $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
            if ($hold) {
                if (in_array($status, ['TERKONFIRMASI', 'SELESAI'], true)) {
                    $hold->status = 'CONFIRMED';
                    $hold->expires_at = null;
                } elseif (in_array($status, SlotCapacityService::INACTIVE_RESERVATION_STATUSES, true)) {
                    $hold->status = 'RELEASED';
                    $hold->released_at = now();
                }
                $hold->save();
            }

            $paymentUpdated = false;
            if (in_array($status, SlotCapacityService::INACTIVE_RESERVATION_STATUSES, true)) {
                $payment = Payment::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                if ($payment && in_array($payment->payment_status, ['UNPAID', 'PENDING', 'PARTIAL'], true)) {
                    $payment->payment_status = $status === 'KADALUARSA' ? 'EXPIRED' : 'CANCELLED';
                    $payment->save();
                    $paymentUpdated = true;
                }

                PaymentTransaction::where('reservation_id', $reservation->id)
                    ->whereIn('payment_status', ['UNPAID', 'PENDING', 'PARTIAL'])
                    ->update([
                        'payment_status' => $status === 'KADALUARSA' ? 'EXPIRED' : 'CANCELLED',
                        'transaction_status' => $status === 'KADALUARSA' ? 'expire' : 'cancel',
                    ]);
            }

            $schedule = Schedule::where('id', $reservation->schedule_id)->lockForUpdate()->first();
            if ($schedule) {
                $this->slotCapacity->syncScheduleStatus($schedule);
            }

            return [
                'reservation' => $reservation,
                'became_confirmed' => $previousStatus !== 'TERKONFIRMASI' && $status === 'TERKONFIRMASI',
                'payment_updated' => $paymentUpdated,
            ];
        });

        /** @var Reservation $reservation */
        $reservation = $syncResult['reservation'];

        if ($syncResult['became_confirmed']) {
            $this->realtime->emit('reservation.confirmed', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);
        }

        if ($syncResult['payment_updated']) {
            $this->realtime->emit('payment.updated', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'reservation_status' => $reservation->reservation_status,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);
        }

        $schedule = Schedule::find($reservation->schedule_id);
        if ($schedule) {
            $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));
        }

        return $reservation->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']);
    }

    public function updateGroupingStatus(string $id, string $groupingStatus): Reservation
    {
        $reservation = Reservation::findOrFail($id);
        $reservation->grouping_status = $groupingStatus;
        $reservation->save();

        return $reservation;
    }
}
