<?php

namespace App\Http\Controllers;

use App\Services\GuidePayrollService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class GuidePayrollController extends Controller
{
    public function __construct(
        protected GuidePayrollService $payrollService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $periodId = $request->query('period_id');
        $year = $request->query('year') ? (int) $request->query('year') : null;
        $week = $request->query('week_number') ? (int) $request->query('week_number') : null;

        $payload = $this->payrollService->getDashboardData($periodId, $year, $week, $admin);

        return response()->json([
            'success' => true,
            ...$payload,
        ]);
    }

    public function createPeriod(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');

        $validated = $request->validate([
            'year' => 'required_without:start_date|integer|min:2020|max:2100',
            'week_number' => 'required_without:start_date|integer|min:1|max:53',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'label' => 'nullable|string|max:60',
            'notes' => 'nullable|string|max:500',
        ]);

        try {
            $period = $this->payrollService->createPeriod($validated, $admin);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => "Periode penggajian {$period->label} berhasil dibuat.",
            'data' => $period,
        ], 201);
    }

    public function updatePeriod(Request $request, string $periodId): JsonResponse
    {
        $validated = $request->validate([
            'start_date' => 'required|date',
            'end_date' => 'required|date|after_or_equal:start_date',
            'label' => 'nullable|string|max:60',
        ]);

        try {
            $period = $this->payrollService->updatePeriodDates($periodId, $validated);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Tanggal periode penggajian berhasil diperbarui.',
            'data' => $period,
        ]);
    }

    public function syncGuides(Request $request, string $periodId): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $added = $this->payrollService->syncGuidesForPeriod($periodId, $admin);

        return response()->json([
            'success' => true,
            'message' => $added > 0
                ? "{$added} pemandu baru ditambahkan ke periode penggajian."
                : 'Daftar pemandu pada periode ini sudah sinkron.',
            'added_count' => $added,
        ]);
    }

    public function updateAmount(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('admin');

        $validated = $request->validate([
            'honor_amount' => 'required|integer|min:0',
            'notes' => 'nullable|string|max:500',
            'is_correction' => 'nullable|boolean',
            'correction_reason' => 'nullable|string|max:500',
        ]);

        try {
            $payroll = $this->payrollService->updateAmount($id, $validated, $admin);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => !empty($validated['is_correction'])
                ? 'Koreksi honor pemandu berhasil dicatat.'
                : 'Nominal honor mingguan berhasil diperbarui.',
            'data' => $payroll,
        ]);
    }

    public function confirmPayment(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('admin');

        $validated = $request->validate([
            'payment_date' => 'required|date',
            'payment_method' => 'required|string|in:TUNAI,TRANSFER_BCA,TRANSFER_BANK,QRIS,E_WALLET',
            'honor_amount' => 'nullable|integer|min:0',
            'notes' => 'nullable|string|max:500',
        ]);

        try {
            $payroll = $this->payrollService->confirmPayment($id, $validated, $admin);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Pembayaran honor mingguan berhasil dikonfirmasi.',
            'data' => $payroll,
        ]);
    }

    public function guideHistory(string $guideId): JsonResponse
    {
        $history = $this->payrollService->getGuideHistory($guideId);

        return response()->json([
            'success' => true,
            'data' => $history,
        ]);
    }
}
