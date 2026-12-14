<?php

namespace App\Services;

use App\Exceptions\MidtransGatewayException;
use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\SlotHold;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class MidtransService
{
    public const CORE_API_CHANNELS = [
        'qris' => [
            'id' => 'qris',
            'category' => 'qris',
            'name' => 'QRIS',
            'subtitle' => 'Scan QR dari GoPay, OVO, DANA, ShopeePay, LinkAja, atau Mobile Banking',
            'badge' => 'Instan',
        ],
        'gopay' => [
            'id' => 'gopay',
            'category' => 'ewallet',
            'name' => 'GoPay',
            'subtitle' => 'Bayar via aplikasi Gojek atau scan QR GoPay',
            'badge' => 'E-Wallet',
        ],
        'shopeepay' => [
            'id' => 'shopeepay',
            'category' => 'ewallet',
            'name' => 'ShopeePay',
            'subtitle' => 'Bayar langsung lewat aplikasi Shopee / ShopeePay',
            'badge' => 'E-Wallet',
        ],
        'bca_va' => [
            'id' => 'bca_va',
            'category' => 'va',
            'name' => 'BCA Virtual Account',
            'subtitle' => 'Transfer via BCA Mobile, myBCA, KlikBCA, atau ATM BCA',
            'badge' => 'Virtual Account',
        ],
        'bni_va' => [
            'id' => 'bni_va',
            'category' => 'va',
            'name' => 'BNI Virtual Account',
            'subtitle' => 'Transfer via BNI Mobile Banking, Internet Banking, atau ATM BNI',
            'badge' => 'Virtual Account',
        ],
        'bri_va' => [
            'id' => 'bri_va',
            'category' => 'va',
            'name' => 'BRI Virtual Account (BRIVA)',
            'subtitle' => 'Transfer via BRImo, Internet Banking BRI, atau ATM BRI',
            'badge' => 'Virtual Account',
        ],
        'mandiri_bill' => [
            'id' => 'mandiri_bill',
            'category' => 'va',
            'name' => 'Mandiri Bill Payment',
            'subtitle' => 'Bayar melalui Livin\' by Mandiri atau ATM Mandiri',
            'badge' => 'Bill Payment',
        ],
        'permata_va' => [
            'id' => 'permata_va',
            'category' => 'va',
            'name' => 'Permata Virtual Account',
            'subtitle' => 'Transfer melalui PermataMobile X atau ATM jaringan Prima/Bersama',
            'badge' => 'Virtual Account',
        ],
    ];

    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected WhatsAppService $whatsApp,
        protected RealtimeEventService $realtime
    ) {}

    public function isProduction(): bool
    {
        return (bool) config('services.midtrans.is_production', false);
    }

    public function isConfigured(): bool
    {
        return !empty(config('services.midtrans.server_key'))
            && !empty(config('services.midtrans.client_key'));
    }

    public function getAvailableChannels(): array
    {
        if (!$this->isConfigured()) {
            return [];
        }

        return array_values(self::CORE_API_CHANNELS);
    }

    public function getClientConfig(): array
    {
        $isProd = $this->isProduction();

        return [
            'is_configured' => $this->isConfigured(),
            'is_production' => $isProd,
            'core_api_enabled' => $this->isConfigured(),
            'available_channels' => $this->getAvailableChannels(),
            'client_key' => config('services.midtrans.client_key') ?: null,
            'snap_js_url' => $isProd
                ? 'https://app.midtrans.com/snap/snap.js'
                : 'https://app.sandbox.midtrans.com/snap/snap.js',
        ];
    }

    protected function snapBaseUrl(): string
    {
        return $this->isProduction()
            ? 'https://app.midtrans.com/snap/v1'
            : 'https://app.sandbox.midtrans.com/snap/v1';
    }

    protected function apiBaseUrl(): string
    {
        return $this->isProduction()
            ? 'https://api.midtrans.com/v2'
            : 'https://api.sandbox.midtrans.com/v2';
    }

    protected function serverKey(): string
    {
        return (string) config('services.midtrans.server_key', '');
    }

    protected function signatureKeySecret(): string
    {
        return (string) (config('services.midtrans.signature_key') ?: '');
    }

    protected function midtransHttpClient(string $serverKey, ?int $connectTimeout = null, ?int $timeout = null): PendingRequest
    {
        $connectSec = $connectTimeout ?? max(10, (int) config('services.midtrans.connect_timeout', 15));
        $requestSec = $timeout ?? max(15, (int) config('services.midtrans.timeout', 30));

        $client = Http::withBasicAuth($serverKey, '')
            ->acceptJson()
            ->connectTimeout($connectSec)
            ->timeout($requestSec);

        // Midtrans Sandbox API endpoints resolve to IPv4 only; force IPv4 to avoid Windows dual-stack DNS/socket stalls.
        if (defined('CURLOPT_IPRESOLVE') && defined('CURL_IPRESOLVE_V4')) {
            $client = $client->withOptions([
                'curl' => [
                    CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
                ],
            ]);
        }

        return $client;
    }

    /**
     * Check whether an order already exists at Midtrans before deciding on retry/failure after a timeout.
     */
    protected function tryCheckExistingTransaction(string $orderId): ?array
    {
        if (!$this->isConfigured() || $orderId === '') {
            return null;
        }

        try {
            $status = $this->getTransactionStatus($orderId);
            if (!empty($status['transaction_status']) || !empty($status['transaction_id'])) {
                return $status;
            }
        } catch (Throwable $e) {
            // 404 (not created yet) or offline -> treat as not found on gateway
        }

        return null;
    }

    /**
     * Create a Midtrans Snap transaction from server-validated reservation data.
     */
    public function createSnapTransaction(Reservation $reservation, PaymentTransaction $transaction): array
    {
        $serverKey = $this->serverKey();
        if (empty($serverKey)) {
            throw new MidtransGatewayException(
                'MIDTRANS_SERVER_KEY belum dikonfigurasi pada environment (.env).',
                'NOT_CONFIGURED',
                422
            );
        }

        $reservation->loadMissing('schedule');
        $holdMinutes = (int) config('services.midtrans.hold_minutes', 15);
        $requestOrigin = (!app()->runningInConsole() && request()) ? rtrim(request()->getSchemeAndHttpHost(), '/') : null;
        $appUrl = $requestOrigin ?: rtrim((string) config('app.url', 'http://localhost:8089'), '/');
        $finishUrl = config('services.midtrans.finish_url') ?: "{$appUrl}/#/cek-reservasi?code={$reservation->reservation_code}";
        $unfinishUrl = config('services.midtrans.unfinish_url') ?: "{$appUrl}/#/jadwal";
        $errorUrl = config('services.midtrans.error_url') ?: "{$appUrl}/#/jadwal";

        $unitPrice = (int) round($transaction->gross_amount / max(1, (int) $reservation->participant_count));
        $scheduleLabel = ($reservation->schedule?->date ?? '') . ' ' . substr((string) ($reservation->schedule?->time ?? ''), 0, 5) . ' WIB';

        $payload = [
            'transaction_details' => [
                'order_id' => $transaction->order_id,
                'gross_amount' => (int) $transaction->gross_amount,
            ],
            'item_details' => [
                [
                    'id' => 'SRT-TICKET',
                    'price' => $unitPrice,
                    'quantity' => (int) $reservation->participant_count,
                    'name' => substr("Tiket River Tubing ({$scheduleLabel})", 0, 50),
                ],
            ],
            'customer_details' => [
                'first_name' => $reservation->name,
                'email' => $reservation->email ?: 'guest+' . strtolower($reservation->reservation_code) . '@sukanrivertubing.local',
                'phone' => $this->whatsApp->normalizePhone($reservation->phone),
            ],
            'expiry' => [
                'start_time' => now()->format('Y-m-d H:i:s O'),
                'unit' => 'minute',
                'duration' => $holdMinutes,
            ],
            'callbacks' => [
                'finish' => $finishUrl,
                'unfinish' => $unfinishUrl,
                'error' => $errorUrl,
            ],
        ];

        $headers = [
            'Accept' => 'application/json',
            'Content-Type' => 'application/json',
        ];

        $overrideNotificationUrl = config('services.midtrans.notification_url');
        if (!empty($overrideNotificationUrl)) {
            $headers['X-Override-Notification'] = $overrideNotificationUrl;
        }

        $endpoint = $this->snapBaseUrl() . '/transactions';
        $response = null;
        $maxAttempts = 2;

        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            try {
                $response = $this->midtransHttpClient($serverKey)
                    ->withHeaders($headers)
                    ->post($endpoint, $payload);
                break;
            } catch (ConnectionException $e) {
                $classified = MidtransGatewayException::fromConnectionException($e);

                Log::warning('Midtrans Snap connection error', [
                    'order_id' => $transaction->order_id,
                    'attempt' => $attempt,
                    'error_type' => $classified->getErrorType(),
                    'endpoint' => $endpoint,
                    'diagnostic' => $e->getMessage(),
                ]);

                // Before retrying a timed-out request, check Midtrans Status API to avoid duplicate transactions
                $existing = $this->tryCheckExistingTransaction($transaction->order_id);
                if ($existing !== null) {
                    $this->applyVerifiedTransactionState($existing);
                    throw new MidtransGatewayException(
                        'Transaksi sebelumnya terdeteksi pada sistem pembayaran. Silakan periksa status reservasi Anda.',
                        'GATEWAY_ERROR',
                        503,
                        $e
                    );
                }

                if ($attempt >= $maxAttempts) {
                    throw $classified;
                }

                // Short backoff before a single idempotent retry with the exact same order_id
                usleep(app()->runningUnitTests() ? 1000 : 400000);
            }
        }

        if (!$response || !$response->successful()) {
            $httpStatus = $response ? $response->status() : 502;
            $errBody = $response ? $response->json() : [];
            $msg = is_array($errBody['error_messages'] ?? null)
                ? implode(', ', $errBody['error_messages'])
                : ($errBody['status_message'] ?? 'Gagal membuat transaksi Midtrans Snap.');
            $classified = MidtransGatewayException::fromHttpStatus($httpStatus, (string) $msg);

            Log::error('Midtrans Snap creation failed', [
                'order_id' => $transaction->order_id,
                'http_status' => $httpStatus,
                'error_type' => $classified->getErrorType(),
                'message' => $msg,
            ]);

            throw $classified;
        }

        $data = $response->json();

        $transaction->snap_token = $data['token'] ?? null;
        $transaction->snap_redirect_url = $data['redirect_url'] ?? null;
        $transaction->save();

        Payment::where('reservation_id', $reservation->id)->update([
            'snap_token' => $transaction->snap_token,
        ]);

        return [
            'token' => $transaction->snap_token,
            'redirect_url' => $transaction->snap_redirect_url,
            'order_id' => $transaction->order_id,
        ];
    }

    /**
     * Charge a reservation via Midtrans Core API (/v2/charge) for Custom Checkout UI.
     */
    public function chargeCoreApi(Reservation $reservation, string $channel): array
    {
        if (!array_key_exists($channel, self::CORE_API_CHANNELS)) {
            throw new \InvalidArgumentException('Metode pembayaran tidak didukung.');
        }

        $serverKey = $this->serverKey();
        if (empty($serverKey) || !$this->isConfigured()) {
            throw new MidtransGatewayException(
                'MIDTRANS_SERVER_KEY belum dikonfigurasi pada environment (.env).',
                'NOT_CONFIGURED',
                422
            );
        }

        $this->slotCapacity->releaseExpiredHolds($reservation->schedule_id);

        $prep = DB::transaction(function () use ($reservation, $channel) {
            /** @var Reservation $lockedRes */
            $lockedRes = Reservation::with(['schedule', 'payment'])
                ->where('id', $reservation->id)
                ->lockForUpdate()
                ->firstOrFail();

            if (in_array($lockedRes->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                throw new \InvalidArgumentException('Reservasi ini sudah dibatalkan atau kedaluwarsa. Silakan buat reservasi baru.');
            }

            $payment = Payment::where('reservation_id', $lockedRes->id)->lockForUpdate()->first();
            if ($payment && $payment->payment_status === 'PAID') {
                $existingTx = PaymentTransaction::where('reservation_id', $lockedRes->id)
                    ->orderByDesc('created_at')
                    ->first();

                return [
                    'already_paid' => true,
                    'reservation' => $lockedRes,
                    'tx' => $existingTx,
                ];
            }

            $tx = PaymentTransaction::where('reservation_id', $lockedRes->id)
                ->orderByDesc('created_at')
                ->lockForUpdate()
                ->first();

            if (!$tx) {
                $orderId = $payment?->order_id ?: $lockedRes->reservation_code;
                $tx = PaymentTransaction::create([
                    'id' => (string) Str::uuid(),
                    'reservation_id' => $lockedRes->id,
                    'order_id' => $orderId,
                    'payment_method' => 'MIDTRANS',
                    'gross_amount' => (int) $lockedRes->total_price,
                    'payment_status' => 'PENDING',
                    'transaction_status' => 'awaiting_method',
                    'expired_at' => $lockedRes->hold_expires_at,
                ]);
            }

            $existingPayload = is_array($tx->raw_payload) ? $tx->raw_payload : [];
            $existingChannel = $existingPayload['selected_channel'] ?? null;
            $hasExistingInstructions = $tx->payment_instructions !== null;

            if (
                $hasExistingInstructions
                && $existingChannel === $channel
                && $tx->payment_status === 'PENDING'
                && ($tx->expired_at === null || $tx->expired_at->isFuture())
            ) {
                return [
                    'reused' => true,
                    'reservation' => $lockedRes,
                    'tx' => $tx,
                ];
            }

            // If user switches channel after an earlier Core API charge was issued, cancel old order_id and create a fresh transaction row
            $cancelOldOrderId = null;
            if (!empty($tx->transaction_id) || ($hasExistingInstructions && $existingChannel !== $channel)) {
                $cancelOldOrderId = $tx->order_id;
                $tx->payment_status = 'CANCELLED';
                $tx->transaction_status = 'replaced';
                $tx->save();

                $newOrderId = $lockedRes->reservation_code . '-' . strtoupper(Str::random(4));
                while (PaymentTransaction::where('order_id', $newOrderId)->exists()) {
                    $newOrderId = $lockedRes->reservation_code . '-' . strtoupper(Str::random(4));
                }

                if ($payment) {
                    $payment->order_id = $newOrderId;
                    $payment->transaction_code = $newOrderId;
                    $payment->payment_type = null;
                    $payment->transaction_id = null;
                    $payment->save();
                }

                $tx = PaymentTransaction::create([
                    'id' => (string) Str::uuid(),
                    'reservation_id' => $lockedRes->id,
                    'order_id' => $newOrderId,
                    'payment_method' => 'MIDTRANS',
                    'gross_amount' => (int) $lockedRes->total_price,
                    'payment_status' => 'PENDING',
                    'transaction_status' => 'awaiting_method',
                    'expired_at' => $lockedRes->hold_expires_at,
                ]);
            }

            return [
                'already_paid' => false,
                'reused' => false,
                'cancel_old_order_id' => $cancelOldOrderId,
                'reservation' => $lockedRes,
                'tx' => $tx,
            ];
        });

        if (!empty($prep['already_paid']) || !empty($prep['reused'])) {
            /** @var Reservation $res */
            $res = $prep['reservation']->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']);
            return [
                'reservation' => $res,
                'transaction' => $prep['tx'],
                'instructions' => $prep['tx']?->payment_instructions,
            ];
        }

        if (!empty($prep['cancel_old_order_id'])) {
            try {
                $this->midtransHttpClient($serverKey, 8, 12)
                    ->post($this->apiBaseUrl() . '/' . urlencode($prep['cancel_old_order_id']) . '/cancel');
            } catch (Throwable $e) {
                // Best-effort cancel on gateway
            }
        }

        /** @var Reservation $lockedRes */
        $lockedRes = $prep['reservation'];
        /** @var PaymentTransaction $tx */
        $tx = $prep['tx'];

        $requestOrigin = (!app()->runningInConsole() && request()) ? rtrim(request()->getSchemeAndHttpHost(), '/') : null;
        $appUrl = $requestOrigin ?: rtrim((string) config('app.url', 'http://localhost:8000'), '/');
        $callbackUrl = "{$appUrl}/#/pembayaran/{$lockedRes->reservation_code}";

        $remainingMinutes = $lockedRes->hold_expires_at
            ? max(1, min(60, (int) ceil(now()->diffInSeconds($lockedRes->hold_expires_at, false) / 60)))
            : max(1, (int) config('services.midtrans.hold_minutes', 15));

        $unitPrice = (int) round($tx->gross_amount / max(1, (int) $lockedRes->participant_count));
        $scheduleLabel = ($lockedRes->schedule?->date ?? '') . ' ' . substr((string) ($lockedRes->schedule?->time ?? ''), 0, 5) . ' WIB';

        $channelPayload = match ($channel) {
            'qris' => ['payment_type' => 'qris'],
            'gopay' => [
                'payment_type' => 'gopay',
                'gopay' => [
                    'enable_callback' => true,
                    'callback_url' => $callbackUrl,
                ],
            ],
            'shopeepay' => [
                'payment_type' => 'shopeepay',
                'shopeepay' => [
                    'callback_url' => $callbackUrl,
                ],
            ],
            'bca_va' => ['payment_type' => 'bank_transfer', 'bank_transfer' => ['bank' => 'bca']],
            'bni_va' => ['payment_type' => 'bank_transfer', 'bank_transfer' => ['bank' => 'bni']],
            'bri_va' => ['payment_type' => 'bank_transfer', 'bank_transfer' => ['bank' => 'bri']],
            'mandiri_bill' => [
                'payment_type' => 'echannel',
                'echannel' => [
                    'bill_info1' => 'Sukan River Tubing',
                    'bill_info2' => $lockedRes->reservation_code,
                ],
            ],
            'permata_va' => ['payment_type' => 'permata'],
        };

        $payload = array_merge([
            'transaction_details' => [
                'order_id' => $tx->order_id,
                'gross_amount' => (int) $tx->gross_amount,
            ],
            'item_details' => [
                [
                    'id' => 'SRT-TICKET',
                    'price' => $unitPrice,
                    'quantity' => (int) $lockedRes->participant_count,
                    'name' => substr("Tiket River Tubing ({$scheduleLabel})", 0, 50),
                ],
            ],
            'customer_details' => [
                'first_name' => $lockedRes->name,
                'email' => $lockedRes->email ?: 'guest+' . strtolower($lockedRes->reservation_code) . '@sukanrivertubing.local',
                'phone' => $this->whatsApp->normalizePhone($lockedRes->phone),
            ],
            'custom_expiry' => [
                'order_time' => now()->format('Y-m-d H:i:s O'),
                'expiry_duration' => $remainingMinutes,
                'unit' => 'minute',
            ],
        ], $channelPayload);

        $headers = [
            'Accept' => 'application/json',
            'Content-Type' => 'application/json',
        ];
        $overrideNotificationUrl = config('services.midtrans.notification_url');
        if (!empty($overrideNotificationUrl)) {
            $headers['X-Override-Notification'] = $overrideNotificationUrl;
        }

        $endpoint = $this->apiBaseUrl() . '/charge';
        $response = null;
        $maxAttempts = 2;

        for ($attempt = 1; $attempt <= $maxAttempts; $attempt++) {
            try {
                $response = $this->midtransHttpClient($serverKey)
                    ->withHeaders($headers)
                    ->post($endpoint, $payload);
                break;
            } catch (ConnectionException $e) {
                $classified = MidtransGatewayException::fromConnectionException($e);

                Log::warning('Midtrans Core API connection error', [
                    'order_id' => $tx->order_id,
                    'channel' => $channel,
                    'attempt' => $attempt,
                    'error_type' => $classified->getErrorType(),
                ]);

                $existing = $this->tryCheckExistingTransaction($tx->order_id);
                if ($existing !== null) {
                    $existing['selected_channel'] = $channel;
                    $stateRes = $this->applyVerifiedTransactionState($existing);
                    return [
                        'reservation' => $stateRes['reservation'],
                        'transaction' => $stateRes['reservation']?->latestTransaction,
                        'instructions' => $stateRes['reservation']?->latestTransaction?->payment_instructions,
                    ];
                }

                if ($attempt >= $maxAttempts) {
                    throw $classified;
                }

                usleep(app()->runningUnitTests() ? 1000 : 400000);
            }
        }

        if (!$response || !$response->successful()) {
            $httpStatus = $response ? $response->status() : 502;
            $errBody = $response ? $response->json() : [];
            $msg = is_array($errBody['error_messages'] ?? null)
                ? implode(', ', $errBody['error_messages'])
                : ($errBody['status_message'] ?? $errBody['error'] ?? 'Gagal memproses metode pembayaran Midtrans.');
            throw MidtransGatewayException::fromHttpStatus($httpStatus, (string) $msg);
        }

        $data = $response->json();
        $gatewayStatusCode = (string) ($data['status_code'] ?? '');
        if (!in_array($gatewayStatusCode, ['200', '201', '202'], true)) {
            $msg = $data['status_message'] ?? 'Metode pembayaran belum dapat digunakan saat ini.';
            $httpMap = in_array($gatewayStatusCode, ['401', '403'], true) ? (int) $gatewayStatusCode : 422;
            throw MidtransGatewayException::fromHttpStatus($httpMap, (string) $msg);
        }

        $data['selected_channel'] = $channel;

        $tx->transaction_id = $data['transaction_id'] ?? $tx->transaction_id;
        $tx->payment_type = $data['payment_type'] ?? $tx->payment_type;
        $tx->transaction_status = strtolower((string) ($data['transaction_status'] ?? 'pending'));
        $tx->fraud_status = strtolower((string) ($data['fraud_status'] ?? 'accept'));
        $tx->raw_payload = $data;
        if (!empty($data['expiry_time'])) {
            try {
                $tx->expired_at = \Carbon\Carbon::parse($data['expiry_time']);
            } catch (Throwable $e) {
                // keep existing expired_at
            }
        }
        $tx->save();

        Payment::where('reservation_id', $lockedRes->id)->update([
            'payment_type' => $tx->payment_type,
            'transaction_id' => $tx->transaction_id,
            'payment_status' => 'PENDING',
        ]);

        if (($data['transaction_status'] ?? '') === 'settlement') {
            $settled = $this->applyVerifiedTransactionState($data);
            return [
                'reservation' => $settled['reservation'],
                'transaction' => $settled['reservation']?->latestTransaction,
                'instructions' => $settled['reservation']?->latestTransaction?->payment_instructions,
            ];
        }

        $this->realtime->emit('payment.updated', [
            'reservation_id' => $lockedRes->id,
            'reservation_code' => $lockedRes->reservation_code,
            'payment_status' => 'PENDING',
            'schedule_id' => $lockedRes->schedule_id,
        ], $lockedRes->schedule_id, $lockedRes->id);

        $freshReservation = $lockedRes->fresh(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']);

        return [
            'reservation' => $freshReservation,
            'transaction' => $tx->fresh(),
            'instructions' => $tx->payment_instructions,
        ];
    }

    /**
     * Validate Midtrans notification signature_key = SHA512(order_id + status_code + gross_amount + secret_key).
     * Supports both dedicated Signature Secret Key (new Midtrans multi-key accounts) and Server Key.
     */
    public function verifySignature(array $payload): bool
    {
        $orderId = (string) ($payload['order_id'] ?? '');
        $statusCode = (string) ($payload['status_code'] ?? '');
        $grossAmount = (string) ($payload['gross_amount'] ?? '');
        $signatureKey = (string) ($payload['signature_key'] ?? '');

        if ($orderId === '' || $statusCode === '' || $grossAmount === '' || $signatureKey === '') {
            return false;
        }

        $candidateSecrets = array_filter([
            $this->signatureKeySecret(),
            $this->serverKey(),
        ]);

        foreach ($candidateSecrets as $secret) {
            $expected = hash('sha512', $orderId . $statusCode . $grossAmount . $secret);
            if (hash_equals($expected, $signatureKey)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Authoritative transaction check against Midtrans Get Status API.
     */
    public function getTransactionStatus(string $orderId): array
    {
        $serverKey = $this->serverKey();
        if (empty($serverKey)) {
            throw new RuntimeException('MIDTRANS_SERVER_KEY belum dikonfigurasi.');
        }

        try {
            $response = $this->midtransHttpClient($serverKey, 12, 25)
                ->get($this->apiBaseUrl() . '/' . urlencode($orderId) . '/status');
        } catch (ConnectionException $e) {
            Log::warning('Midtrans Get Status connection error', [
                'order_id' => $orderId,
                'diagnostic' => $e->getMessage(),
            ]);
            throw MidtransGatewayException::fromConnectionException($e);
        }

        if (!$response->successful()) {
            $err = $response->json();
            $statusCode = (int) ($err['status_code'] ?? $response->status());
            throw new RuntimeException($err['status_message'] ?? 'Gagal memverifikasi status transaksi ke Midtrans.', $statusCode);
        }

        return $response->json();
    }

    /**
     * Process Midtrans webhook notification or active backend verification.
     */
    public function processWebhookNotification(array $payload, bool $verifyWithApi = true): array
    {
        $orderId = (string) ($payload['order_id'] ?? '');
        $incomingSignature = (string) ($payload['signature_key'] ?? '');
        $signatureValid = $this->verifySignature($payload);
        $authoritativePayload = $payload;

        if ($verifyWithApi && $this->isConfigured() && $orderId !== '') {
            try {
                $statusResponse = $this->getTransactionStatus($orderId);
                if (!empty($statusResponse['transaction_status'])) {
                    // For multi-key Midtrans accounts with a separate Signature Secret Key,
                    // confirm incoming webhook signature matches Midtrans's own Status API signature_key.
                    if (
                        !$signatureValid
                        && $incomingSignature !== ''
                        && !empty($statusResponse['signature_key'])
                        && hash_equals((string) $statusResponse['signature_key'], $incomingSignature)
                    ) {
                        $signatureValid = true;
                    }
                    $authoritativePayload = array_merge($payload, $statusResponse);
                }
            } catch (Throwable $e) {
                Log::warning('Midtrans Get Status fallback to signed webhook payload', [
                    'order_id' => $orderId,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        if (!$signatureValid) {
            throw new RuntimeException('Signature key Midtrans tidak valid.', 401);
        }

        return $this->applyVerifiedTransactionState($authoritativePayload);
    }

    /**
     * Actively verify a reservation's payment status via Midtrans API from backend.
     */
    public function verifyReservationPayment(Reservation $reservation): array
    {
        $tx = PaymentTransaction::where('reservation_id', $reservation->id)
            ->where('transaction_status', '!=', 'replaced')
            ->orderByDesc('created_at')
            ->first() ?: $reservation->latestTransaction;
        if (!$tx) {
            return [
                'reservation' => $reservation->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']),
                'changed' => false,
            ];
        }

        if ($tx->payment_method === 'ONSITE' || $tx->payment_method === 'COD') {
            return [
                'reservation' => $reservation->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']),
                'changed' => false,
            ];
        }

        if (!$this->isConfigured()) {
            return [
                'reservation' => $reservation->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']),
                'changed' => false,
            ];
        }

        try {
            $statusData = $this->getTransactionStatus($tx->order_id);
        } catch (RuntimeException $e) {
            // Midtrans returns 404 before a payer selects a payment method inside Snap
            if ((int) $e->getCode() === 404 && $tx->payment_status === 'PENDING') {
                return [
                    'reservation' => $reservation->load(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs']),
                    'changed' => false,
                ];
            }

            throw $e;
        }

        return $this->applyVerifiedTransactionState($statusData);
    }

    /**
     * Idempotently apply verified Midtrans transaction status with DB locking.
     */
    public function applyVerifiedTransactionState(array $data): array
    {
        $orderId = (string) ($data['order_id'] ?? '');
        if ($orderId === '') {
            throw new RuntimeException('Order ID tidak ditemukan pada payload Midtrans.', 422);
        }

        $result = DB::transaction(function () use ($orderId, $data) {
            $tx = PaymentTransaction::where('order_id', $orderId)->lockForUpdate()->first();
            if (!$tx) {
                throw new RuntimeException("Transaksi dengan Order ID {$orderId} tidak ditemukan.", 404);
            }

            $incomingGross = (int) round((float) ($data['gross_amount'] ?? $tx->gross_amount));
            if ($incomingGross !== (int) $tx->gross_amount) {
                throw new RuntimeException("Nominal transaksi tidak sesuai (Expected {$tx->gross_amount}, got {$incomingGross}).", 422);
            }

            $reservation = Reservation::where('id', $tx->reservation_id)->lockForUpdate()->firstOrFail();
            $payment = Payment::where('reservation_id', $reservation->id)->lockForUpdate()->first();
            $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
            $schedule = Schedule::where('id', $reservation->schedule_id)->lockForUpdate()->firstOrFail();

            $trxStatus = strtolower((string) ($data['transaction_status'] ?? 'pending'));
            $fraudStatus = strtolower((string) ($data['fraud_status'] ?? 'accept'));
            $paymentType = $data['payment_type'] ?? $tx->payment_type;
            $transactionId = $data['transaction_id'] ?? $tx->transaction_id;

            $previousPaymentStatus = $tx->payment_status;
            $mappedStatus = $this->mapMidtransStatus($trxStatus, $fraudStatus);

            $existingPayload = is_array($tx->raw_payload) ? $tx->raw_payload : [];
            $mergedPayload = array_merge(
                array_intersect_key($existingPayload, array_flip([
                    'selected_channel',
                    'actions',
                    'qr_string',
                    'va_numbers',
                    'permata_va_number',
                    'biller_code',
                    'bill_key',
                    'expiry_time',
                ])),
                $data
            );

            $tx->transaction_id = $transactionId;
            $tx->payment_type = $paymentType;
            $tx->transaction_status = $trxStatus;
            $tx->fraud_status = $fraudStatus;
            $tx->raw_payload = $mergedPayload;

            $shouldSendWhatsApp = false;
            $emittedEvents = [];

            if ($mappedStatus === 'PAID') {
                // Idempotent guard: already PAID -> skip duplicate state mutation / WhatsApp
                if ($previousPaymentStatus === 'PAID' && $reservation->reservation_status === 'TERKONFIRMASI') {
                    $tx->save();

                    return [
                        'changed' => false,
                        'idempotent' => true,
                        'should_send_whatsapp' => false,
                        'events' => [],
                        'reservation_id' => $reservation->id,
                        'schedule_id' => $schedule->id,
                    ];
                }

                // Verify slot hold / capacity to prevent overbooking on late payments after hold expiry
                $otherBooked = (int) Reservation::where('schedule_id', $schedule->id)
                    ->where('id', '!=', $reservation->id)
                    ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                    ->where('late_payment_conflict', false)
                    ->lockForUpdate()
                    ->sum('participant_count');

                $maxCapacity = min(7, max(1, (int) ($schedule->capacity ?: 7)));
                $hasCapacity = ($otherBooked + $reservation->participant_count) <= $maxCapacity;

                $tx->payment_status = 'PAID';
                $tx->paid_at = $tx->paid_at ?? now();

                if ($payment) {
                    $payment->payment_status = 'PAID';
                    $payment->payment_type = $paymentType;
                    $payment->fraud_status = $fraudStatus;
                    $payment->transaction_id = $transactionId;
                    $payment->amount_paid = $tx->gross_amount;
                    $payment->remaining_amount = 0;
                    $payment->paid_at = $tx->paid_at;
                    $payment->save();

                    if (!PaymentHistory::where('payment_id', $payment->id)->where('transaction_code', $orderId)->exists()) {
                        PaymentHistory::create([
                            'id' => (string) Str::uuid(),
                            'payment_id' => $payment->id,
                            'amount' => $tx->gross_amount,
                            'type' => 'FULL',
                            'transaction_code' => $orderId,
                            'note' => "Pembayaran Midtrans ({$paymentType}) terverifikasi.",
                        ]);
                    }
                }

                if ($hasCapacity) {
                    $reservation->reservation_status = 'TERKONFIRMASI';
                    $reservation->confirmed_at = $reservation->confirmed_at ?? now();
                    $reservation->late_payment_conflict = false;
                    if ($hold) {
                        $hold->status = 'CONFIRMED';
                        $hold->save();
                    }
                    $shouldSendWhatsApp = true;
                    $emittedEvents[] = 'reservation.confirmed';
                } else {
                    // Late payment arrived after hold expired & someone else booked the remaining slot
                    $reservation->reservation_status = 'PERLU_PENYELESAIAN_ADMIN';
                    $reservation->late_payment_conflict = true;
                    if ($hold) {
                        $hold->status = 'CONFLICT';
                        $hold->save();
                    }
                }

                $reservation->save();
                $emittedEvents[] = 'payment.updated';
            } elseif ($mappedStatus === 'PENDING') {
                $tx->payment_status = 'PENDING';
                if ($payment && $payment->payment_status !== 'PAID') {
                    $payment->payment_status = 'PENDING';
                    $payment->payment_type = $paymentType;
                    $payment->transaction_id = $transactionId;
                    $payment->save();
                }
                if ($previousPaymentStatus !== 'PENDING') {
                    $emittedEvents[] = 'payment.updated';
                }
            } elseif (in_array($mappedStatus, ['FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'], true)) {
                $tx->payment_status = $mappedStatus;

                $targetResStatus = match ($mappedStatus) {
                    'EXPIRED' => 'KADALUARSA',
                    'FAILED' => 'GAGAL',
                    default => 'BATAL',
                };

                if ($payment) {
                    $payment->payment_status = $mappedStatus;
                    $payment->payment_type = $paymentType;
                    $payment->transaction_id = $transactionId;
                    if ($mappedStatus === 'EXPIRED') {
                        $payment->expired_at = $payment->expired_at ?? now();
                    }
                    if ($mappedStatus === 'REFUNDED') {
                        $payment->amount_paid = 0;
                        $payment->remaining_amount = $payment->total_amount;
                    }
                    $payment->save();
                }

                if ($reservation->reservation_status !== $targetResStatus) {
                    $reservation->reservation_status = $targetResStatus;
                    $reservation->save();
                }

                if ($hold && in_array($hold->status, ['HELD', 'CONFIRMED'], true)) {
                    $hold->status = $mappedStatus === 'EXPIRED' ? 'EXPIRED' : 'RELEASED';
                    $hold->released_at = now();
                    $hold->save();
                }

                $emittedEvents[] = 'payment.updated';
                if ($mappedStatus === 'EXPIRED') {
                    $emittedEvents[] = 'reservation.expired';
                }
            } elseif ($mappedStatus === 'PARTIAL_REFUND') {
                $tx->payment_status = 'PARTIAL_REFUND';
                $refundAmount = (int) round((float) ($data['refund_amount'] ?? 0));
                if ($payment) {
                    $payment->payment_status = 'PARTIAL_REFUND';
                    if ($refundAmount > 0) {
                        $payment->amount_paid = max(0, $payment->total_amount - $refundAmount);
                    }
                    $payment->save();
                }
                $emittedEvents[] = 'payment.updated';
            }

            $tx->save();
            $this->slotCapacity->syncScheduleStatus($schedule);

            return [
                'changed' => $previousPaymentStatus !== $tx->payment_status || !empty($emittedEvents),
                'idempotent' => false,
                'should_send_whatsapp' => $shouldSendWhatsApp,
                'events' => $emittedEvents,
                'reservation_id' => $reservation->id,
                'schedule_id' => $schedule->id,
                'payment_status' => $tx->payment_status,
                'reservation_status' => $reservation->reservation_status,
            ];
        });

        $reservation = Reservation::with(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs'])
            ->find($result['reservation_id']);
        $schedule = Schedule::find($result['schedule_id']);

        if ($result['should_send_whatsapp'] && $reservation) {
            $this->whatsApp->sendPaidConfirmation($reservation);
            $reservation->load('notificationLogs');
        }

        if (!empty($result['events']) && $reservation) {
            foreach (array_unique($result['events']) as $evName) {
                $this->realtime->emit($evName, [
                    'reservation_id' => $reservation->id,
                    'reservation_code' => $reservation->reservation_code,
                    'reservation_status' => $reservation->reservation_status,
                    'payment_status' => $result['payment_status'] ?? $reservation->payment?->payment_status,
                    'schedule_id' => $reservation->schedule_id,
                ], $reservation->schedule_id, $reservation->id);
            }

            if ($schedule) {
                $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));
            }
        }

        return [
            'reservation' => $reservation,
            'changed' => $result['changed'],
            'idempotent' => $result['idempotent'] ?? false,
        ];
    }

    public function mapMidtransStatus(string $transactionStatus, ?string $fraudStatus = 'accept'): string
    {
        return match ($transactionStatus) {
            'settlement' => 'PAID',
            'capture' => ($fraudStatus === 'challenge') ? 'PENDING' : 'PAID',
            'pending' => 'PENDING',
            'deny', 'failure' => 'FAILED',
            'cancel' => 'CANCELLED',
            'expire' => 'EXPIRED',
            'refund' => 'REFUNDED',
            'partial_refund' => 'PARTIAL_REFUND',
            default => 'PENDING',
        };
    }
}
