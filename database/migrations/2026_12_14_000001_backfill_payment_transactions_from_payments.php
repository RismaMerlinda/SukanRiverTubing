<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        $payments = DB::table('payments')->orderBy('created_at')->get();

        foreach ($payments as $payment) {
            $alreadyExists = DB::table('payment_transactions')
                ->where('reservation_id', $payment->reservation_id)
                ->exists();

            if ($alreadyExists) {
                continue;
            }

            $reservation = DB::table('reservations')->where('id', $payment->reservation_id)->first();
            if (!$reservation) {
                continue;
            }

            $baseOrderId = $payment->order_id
                ?: ($payment->transaction_code ?: ('ONSITE-' . $reservation->reservation_code));

            $orderId = $baseOrderId;
            $suffix = 1;
            while (DB::table('payment_transactions')->where('order_id', $orderId)->exists()) {
                $orderId = $baseOrderId . '-' . $suffix;
                $suffix++;
            }

            if (empty($payment->order_id)) {
                $orderConflict = DB::table('payments')
                    ->where('order_id', $orderId)
                    ->where('id', '!=', $payment->id)
                    ->exists();
                if (!$orderConflict) {
                    DB::table('payments')
                        ->where('id', $payment->id)
                        ->update(['order_id' => $orderId]);
                }
            }

            $isOnsite = in_array(strtoupper((string) $payment->payment_method), ['ONSITE', 'COD'], true);
            $paymentType = $payment->payment_type ?: ($isOnsite ? 'cash_onsite' : 'manual_transfer');

            $transactionStatus = match (strtoupper((string) $payment->payment_status)) {
                'PAID' => 'settlement',
                'PARTIAL' => 'partial',
                'EXPIRED' => 'expire',
                'CANCELLED' => 'cancel',
                'FAILED' => 'deny',
                'REFUNDED' => 'refund',
                default => $isOnsite ? 'cod_pending' : 'unpaid',
            };

            DB::table('payment_transactions')->insert([
                'id' => (string) Str::uuid(),
                'reservation_id' => $payment->reservation_id,
                'order_id' => $orderId,
                'transaction_id' => $payment->transaction_id,
                'payment_method' => $payment->payment_method,
                'payment_type' => $paymentType,
                'gross_amount' => (int) $payment->total_amount,
                'payment_status' => $payment->payment_status,
                'transaction_status' => $transactionStatus,
                'fraud_status' => $payment->fraud_status,
                'snap_token' => $payment->snap_token,
                'snap_redirect_url' => null,
                'raw_payload' => json_encode([
                    'backfilled_from_payment_id' => $payment->id,
                    'original_transaction_code' => $payment->transaction_code,
                    'source' => 'legacy_payment_sync',
                ]),
                'paid_at' => $payment->paid_at,
                'expired_at' => $payment->expired_at,
                'created_at' => $payment->created_at,
                'updated_at' => $payment->updated_at,
            ]);
        }
    }

    public function down(): void
    {
        // Non-destructive: do not delete payment transaction records on rollback.
    }
};
