<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PaymentTransaction extends Model
{
    use HasUuids;

    protected $table = 'payment_transactions';

    protected $appends = ['payment_instructions'];

    protected $fillable = [
        'reservation_id',
        'order_id',
        'transaction_id',
        'payment_method',
        'payment_type',
        'gross_amount',
        'payment_status',
        'transaction_status',
        'fraud_status',
        'snap_token',
        'snap_redirect_url',
        'raw_payload',
        'paid_at',
        'expired_at',
    ];

    protected function casts(): array
    {
        return [
            'gross_amount' => 'integer',
            'raw_payload' => 'array',
            'paid_at' => 'datetime',
            'expired_at' => 'datetime',
        ];
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class, 'reservation_id');
    }

    public function getPaymentInstructionsAttribute(): ?array
    {
        $payload = is_array($this->raw_payload) ? $this->raw_payload : [];
        $channel = $payload['selected_channel'] ?? null;

        $hasCoreFields = $channel !== null
            || !empty($payload['va_numbers'])
            || !empty($payload['permata_va_number'])
            || !empty($payload['bill_key'])
            || !empty($payload['qr_string'])
            || !empty($payload['actions']);

        if (!$hasCoreFields) {
            return null;
        }

        $paymentType = strtolower((string) ($payload['payment_type'] ?? $this->payment_type ?? ''));
        $actions = is_array($payload['actions'] ?? null) ? $payload['actions'] : [];

        $qrImageUrl = null;
        $deeplinkUrl = null;
        foreach ($actions as $action) {
            $name = strtolower((string) ($action['name'] ?? ''));
            if (in_array($name, ['generate-qr-code-v2', 'generate-qr-code'], true) && !$qrImageUrl) {
                $qrImageUrl = $action['url'] ?? null;
            }
            if ($name === 'deeplink-redirect' && !$deeplinkUrl) {
                $deeplinkUrl = $action['url'] ?? null;
            }
        }

        $vaNumber = null;
        $bank = null;
        if (!empty($payload['va_numbers'][0]['va_number'])) {
            $vaNumber = $payload['va_numbers'][0]['va_number'];
            $bank = strtoupper((string) ($payload['va_numbers'][0]['bank'] ?? ''));
        } elseif (!empty($payload['permata_va_number'])) {
            $vaNumber = $payload['permata_va_number'];
            $bank = 'PERMATA';
        } elseif (!empty($payload['bill_key'])) {
            $bank = 'MANDIRI';
        }

        $category = match (true) {
            $channel === 'qris' || $paymentType === 'qris' => 'qris',
            in_array($channel, ['gopay', 'shopeepay'], true) || in_array($paymentType, ['gopay', 'shopeepay'], true) => 'ewallet',
            default => 'va',
        };

        $labelMap = [
            'qris' => 'QRIS',
            'gopay' => 'GoPay',
            'shopeepay' => 'ShopeePay',
            'bca_va' => 'BCA Virtual Account',
            'bni_va' => 'BNI Virtual Account',
            'bri_va' => 'BRI Virtual Account (BRIVA)',
            'mandiri_bill' => 'Mandiri Bill Payment',
            'permata_va' => 'Permata Virtual Account',
        ];

        return [
            'channel' => $channel,
            'category' => $category,
            'label' => $labelMap[$channel] ?? strtoupper(str_replace('_', ' ', $paymentType ?: 'PEMBAYARAN DIGITAL')),
            'payment_type' => $paymentType,
            'bank' => $bank,
            'va_number' => $vaNumber,
            'biller_code' => $payload['biller_code'] ?? null,
            'bill_key' => $payload['bill_key'] ?? null,
            'qr_image_url' => $qrImageUrl,
            'qr_string' => $payload['qr_string'] ?? null,
            'deeplink_url' => $deeplinkUrl,
            'expiry_time' => $payload['expiry_time'] ?? ($this->expired_at ? $this->expired_at->format('Y-m-d H:i:s') : null),
        ];
    }
}
