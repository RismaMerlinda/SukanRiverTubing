<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\Reservation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PaymentService
{
    public function listPayments(array $filters = []): array
    {
        $query = Payment::with(['reservation.schedule', 'histories'])
            ->orderBy('created_at', 'desc');

        if (!empty($filters['status'])) {
            $query->where('payment_status', $filters['status']);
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
        return DB::transaction(function () use ($paymentId, $data) {
            $payment = Payment::findOrFail($paymentId);
            $amount = (int) $data['amount'];
            $type = $data['type'] ?? 'PELUNASAN';

            PaymentHistory::create([
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'amount' => $amount,
                'type' => $type,
                'transaction_code' => $data['transaction_code'] ?? 'TRX-' . strtoupper(Str::random(8)),
                'note' => $data['note'] ?? null,
            ]);

            $payment->amount_paid += $amount;
            $payment->remaining_amount = max(0, $payment->total_amount - $payment->amount_paid);

            if ($payment->remaining_amount <= 0) {
                $payment->payment_status = 'PAID';
                $payment->paid_at = now();
            } else {
                $payment->payment_status = 'PARTIAL';
            }

            $payment->save();

            // Update reservation status to TERKONFIRMASI if paid or partial
            $reservation = $payment->reservation;
            if ($reservation && $reservation->reservation_status === 'MENUNGGU_PEMBAYARAN') {
                $reservation->reservation_status = 'TERKONFIRMASI';
                $reservation->save();
            }

            return $payment->load(['reservation.schedule', 'histories']);
        });
    }
}
