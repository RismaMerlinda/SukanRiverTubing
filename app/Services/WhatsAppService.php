<?php

namespace App\Services;

use App\Models\NotificationLog;
use App\Models\Reservation;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Throwable;

class WhatsAppService
{
    /**
     * Normalize Indonesian WhatsApp phone numbers into 628xxxxxxxxx format.
     */
    public function normalizePhone(string $phone): string
    {
        $cleaned = preg_replace('/[^\d+]/', '', trim($phone));
        $cleaned = ltrim($cleaned, '+');

        if (str_starts_with($cleaned, '0')) {
            return '62' . substr($cleaned, 1);
        }

        if (str_starts_with($cleaned, '8')) {
            return '62' . $cleaned;
        }

        return $cleaned;
    }

    public function isCloudConfigured(): bool
    {
        $cfg = config('services.whatsapp');

        return ($cfg['mode'] ?? 'mock') === 'cloud'
            && !empty($cfg['access_token'])
            && !empty($cfg['phone_number_id']);
    }

    public function sendPaidConfirmation(Reservation $reservation): ?NotificationLog
    {
        return $this->sendForReservation($reservation, 'WHATSAPP_PAID');
    }

    public function sendCodConfirmation(Reservation $reservation): ?NotificationLog
    {
        return $this->sendForReservation($reservation, 'WHATSAPP_COD');
    }

    public function sendForReservation(Reservation $reservation, string $notificationType, bool $forceRetry = false): ?NotificationLog
    {
        $reservation->loadMissing(['schedule', 'payment', 'latestTransaction']);

        if (!$reservation->whatsapp_opt_in && !$forceRetry) {
            return null;
        }

        // Prevent duplicate sending for the same reservation & event type
        if (!$forceRetry) {
            $alreadySent = NotificationLog::where('reservation_id', $reservation->id)
                ->where('notification_type', $notificationType)
                ->whereIn('delivery_status', ['SENT', 'MOCK_SENT'])
                ->first();

            if ($alreadySent) {
                return $alreadySent;
            }
        }

        $recipient = $this->normalizePhone($reservation->phone);
        $messageBody = $notificationType === 'WHATSAPP_COD'
            ? $this->buildCodMessage($reservation)
            : $this->buildPaidMessage($reservation);

        $log = NotificationLog::firstOrNew([
            'reservation_id' => $reservation->id,
            'notification_type' => $notificationType,
        ]);

        if (!$log->exists) {
            $log->id = (string) Str::uuid();
        } else {
            $log->retry_count = (int) $log->retry_count + 1;
        }

        $log->recipient = $recipient;
        $log->payload = [
            'mode' => $this->isCloudConfigured() ? 'cloud' : 'mock',
            'message_preview' => $messageBody,
        ];

        if (!$this->isCloudConfigured()) {
            // Explicit simulation mode when Meta WhatsApp Cloud credentials are not configured
            $log->delivery_status = 'MOCK_SENT';
            $log->provider_message_id = 'MOCK-WA-' . strtoupper(Str::random(10));
            $log->error_message = 'Mode simulasi aktif (WhatsApp Cloud API belum dikonfigurasi pada .env).';
            $log->sent_at = now();
            $log->save();

            return $log;
        }

        return $this->dispatchViaCloudApi($log, $reservation, $messageBody, $notificationType);
    }

    public function retryLog(NotificationLog $log): NotificationLog
    {
        $reservation = $log->reservation()->with(['schedule', 'payment', 'latestTransaction'])->firstOrFail();

        return $this->sendForReservation($reservation, $log->notification_type, true);
    }

    protected function dispatchViaCloudApi(NotificationLog $log, Reservation $reservation, string $messageBody, string $notificationType): NotificationLog
    {
        $cfg = config('services.whatsapp');
        $version = $cfg['api_version'] ?? 'v21.0';
        $phoneNumberId = $cfg['phone_number_id'];
        $accessToken = $cfg['access_token'];
        $endpoint = "https://graph.facebook.com/{$version}/{$phoneNumberId}/messages";

        try {
            $response = Http::withToken($accessToken)
                ->timeout(12)
                ->post($endpoint, [
                    'messaging_product' => 'whatsapp',
                    'recipient_type' => 'individual',
                    'to' => $log->recipient,
                    'type' => 'text',
                    'text' => [
                        'preview_url' => true,
                        'body' => $messageBody,
                    ],
                ]);

            if ($response->successful()) {
                $data = $response->json();
                $log->delivery_status = 'SENT';
                $log->provider_message_id = $data['messages'][0]['id'] ?? null;
                $log->error_message = null;
                $log->sent_at = now();
                $log->payload = array_merge($log->payload ?? [], [
                    'api_status' => $response->status(),
                    'wa_id' => $data['contacts'][0]['wa_id'] ?? $log->recipient,
                ]);
            } else {
                $errJson = $response->json();
                $log->delivery_status = 'FAILED';
                $log->error_message = $errJson['error']['message'] ?? ('HTTP ' . $response->status());
                Log::warning('WhatsApp Cloud API delivery failed', [
                    'reservation_id' => $reservation->id,
                    'status' => $response->status(),
                    'error' => $log->error_message,
                ]);
            }
        } catch (Throwable $e) {
            $log->delivery_status = 'FAILED';
            $log->error_message = $e->getMessage();
            Log::warning('WhatsApp Cloud API exception', [
                'reservation_id' => $reservation->id,
                'error' => $e->getMessage(),
            ]);
        }

        $log->save();

        return $log;
    }

    public function buildPaidMessage(Reservation $reservation): string
    {
        $appUrl = rtrim(config('app.url', 'http://localhost:8088'), '/');
        $detailUrl = "{$appUrl}/#/cek-reservasi?code={$reservation->reservation_code}";
        $ticketUrl = "{$appUrl}/api/reservations/{$reservation->reservation_code}/ticket";

        $tx = $reservation->latestTransaction;
        $payment = $reservation->payment;
        $methodLabel = $this->formatMethodLabel(
            $tx?->payment_type ?? $payment?->payment_type,
            $tx?->payment_method ?? $payment?->payment_method ?? 'FULL_PAYMENT'
        );

        $date = $reservation->schedule?->date ?? '-';
        $time = substr($reservation->schedule?->time ?? '00:00', 0, 5);
        $amount = number_format((int) $reservation->total_price, 0, ',', '.');

        return implode("\n", [
            'SUKAN RIVER TUBING',
            '',
            "Halo, {$reservation->name}!",
            'Terima kasih telah melakukan reservasi di Sukan River Tubing.',
            'Pembayaran Anda telah berhasil diterima dan reservasi telah terkonfirmasi.',
            '',
            'DETAIL RESERVASI:',
            "Kode Reservasi: {$reservation->reservation_code}",
            "Nama Pemesan: {$reservation->name}",
            "Tanggal: {$date}",
            "Jam Keberangkatan: {$time} WIB",
            "Jumlah Peserta: {$reservation->participant_count} orang",
            "Total Pembayaran: Rp {$amount}",
            "Metode Pembayaran: {$methodLabel}",
            'Status Pembayaran: LUNAS',
            'Status Reservasi: TERKONFIRMASI',
            '',
            "Detail Reservasi: {$detailUrl}",
            "Unduh E-Tiket PDF: {$ticketUrl}",
            '',
            'Mohon simpan kode reservasi ini dan tunjukkan kepada petugas saat tiba di lokasi.',
            'Disarankan hadir 30 menit sebelum jadwal keberangkatan.',
            '',
            'Sampai jumpa di Sukan River Tubing!',
            'Panembangan, Banyumas.',
        ]);
    }

    public function buildCodMessage(Reservation $reservation): string
    {
        $appUrl = rtrim(config('app.url', 'http://localhost:8088'), '/');
        $detailUrl = "{$appUrl}/#/cek-reservasi?code={$reservation->reservation_code}";
        $date = $reservation->schedule?->date ?? '-';
        $time = substr($reservation->schedule?->time ?? '00:00', 0, 5);
        $amount = number_format((int) $reservation->total_price, 0, ',', '.');

        return implode("\n", [
            'SUKAN RIVER TUBING',
            '',
            "Halo, {$reservation->name}!",
            'Reservasi Anda dengan metode Bayar di Lokasi (COD) berhasil dicatat.',
            '',
            'DETAIL RESERVASI:',
            "Kode Reservasi: {$reservation->reservation_code}",
            "Nama Pemesan: {$reservation->name}",
            "Tanggal: {$date}",
            "Jam Keberangkatan: {$time} WIB",
            "Jumlah Peserta: {$reservation->participant_count} orang",
            "Total Dibayar di Lokasi: Rp {$amount}",
            'Metode Pembayaran: Bayar di Lokasi (Cash / COD)',
            'Status Pembayaran: BELUM LUNAS',
            'Status Reservasi: MENUNGGU PEMBAYARAN DI LOKASI',
            '',
            "Cek Detail Reservasi: {$detailUrl}",
            '',
            'Mohon hadir 30 menit sebelum jadwal keberangkatan dan lakukan pelunasan di loket registrasi Balai Desa Panembangan.',
            'Sampai jumpa di Sukan River Tubing!',
        ]);
    }

    protected function formatMethodLabel(?string $paymentType, ?string $paymentMethod): string
    {
        if ($paymentMethod === 'ONSITE' || $paymentMethod === 'COD') {
            return 'Bayar di Lokasi';
        }
        if ($paymentMethod === 'QRIS' || strtolower((string) $paymentType) === 'qris_manual') {
            return 'QRIS';
        }
        if ($paymentMethod === 'BCA_TRANSFER' || strtolower((string) $paymentType) === 'bca_transfer') {
            return 'Transfer Bank BCA';
        }

        return match (strtolower((string) $paymentType)) {
            'qris' => 'QRIS',
            'manual_transfer', 'manual_selection' => 'Transfer / Pembayaran Lunas',
            default => 'Pembayaran Lunas (QRIS / BCA)',
        };
    }
}
