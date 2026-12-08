<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\SlotHold;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected WhatsAppService $whatsApp,
        protected RealtimeEventService $realtime
    ) {}

    public function listPayments(array $filters = []): array
    {
        $this->slotCapacity->releaseExpiredHolds();

        $query = Payment::with([
            'reservation.schedule',
            'reservation.latestTransaction',
            'reservation.notificationLogs',
            'histories',
        ])->orderBy('created_at', 'desc');

        if (!empty($filters['status'])) {
            $query->where('payment_status', $filters['status']);
        }

        if (!empty($filters['method'])) {
            $query->where('payment_method', $filters['method']);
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

    public function recordPayment(string $paymentId, array $data): Payment
    {
        $result = DB::transaction(function () use ($paymentId, $data) {
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->firstOrFail();
            $amount = (int) $data['amount'];
            $type = $data['type'] ?? 'PELUNASAN';
            $trxCode = $data['transaction_code'] ?? ('COD-' . strtoupper(Str::random(8)));

            PaymentHistory::create([
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'amount' => $amount,
                'type' => $type,
                'transaction_code' => $trxCode,
                'note' => $data['note'] ?? 'Pembayaran diverifikasi langsung oleh admin.',
            ]);

            $payment->amount_paid += $amount;
            $payment->remaining_amount = max(0, $payment->total_amount - $payment->amount_paid);
            $payment->payment_type = $payment->payment_type ?: ($payment->payment_method === 'ONSITE' ? 'cash_onsite' : 'manual');

            if ($payment->remaining_amount <= 0) {
                $payment->payment_status = 'PAID';
                $payment->paid_at = now();
            } else {
                $payment->payment_status = 'PARTIAL';
            }

            $payment->save();

            // Sync payment_transactions if present
            if ($payment->order_id) {
                PaymentTransaction::where('order_id', $payment->order_id)->update([
                    'payment_status' => $payment->payment_status,
                    'transaction_status' => $payment->payment_status === 'PAID' ? 'settlement' : 'partial',
                    'payment_type' => $payment->payment_type,
                    'paid_at' => $payment->paid_at,
                ]);
            }

            $reservation = Reservation::where('id', $payment->reservation_id)->lockForUpdate()->first();
            $becamePaid = false;

            if ($reservation && $payment->payment_status === 'PAID') {
                if (in_array($reservation->reservation_status, ['MENUNGGU_PEMBAYARAN', 'TERKONFIRMASI'], true)) {
                    $reservation->reservation_status = 'TERKONFIRMASI';
                    $reservation->confirmed_at = $reservation->confirmed_at ?? now();
                    $reservation->save();
                }

                $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                if ($hold) {
                    $hold->status = 'CONFIRMED';
                    $hold->save();
                }

                $schedule = Schedule::where('id', $reservation->schedule_id)->lockForUpdate()->first();
                if ($schedule) {
                    $this->slotCapacity->syncScheduleStatus($schedule);
                }

                $becamePaid = true;
            }

            return [
                'payment' => $payment,
                'reservation' => $reservation,
                'became_paid' => $becamePaid,
            ];
        });

        /** @var Payment $payment */
        $payment = $result['payment'];
        /** @var Reservation|null $reservation */
        $reservation = $result['reservation'];

        if ($result['became_paid'] && $reservation) {
            $this->whatsApp->sendPaidConfirmation($reservation);

            $this->realtime->emit('payment.updated', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'payment_status' => $payment->payment_status,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);

            $this->realtime->emit('reservation.confirmed', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);

            $schedule = Schedule::find($reservation->schedule_id);
            if ($schedule) {
                $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));
            }
        }

        return $payment->load(['reservation.schedule', 'reservation.latestTransaction', 'reservation.notificationLogs', 'histories']);
    }
}
