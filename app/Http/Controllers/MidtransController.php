<?php

namespace App\Http\Controllers;

use App\Exceptions\MidtransGatewayException;
use App\Models\Reservation;
use App\Services\MidtransService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use Throwable;

class MidtransController extends Controller
{
    public function __construct(
        protected MidtransService $midtrans
    ) {}

    /**
     * Expose ONLY safe public client config (Client Key, Snap JS URL, environment flag).
     * Server Key is NEVER returned here.
     */
    public function config(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->midtrans->getClientConfig(),
        ]);
    }

    /**
     * Charge an online reservation via Midtrans Core API (/v2/charge).
     * POST /api/payments/midtrans/charge
     */
    public function charge(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reservation_code' => 'required|string|max:40',
            'channel' => 'required|string|in:' . implode(',', array_keys(MidtransService::CORE_API_CHANNELS)),
        ]);

        $reservation = Reservation::with(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs'])
            ->where('reservation_code', trim($validated['reservation_code']))
            ->first();

        if (!$reservation) {
            return response()->json([
                'success' => false,
                'message' => 'Reservasi tidak ditemukan.',
            ], 404);
        }

        try {
            $result = $this->midtrans->chargeCoreApi($reservation, $validated['channel']);

            return response()->json([
                'success' => true,
                'message' => 'Instruksi pembayaran berhasil dibuat.',
                'data' => $result,
            ]);
        } catch (MidtransGatewayException $e) {
            return response()->json([
                'success' => false,
                'error_code' => $e->getErrorType(),
                'retryable' => $e->isRetryable(),
                'message' => $e->getMessage(),
            ], $e->getHttpStatus());
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage() ?: 'Gagal memproses metode pembayaran.',
            ], 500);
        }
    }

    /**
     * Midtrans Webhook Notification endpoint:
     * POST /api/payments/midtrans/notification
     */
    public function notification(Request $request): JsonResponse
    {
        $payload = $request->all();

        try {
            $result = $this->midtrans->processWebhookNotification($payload, true);

            return response()->json([
                'success' => true,
                'message' => ($result['idempotent'] ?? false)
                    ? 'Notifikasi sudah diproses sebelumnya (idempotent).'
                    : 'Notifikasi pembayaran berhasil diproses.',
                'data' => [
                    'reservation_code' => $result['reservation']?->reservation_code,
                    'reservation_status' => $result['reservation']?->reservation_status,
                    'payment_status' => $result['reservation']?->payment?->payment_status,
                ],
            ]);
        } catch (Throwable $e) {
            $code = (int) $e->getCode();
            $status = in_array($code, [401, 404, 422], true) ? $code : 400;

            Log::warning('Midtrans notification rejected', [
                'order_id' => $payload['order_id'] ?? null,
                'status' => $status,
                'reason' => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], $status);
        }
    }

    /**
     * Trigger active backend verification via Midtrans Get Status API.
     * POST /api/reservations/{code}/verify-payment
     */
    public function verifyByReservationCode(string $code): JsonResponse
    {
        $reservation = Reservation::with(['schedule', 'payment', 'latestTransaction', 'slotHold', 'notificationLogs'])
            ->where('reservation_code', $code)
            ->first();

        if (!$reservation) {
            return response()->json([
                'success' => false,
                'message' => 'Reservasi tidak ditemukan.',
            ], 404);
        }

        try {
            $result = $this->midtrans->verifyReservationPayment($reservation);

            return response()->json([
                'success' => true,
                'message' => 'Status pembayaran berhasil diverifikasi.',
                'data' => $result['reservation'],
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
                'data' => $reservation,
            ], 422);
        }
    }
}
