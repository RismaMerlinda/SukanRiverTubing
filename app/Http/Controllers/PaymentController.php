<?php

namespace App\Http\Controllers;

use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    public function __construct(
        protected PaymentService $paymentService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['status', 'per_page']);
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

    public function record(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'amount' => 'required|integer|min:1',
            'type' => 'nullable|string|in:PELUNASAN,FULL,REFUND',
            'transaction_code' => 'nullable|string|max:40',
            'note' => 'nullable|string',
        ]);

        $payment = $this->paymentService->recordPayment($id, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Pembayaran berhasil diverifikasi & dicatat.',
            'data' => $payment,
        ]);
    }
}
