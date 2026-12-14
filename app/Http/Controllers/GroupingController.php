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

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'schedule_id' => 'required|uuid|exists:schedules,id',
        ]);

        try {
            $group = $this->groupingService->createGroup($validated['schedule_id']);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Grup berhasil dibuat.',
            'data' => $group,
        ], 201);
    }

    public function addMember(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'group_id' => 'required|uuid|exists:groups,id',
            'reservation_id' => 'required|uuid|exists:reservations,id',
        ]);

        try {
            $member = $this->groupingService->addMember($validated['group_id'], $validated['reservation_id']);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Peserta berhasil dimasukkan ke grup.',
            'data' => $member,
        ], 201);
    }

    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $admin = $request->attributes->get('admin');
        $changedBy = $admin ? $admin->name : 'Admin';

        $validated = $request->validate([
            'status' => 'nullable|string',
            'progress_status' => 'nullable|string|in:NEW,IN_PROGRESS,DONE',
            'condition_status' => 'nullable|string|in:NORMAL,KENDALA',
            'note' => 'nullable|string',
        ]);

        $group = $this->groupingService->updateStatus($id, $validated, $changedBy);

        return response()->json([
            'success' => true,
            'message' => 'Status grup berhasil diperbarui.',
            'data' => $group,
        ]);
    }
}
