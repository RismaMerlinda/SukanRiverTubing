<?php

namespace App\Http\Controllers;

use App\Services\GroupingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GroupingController extends Controller
{
    public function __construct(
        protected GroupingService $groupingService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $scheduleId = $request->query('schedule_id');
        $groups = $this->groupingService->getGroups($scheduleId);

        return response()->json([
            'success' => true,
            'data' => $groups,
        ]);
    }

    public function recommendations(): JsonResponse
    {
        $recommendations = $this->groupingService->getRecommendations();

        return response()->json([
            'success' => true,
            'data' => $recommendations,
        ]);
    }

    public function applyRecommendation(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        $validated = $request->validate([
            'schedule_id' => 'required|uuid|exists:schedules,id',
            'target_group_id' => 'nullable|uuid|exists:groups,id',
            'reservation_ids' => 'required|array|min:1',
            'reservation_ids.*' => 'required|uuid|exists:reservations,id',
        ]);

        try {
            $group = $this->groupingService->applyRecommendation($validated, $changedBy);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Rekomendasi pengelompokan berhasil diterapkan.',
            'data' => $this->groupingService->formatGroup($group),
        ], 201);
    }

    public function store(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        $validated = $request->validate([
            'schedule_id' => 'required|uuid|exists:schedules,id',
            'reservation_ids' => 'nullable|array',
            'reservation_ids.*' => 'uuid|exists:reservations,id',
        ]);

        try {
            $group = $this->groupingService->createGroup(
                $validated['schedule_id'],
                $validated['reservation_ids'] ?? [],
                $changedBy
            );
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Kelompok berhasil dibuat.',
            'data' => $this->groupingService->formatGroup($group),
        ], 201);
    }

    public function addMember(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        $validated = $request->validate([
            'group_id' => 'required|uuid|exists:groups,id',
            'reservation_id' => 'required|uuid|exists:reservations,id',
        ]);

        try {
            $member = $this->groupingService->addMember(
                $validated['group_id'],
                $validated['reservation_id'],
                $changedBy
            );
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Peserta berhasil dimasukkan ke kelompok.',
            'data' => $member,
        ], 201);
    }

    public function removeMember(Request $request, string $id, string $reservationId): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        try {
            $this->groupingService->removeMember($id, $reservationId, $changedBy);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Peserta berhasil dikeluarkan dari kelompok.',
        ]);
    }

    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        $validated = $request->validate([
            'status' => 'nullable|string',
            'progress_status' => 'nullable|string|in:NEW,IN_PROGRESS,DONE',
            'condition_status' => 'nullable|string|in:NORMAL,PENDING,OVERDUE',
            'note' => 'nullable|string|max:500',
            'strict_flow' => 'nullable|boolean',
        ]);

        try {
            $group = $this->groupingService->updateStatus($id, $validated, $changedBy);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Status kelompok berhasil diperbarui.',
            'data' => $this->groupingService->formatGroup($group),
        ]);
    }

    public function confirm(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        try {
            $group = $this->groupingService->confirmGroup($id, $changedBy);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Kelompok berhasil dikonfirmasi.',
            'data' => $this->groupingService->formatGroup($group),
        ]);
    }

    public function dissolve(string $id): JsonResponse
    {
        try {
            $this->groupingService->dissolveGroup($id);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Kelompok berhasil dibubarkan dan peserta dikembalikan ke antrean.',
        ]);
    }
}
