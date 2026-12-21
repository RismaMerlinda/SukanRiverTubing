<?php

namespace App\Http\Controllers;

use App\Services\GuideService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GuideController extends Controller
{
    public function __construct(
        protected GuideService $guideService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $scheduleId = $request->query('schedule_id') ?: $request->query('scheduleId');
        $guides = $this->guideService->listGuides($scheduleId);

        return response()->json([
            'success' => true,
            'data' => $guides,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'guide_code' => 'nullable|string|unique:guides,guide_code',
            'name' => 'required|string|max:100',
            'phone' => 'required|string|max:25',
            'rate' => 'nullable|integer|min:0',
            'status' => 'nullable|string|in:TERSEDIA,DITUGASKAN,TIDAK_AKTIF',
            'notes' => 'nullable|string',
        ]);

        $guide = $this->guideService->createGuide($validated);

        return response()->json([
            'success' => true,
            'message' => 'Data pemandu berhasil ditambahkan.',
            'data' => $guide,
        ], 201);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:100',
            'phone' => 'sometimes|required|string|max:25',
            'rate' => 'sometimes|required|integer|min:0',
            'status' => 'sometimes|required|string|in:TERSEDIA,DITUGASKAN,TIDAK_AKTIF',
            'notes' => 'nullable|string',
        ]);

        $guide = $this->guideService->updateGuide($id, $validated);

        return response()->json([
            'success' => true,
            'message' => 'Data pemandu berhasil diperbarui.',
            'data' => $guide,
        ]);
    }

    public function destroy(string $id): JsonResponse
    {
        try {
            $this->guideService->deleteGuide($id);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Data pemandu berhasil dihapus.',
        ]);
    }

    public function assign(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        $validated = $request->validate([
            'guide_id' => 'required|uuid|exists:guides,id',
            'group_id' => 'required|uuid|exists:groups,id',
            'schedule_id' => 'required|uuid|exists:schedules,id',
            'assignment_date' => 'required|string|max:10',
            'start_time' => 'required|string|max:5',
            'participant_count' => 'nullable|integer|min:1',
            'replace' => 'nullable|boolean',
        ]);

        try {
            $assignment = $this->guideService->assignGuide($validated, $changedBy);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Pemandu berhasil ditugaskan ke grup.',
            'data' => $assignment,
        ], 201);
    }

    public function honorList(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->guideService->getHonorList(),
            'summary' => $this->guideService->getHonorSummary(),
            'rate_config' => $this->guideService->getHonorRateConfig(),
        ]);
    }

    public function updateHonorPayment(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('admin');

        $validated = $request->validate([
            'payment_status' => 'required|string|in:BELUM_DIBAYAR,SUDAH_DIBAYAR,BELUM_DIPROSES,DIBAYAR,DIBATALKAN',
            'payment_date' => 'required_if:payment_status,SUDAH_DIBAYAR,DIBAYAR|nullable|date',
            'payment_method' => 'required_if:payment_status,SUDAH_DIBAYAR,DIBAYAR|nullable|string|in:TUNAI,TRANSFER_BCA,TRANSFER_BANK,QRIS,E_WALLET',
            'payment_note' => 'nullable|string|max:500',
        ]);

        try {
            $assignment = $this->guideService->updateHonorPayment($id, $validated, $admin);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Pembayaran honor pemandu berhasil dicatat.',
            'data' => $assignment,
        ]);
    }
}
