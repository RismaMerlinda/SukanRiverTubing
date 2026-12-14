<?php

namespace App\Http\Controllers;

use App\Models\NotificationLog;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Services\PaymentService;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class PaymentController extends Controller
{
    public function __construct(
        protected PaymentService $paymentService,
        protected WhatsAppService $whatsApp
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['status', 'method', 'per_page']);
        $result = $this->paymentService->listPayments($filters);

        return response()->json([
            'success' => true,
            'data' => $result['data'],
            'meta' => [
                'current_page' => $result['current_page'],
                'last_page' => $result['last_page'],
                'total' => $result['total'],
            ],
        ]);
    }

    public function transactions(Request $request): JsonResponse
    {
        $query = PaymentTransaction::with(['reservation.schedule', 'reservation.notificationLogs'])
            ->orderBy('created_at', 'desc');

        if ($request->filled('status')) {
            $query->where('payment_status', $request->query('status'));
        }
        if ($request->filled('method')) {
            $query->where('payment_method', $request->query('method'));
        }

        $perPage = (int) $request->query('per_page', 15);
        $paginated = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'total' => $paginated->total(),
            ],
        ]);
    }

    public function record(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => 'required|integer|min:1',
            'type' => 'nullable|string|in:PELUNASAN,FULL,REFUND',
            'transaction_code' => 'nullable|string|max:40',
            'note' => 'nullable|string',
        ]);

        try {
            $payment = $this->paymentService->recordPayment($id, $validated);

            return response()->json([
                'success' => true,
                'message' => 'Pembayaran berhasil diverifikasi & dicatat.',
                'data' => $payment,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function verifyCod(Request $request, string $id): JsonResponse
    {
        $payment = Payment::findOrFail($id);
        if (!in_array($payment->payment_method, ['ONSITE', 'COD'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Verifikasi COD hanya berlaku untuk transaksi Bayar di Lokasi.',
            ], 422);
        }

        try {
            $updated = $this->paymentService->recordPayment($id, [
                'amount' => max(1, (int) $payment->remaining_amount),
                'type' => 'PELUNASAN',
                'note' => $request->input('note', 'Pembayaran COD diverifikasi tunai di loket Panembangan oleh admin.'),
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Pembayaran COD berhasil diverifikasi LUNAS.',
                'data' => $updated,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function retryNotification(string $id): JsonResponse
    {
        $log = NotificationLog::findOrFail($id);
        $updated = $this->whatsApp->retryLog($log);

        return response()->json([
            'success' => true,
            'message' => $updated->delivery_status === 'FAILED'
                ? 'Pengiriman ulang WhatsApp gagal: ' . $updated->error_message
                : 'Notifikasi WhatsApp berhasil diproses ulang.',
            'data' => $updated,
        ]);
    }
}
