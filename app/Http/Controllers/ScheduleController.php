<?php

namespace App\Http\Controllers;

use App\Services\ScheduleGeneratorService;
use App\Services\ScheduleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class ScheduleController extends Controller
{
    public function __construct(
        protected ScheduleService $scheduleService,
        protected ScheduleGeneratorService $generatorService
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

    public function adminIndex(Request $request): JsonResponse
    {
        $filters = $request->only([
            'date',
            'start_date',
            'end_date',
            'month',
            'status',
            'template_id',
            'per_page',
            'page',
        ]);

        $result = $this->scheduleService->getAdminSchedules($filters);
        $targetDate = $filters['date'] ?? now()->toDateString();
        $config = $this->generatorService->getOperationalConfig();
        $dayBooked = $this->slotCapacity()->getDailyBookedParticipants($targetDate);

        return response()->json([
            'success' => true,
            'today' => now()->toDateString(),
            'selected_date' => $targetDate,
            'data' => $result['data'],
            'meta' => $result['meta'],
            'summary' => array_merge($result['summary'], [
                'selected_date' => $targetDate,
                'selected_date_booked' => $dayBooked,
            ]),
            'operational_config' => $config,
        ]);
    }

    protected function slotCapacity(): \App\Services\SlotCapacityService
    {
        return app(\App\Services\SlotCapacityService::class);
    }

    public function getOperationalConfig(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->generatorService->getOperationalConfig(),
        ]);
    }

    public function saveOperationalConfig(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d',
            'operational_days' => 'required|array|min:1',
            'operational_days.*' => 'integer|min:1|max:7',
            'custom_times' => 'required|array|min:1',
            'custom_times.*' => 'required|string|max:5',
            'session_capacity' => 'nullable|integer|min:1|max:500',
            'excluded_dates' => 'nullable|array',
            'excluded_dates.*' => 'date_format:Y-m-d',
        ]);

        $admin = $request->attributes->get('admin');

        try {
            $res = $this->generatorService->saveOperationalConfig($validated, $admin);
            $sync = $res['sync'];
            $msg = "Pengaturan disimpan: {$sync['created']} jadwal dibuat, {$sync['updated']} diperbarui.";
            if (($sync['protected_with_reservations'] ?? 0) > 0) {
                $msg .= " ({$sync['protected_with_reservations']} slot berpenghuni tetap dilindungi.)";
            }

            return response()->json([
                'success' => true,
                'message' => $msg,
                'data' => $res['config'],
                'sync' => $sync,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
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
            'capacity' => 'nullable|integer|min:1|max:500',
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
            'capacity' => 'sometimes|required|integer|min:1|max:500',
            'status' => 'sometimes|required|string|in:AKTIF,PENUH,TIDAK_AKTIF',
            'apply_scope' => 'nullable|string|in:SINGLE,FUTURE_PERIOD',
        ]);

        try {
            $applyScope = $validated['apply_scope'] ?? 'SINGLE';
            unset($validated['apply_scope']);

            if ($applyScope === 'FUTURE_PERIOD') {
                $res = $this->scheduleService->updateFutureSameTime($id, $validated);
                return response()->json([
                    'success' => true,
                    'message' => "Diperbarui pada {$res['updated']} jadwal mendatang untuk jam tersebut.",
                    'data' => $res['target'],
                ]);
            }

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

    public function previewGenerate(Request $request): JsonResponse
    {
        $validated = $this->validateGeneratorRequest($request);

        try {
            $preview = $this->generatorService->preview($validated);

            return response()->json([
                'success' => true,
                'data' => $preview,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function generate(Request $request): JsonResponse
    {
        $validated = $this->validateGeneratorRequest($request);
        $admin = $request->attributes->get('admin');

        try {
            $result = $this->generatorService->generate($validated, $admin);

            return response()->json([
                'success' => true,
                'message' => "Berhasil membangkitkan {$result['created_count']} slot jadwal baru"
                    . ($result['duplicate_skipped_count'] > 0 ? " ({$result['duplicate_skipped_count']} slot duplikat dilewati)." : '.'),
                'data' => $result,
            ], 201);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function bulkUpdate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'required|uuid',
            'capacity' => 'nullable|integer|min:1|max:500',
            'status' => 'nullable|string|in:AKTIF,PENUH,TIDAK_AKTIF',
        ]);

        $res = $this->scheduleService->bulkUpdate($validated['ids'], $validated);

        return response()->json([
            'success' => true,
            'message' => "{$res['updated_count']} jadwal diperbarui"
                . ($res['skipped_count'] > 0 ? ", {$res['skipped_count']} dilewati." : '.'),
            'data' => $res,
        ]);
    }

    public function bulkDelete(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'required|uuid',
        ]);

        $res = $this->scheduleService->bulkDelete($validated['ids']);

        return response()->json([
            'success' => true,
            'message' => "{$res['deleted_count']} jadwal dihapus"
                . ($res['skipped_count'] > 0 ? ", {$res['skipped_count']} dipertahankan karena memiliki reservasi aktif." : '.'),
            'data' => $res,
        ]);
    }

    public function templates(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $this->generatorService->listTemplates(),
        ]);
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'id' => 'nullable|uuid',
            'name' => 'required|string|max:120',
            'is_active' => 'nullable|boolean',
            'start_date' => 'nullable|date_format:Y-m-d',
            'end_date' => 'nullable|date_format:Y-m-d',
            'operational_days' => 'required|array|min:1',
            'operational_days.*' => 'integer|min:1|max:7',
            'mode' => 'required|string|in:AUTO_INTERVAL,CUSTOM_TIMES',
            'open_time' => 'nullable|string|max:5',
            'close_time' => 'nullable|string|max:5',
            'interval_minutes' => 'nullable|integer|min:15|max:480',
            'break_periods' => 'nullable|array',
            'sessions' => 'nullable|array',
            'custom_times' => 'nullable|array',
            'session_capacity' => 'nullable|integer|min:1|max:2000',
            'daily_capacity' => 'nullable|integer|min:1|max:10000',
            'excluded_dates' => 'nullable|array',
            'auto_extend_enabled' => 'nullable|boolean',
            'auto_extend_days' => 'nullable|integer|min:1|max:90',
            'notes' => 'nullable|string',
        ]);

        $admin = $request->attributes->get('admin');

        try {
            $tpl = $this->generatorService->persistTemplate($validated, $admin);

            return response()->json([
                'success' => true,
                'message' => 'Template jadwal operasional berhasil disimpan.',
                'data' => $tpl,
            ], 201);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function deleteTemplate(string $id): JsonResponse
    {
        $this->generatorService->deleteTemplate($id);

        return response()->json([
            'success' => true,
            'message' => 'Template jadwal berhasil dihapus.',
        ]);
    }

    public function extendFromTemplate(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'days' => 'nullable|integer|min:1|max:90',
            'start_date' => 'nullable|date_format:Y-m-d',
            'end_date' => 'nullable|date_format:Y-m-d',
        ]);
        $admin = $request->attributes->get('admin');

        try {
            $res = $this->generatorService->extendFromTemplate(
                $id,
                $validated['days'] ?? null,
                $validated['start_date'] ?? null,
                $validated['end_date'] ?? null,
                $admin
            );

            return response()->json([
                'success' => true,
                'message' => "Jadwal berhasil diperpanjang: {$res['created_count']} slot baru ditambahkan.",
                'data' => $res,
            ]);
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    protected function validateGeneratorRequest(Request $request): array
    {
        return $request->validate([
            'template_id' => 'nullable|uuid',
            'template_name' => 'nullable|string|max:120',
            'save_template' => 'nullable|boolean',
            'sync_settings' => 'nullable|boolean',
            'strict_daily_cap' => 'nullable|boolean',
            'auto_extend_enabled' => 'nullable|boolean',
            'auto_extend_days' => 'nullable|integer|min:1|max:90',
            'start_date' => 'required|date_format:Y-m-d',
            'end_date' => 'required|date_format:Y-m-d',
            'operational_days' => 'required|array|min:1',
            'operational_days.*' => 'integer|min:1|max:7',
            'mode' => 'required|string|in:AUTO_INTERVAL,CUSTOM_TIMES',
            'open_time' => 'nullable|string|max:5',
            'close_time' => 'nullable|string|max:5',
            'interval_minutes' => 'nullable|integer|min:15|max:480',
            'break_periods' => 'nullable|array',
            'sessions' => 'nullable|array',
            'sessions.*.time' => 'required_with:sessions|string|max:5',
            'sessions.*.capacity' => 'required_with:sessions|integer|min:1|max:2000',
            'custom_times' => 'nullable',
            'session_capacity' => 'nullable|integer|min:1|max:2000',
            'daily_capacity' => 'nullable|integer|min:1|max:10000',
            'excluded_dates' => 'nullable',
            'notes' => 'nullable|string',
        ]);
    }
}
