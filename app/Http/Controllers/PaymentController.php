<?php

namespace App\Http\Controllers;

use App\Models\NotificationLog;
use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Services\PaymentService;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class PaymentController extends Controller
{
    public function __construct(
        protected PaymentService $paymentService,
        protected WhatsAppService $whatsApp
    ) {}

    public function config(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->paymentService->getPaymentConfig(),
        ]);
    }

    public function selectMethod(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reservation_code' => 'required|string|max:40',
            'payment_method' => 'required|string|in:QRIS,BCA_TRANSFER',
        ]);

        try {
            $reservation = $this->paymentService->selectManualMethod(
                $validated['reservation_code'],
                $validated['payment_method']
            );

            return response()->json([
                'success' => true,
                'message' => 'Metode pembayaran berhasil dipilih.',
                'data' => $reservation,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function uploadProof(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reservation_code' => 'required|string|max:40',
            'payment_method' => 'required|string|in:QRIS,BCA_TRANSFER',
            'proof_image' => 'required|file|mimes:jpg,jpeg,png,webp|max:5120',
        ], [
            'proof_image.required' => 'Silakan pilih gambar bukti pembayaran.',
            'proof_image.mimes' => 'Format file harus JPG, JPEG, PNG, atau WEBP.',
            'proof_image.max' => 'Ukuran file bukti pembayaran maksimal 5 MB.',
        ]);

        try {
            $reservation = $this->paymentService->uploadProof(
                $validated['reservation_code'],
                $validated['payment_method'],
                $request->file('proof_image')
            );

            return response()->json([
                'success' => true,
                'message' => 'Bukti pembayaran berhasil dikirim dan sedang diperiksa oleh admin.',
                'data' => $reservation,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function viewCustomerProof(Request $request, string $code): BinaryFileResponse|JsonResponse
    {
        $signature = (string) $request->query('signature', '');
        if ($signature === '') {
            return response()->json(['success' => false, 'message' => 'Akses bukti pembayaran tidak sah.'], 403);
        }

        $reservation = Reservation::with('payment')->where('reservation_code', $code)->first();
        if (!$reservation || !$reservation->payment) {
            return response()->json(['success' => false, 'message' => 'Bukti pembayaran tidak ditemukan.'], 404);
        }

        $payment = $reservation->payment;
        $targetPath = $payment->proof_path;
        $targetTs = $payment->uploaded_at?->timestamp ?? 0;

        if (!$targetPath) {
            return response()->json(['success' => false, 'message' => 'Bukti pembayaran belum tersedia.'], 404);
        }

        $expected = Payment::signProofToken(
            (string) $reservation->id,
            (string) $reservation->reservation_code,
            (string) $targetPath,
            $targetTs
        );

        if (!hash_equals($expected, $signature)) {
            return response()->json(['success' => false, 'message' => 'Token akses bukti pembayaran tidak valid.'], 403);
        }

        if (!Storage::disk('local')->exists($targetPath)) {
            return response()->json(['success' => false, 'message' => 'File bukti pembayaran tidak ditemukan di storage.'], 404);
        }

        return response()->file(Storage::disk('local')->path($targetPath));
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['search', 'status', 'method', 'date', 'per_page']);
        $result = $this->paymentService->listPayments($filters);

        return response()->json([
            'success' => true,
            'data' => $result['data'],
            'summary' => $result['summary'],
            'meta' => [
                'current_page' => $result['current_page'],
                'last_page' => $result['last_page'],
                'total' => $result['total'],
            ],
        ]);
    }

    public function show(string $id): JsonResponse
    {
        $payment = $this->paymentService->getPaymentDetail($id);

        return response()->json([
            'success' => true,
            'data' => $payment,
        ]);
    }

    public function viewAdminProof(Request $request, string $id): BinaryFileResponse|JsonResponse
    {
        $payment = Payment::findOrFail($id);
        $historyId = $request->query('history_id');

        $targetPath = $payment->proof_path;
        if ($historyId) {
            $history = PaymentHistory::where('payment_id', $payment->id)
                ->where('id', $historyId)
                ->firstOrFail();
            $targetPath = $history->proof_path;
        }

        if (!$targetPath || !Storage::disk('local')->exists($targetPath)) {
            return response()->json([
                'success' => false,
                'message' => 'File bukti pembayaran tidak ditemukan.',
            ], 404);
        }

        return response()->file(Storage::disk('local')->path($targetPath));
    }

    public function approve(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'note' => 'nullable|string|max:500',
        ]);

        $admin = $request->attributes->get('admin');

        try {
            $payment = $this->paymentService->approvePayment($id, $admin?->id, $validated['note'] ?? null);

            return response()->json([
                'success' => true,
                'message' => 'Pembayaran berhasil diverifikasi dan disetujui (LUNAS).',
                'data' => $payment,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function reject(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'rejection_reason' => 'required|string|min:3|max:500',
        ], [
            'rejection_reason.required' => 'Alasan penolakan pembayaran wajib diisi.',
            'rejection_reason.min' => 'Alasan penolakan minimal 3 karakter.',
        ]);

        $admin = $request->attributes->get('admin');

        try {
            $payment = $this->paymentService->rejectPayment($id, $validated['rejection_reason'], $admin?->id);

            return response()->json([
                'success' => true,
                'message' => 'Pembayaran ditolak. Pelanggan dapat mengunggah ulang bukti pembayaran.',
                'data' => $payment,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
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

        $admin = $request->attributes->get('admin');

        try {
            $payment = $this->paymentService->recordPayment($id, $validated, $admin?->id);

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

        $admin = $request->attributes->get('admin');

        try {
            $updated = $this->paymentService->recordPayment($id, [
                'amount' => max(1, (int) $payment->remaining_amount),
                'type' => 'PELUNASAN',
                'note' => $request->input('note', 'Pembayaran COD diverifikasi tunai di loket Panembangan oleh admin.'),
            ], $admin?->id);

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
