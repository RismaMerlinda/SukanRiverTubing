<?php

namespace App\Http\Controllers;

use App\Services\ScheduleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class ScheduleController extends Controller
{
    public function __construct(
        protected ScheduleService $scheduleService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $date = $request->query('date');
        $month = $request->query('month');
        $isAdmin = (bool) $request->attributes->get('admin');
        $schedules = $this->scheduleService->getActiveSchedules($date, $month, $isAdmin);

        return response()->json([
            'success' => true,
            'today' => now()->toDateString(),
            'data' => $schedules,
            'schedules' => $schedules,
        ]);
    }

    public function calendarSummary(Request $request): JsonResponse
    {
        $month = $request->query('month', now()->format('Y-m'));
        $isAdmin = (bool) $request->attributes->get('admin');
        $summary = $this->scheduleService->getCalendarSummary($month, $isAdmin);

        return response()->json([
            'success' => true,
            'month' => $month,
            'today' => now()->toDateString(),
            'data' => $summary,
        ]);
    }

    public function show(string $id): JsonResponse
    {
        $schedule = $this->scheduleService->getScheduleDetail($id);

        if (!$schedule) {
            return response()->json([
                'success' => false,
                'message' => 'Jadwal tidak ditemukan.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'data' => $schedule,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date' => 'required|date_format:Y-m-d',
            'time' => 'required|string|max:5',
            'capacity' => 'nullable|integer|min:1|max:7',
            'status' => 'nullable|string|in:AKTIF,PENUH,TIDAK_AKTIF',
        ]);

        try {
            $schedule = $this->scheduleService->createSchedule($validated);

            return response()->json([
                'success' => true,
                'message' => 'Jadwal berhasil ditambahkan.',
                'data' => $schedule,
            ], 201);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'date' => 'sometimes|required|date_format:Y-m-d',
            'time' => 'sometimes|required|string|max:5',
            'capacity' => 'sometimes|required|integer|min:1|max:7',
            'status' => 'sometimes|required|string|in:AKTIF,PENUH,TIDAK_AKTIF',
        ]);

        try {
            $schedule = $this->scheduleService->updateSchedule($id, $validated);

            return response()->json([
                'success' => true,
                'message' => 'Jadwal berhasil diperbarui.',
                'data' => $schedule,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function destroy(string $id): JsonResponse
    {
        try {
            $this->scheduleService->deleteSchedule($id);

            return response()->json([
                'success' => true,
                'message' => 'Jadwal berhasil dihapus.',
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }
}
