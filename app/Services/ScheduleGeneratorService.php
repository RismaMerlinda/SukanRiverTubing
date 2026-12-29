<?php

namespace App\Services;

use App\Models\Admin;
use App\Models\Schedule;
use App\Models\ScheduleTemplate;
use App\Models\Setting;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ScheduleGeneratorService
{
    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected RealtimeEventService $realtime
    ) {}

    public function computeTimes(array $config): array
    {
        $mode = strtoupper((string) ($config['mode'] ?? 'CUSTOM_TIMES'));
        $breaks = $this->normalizeBreaks($config['break_periods'] ?? []);

        if ($mode === 'AUTO_INTERVAL') {
            $openStr = (string) ($config['open_time'] ?? '08:00');
            $closeStr = (string) ($config['close_time'] ?? '15:00');
            $interval = (int) ($config['interval_minutes'] ?? 60);

            if ($interval < 15 || $interval > 480) {
                throw new InvalidArgumentException('Interval keberangkatan harus antara 15 hingga 480 menit.');
            }

            $open = Carbon::createFromFormat('H:i', substr($openStr, 0, 5));
            $close = Carbon::createFromFormat('H:i', substr($closeStr, 0, 5));
            if ($close->lt($open)) {
                throw new InvalidArgumentException('Jam tutup operasional harus sama dengan atau setelah jam buka.');
            }

            $times = [];
            $cursor = $open->copy();
            $guard = 0;
            while ($cursor->lte($close) && $guard < 96) {
                $t = $cursor->format('H:i');
                if (!$this->isInsideBreak($t, $breaks)) {
                    $times[] = $t;
                }
                $cursor->addMinutes($interval);
                $guard++;
            }
        } elseif ($mode === 'CUSTOM_TIMES') {
            $rawTimes = $config['custom_times'] ?? [];
            if (is_string($rawTimes)) {
                $rawTimes = array_map('trim', explode(',', $rawTimes));
            }

            $times = [];
            foreach ($rawTimes as $rt) {
                $clean = trim((string) $rt);
                if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $clean)) {
                    throw new InvalidArgumentException("Format jam '{$clean}' tidak valid (gunakan HH:mm, misal 08:00).");
                }
                if (!$this->isInsideBreak($clean, $breaks)) {
                    $times[] = $clean;
                }
            }
            $times = array_values(array_unique($times));
            sort($times);
        } else {
            throw new InvalidArgumentException('Metode pengaturan jam harus AUTO_INTERVAL atau CUSTOM_TIMES.');
        }

        if (empty($times)) {
            throw new InvalidArgumentException('Tidak ada jam keberangkatan yang dihasilkan. Periksa jam operasional atau jam istirahat.');
        }

        return $times;
    }

    protected function normalizeBreaks(mixed $breaks): array
    {
        if (!is_array($breaks)) {
            return [];
        }
        $normalized = [];
        foreach ($breaks as $b) {
            if (!is_array($b)) {
                continue;
            }
            $s = trim((string) ($b['start'] ?? ''));
            $e = trim((string) ($b['end'] ?? ''));
            if (preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $s) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $e) && $e > $s) {
                $normalized[] = ['start' => $s, 'end' => $e];
            }
        }
        return $normalized;
    }

    protected function isInsideBreak(string $time, array $breaks): bool
    {
        foreach ($breaks as $b) {
            if ($time >= $b['start'] && $time < $b['end']) {
                return true;
            }
        }
        return false;
    }

    public function preview(array $config): array
    {
        $startStr = (string) ($config['start_date'] ?? '');
        $endStr = (string) ($config['end_date'] ?? '');
        if (!$startStr || !$endStr) {
            throw new InvalidArgumentException('Tanggal mulai dan tanggal akhir wajib diisi.');
        }

        $start = Carbon::createFromFormat('Y-m-d', $startStr);
        $end = Carbon::createFromFormat('Y-m-d', $endStr);
        if ($end->lt($start)) {
            throw new InvalidArgumentException('Tanggal akhir harus sama dengan atau setelah tanggal mulai.');
        }
        if ($start->diffInDays($end) > 400) {
            throw new InvalidArgumentException('Rentang pembangkitan maksimal 400 hari dalam satu proses.');
        }

        $opDays = array_values(array_unique(array_map('intval', $config['operational_days'] ?? [])));
        $opDays = array_values(array_filter($opDays, fn ($d) => $d >= 1 && $d <= 7));
        if (empty($opDays)) {
            throw new InvalidArgumentException('Pilih minimal satu hari operasional (Senin–Minggu).');
        }

        $sessionCap = max(1, (int) ($config['session_capacity'] ?? 7));
        $times = $this->computeTimes($config);

        $excludedRaw = $config['excluded_dates'] ?? [];
        if (is_string($excludedRaw)) {
            $excludedRaw = preg_split('/[\s,;]+/', $excludedRaw, -1, PREG_SPLIT_NO_EMPTY);
        }
        $excludedDates = array_values(array_unique(array_filter($excludedRaw)));

        $existing = Schedule::whereBetween('date', [$startStr, $endStr])
            ->get()
            ->mapWithKeys(fn (Schedule $s) => ["{$s->date}|" . substr($s->time, 0, 5) => $s->id]);

        $days = [];
        $flatSlots = [];
        $newCount = 0;
        $dupCount = 0;
        $excludedCount = 0;
        $inactiveDayCount = 0;

        $period = CarbonPeriod::create($start, $end);
        foreach ($period as $day) {
            $dStr = $day->format('Y-m-d');
            $isoDay = (int) $day->dayOfWeekIso; // 1=Mon..7=Sun

            if (!in_array($isoDay, $opDays, true)) {
                $inactiveDayCount++;
                continue;
            }

            if (in_array($dStr, $excludedDates, true)) {
                $excludedCount++;
                $days[] = [
                    'date' => $dStr,
                    'day_name' => $day->locale('id')->dayName,
                    'status' => 'EXCLUDED',
                    'times' => [],
                    'new_count' => 0,
                    'duplicate_count' => 0,
                ];
                continue;
            }

            $dayNew = 0;
            $dayDup = 0;
            $dayTimes = [];
            foreach ($times as $t) {
                $key = "{$dStr}|{$t}";
                $isDup = $existing->has($key);
                if ($isDup) {
                    $dupCount++;
                    $dayDup++;
                } else {
                    $newCount++;
                    $dayNew++;
                    $flatSlots[] = [
                        'date' => $dStr,
                        'time' => $t,
                        'capacity' => $sessionCap,
                        'daily_capacity' => null,
                    ];
                }
                $dayTimes[] = [
                    'time' => $t,
                    'capacity' => $sessionCap,
                    'status' => $isDup ? 'DUPLIKAT' : 'BARU',
                ];
            }

            $days[] = [
                'date' => $dStr,
                'day_name' => $day->locale('id')->dayName,
                'status' => 'ACTIVE',
                'times' => $dayTimes,
                'new_count' => $dayNew,
                'duplicate_count' => $dayDup,
            ];
        }

        return [
            'start_date' => $startStr,
            'end_date' => $endStr,
            'times' => $times,
            'session_capacity' => $sessionCap,
            'active_days_count' => count(array_filter($days, fn ($d) => $d['status'] === 'ACTIVE')),
            'excluded_days_count' => $excludedCount,
            'non_operational_days_count' => $inactiveDayCount,
            'new_slots_count' => $newCount,
            'duplicate_slots_count' => $dupCount,
            'days' => $days,
            'slots_to_create' => $flatSlots,
        ];
    }

    public function generate(array $config, ?Admin $admin = null): array
    {
        $preview = $this->preview($config);
        $template = null;
        $templateId = $config['template_id'] ?? null;

        $createdCount = DB::transaction(function () use ($config, $preview, $admin, &$template, &$templateId) {
            if (!empty($config['save_template']) || !empty($config['template_name'])) {
                $template = $this->persistTemplate([
                    'id' => $templateId,
                    'name' => trim((string) ($config['template_name'] ?? 'Template Operasional ' . now()->format('d/m/Y'))),
                    'is_active' => true,
                    'start_date' => $preview['start_date'],
                    'end_date' => $preview['end_date'],
                    'operational_days' => $config['operational_days'] ?? [],
                    'mode' => strtoupper((string) ($config['mode'] ?? 'CUSTOM_TIMES')),
                    'open_time' => $config['open_time'] ?? null,
                    'close_time' => $config['close_time'] ?? null,
                    'interval_minutes' => (int) ($config['interval_minutes'] ?? 60),
                    'break_periods' => $this->normalizeBreaks($config['break_periods'] ?? []),
                    'custom_times' => $preview['times'],
                    'session_configs' => null,
                    'session_capacity' => $preview['session_capacity'],
                    'daily_capacity' => null,
                    'excluded_dates' => $config['excluded_dates'] ?? [],
                    'auto_extend_enabled' => !empty($config['auto_extend_enabled']),
                    'auto_extend_days' => (int) ($config['auto_extend_days'] ?? 7),
                    'notes' => $config['notes'] ?? null,
                ], $admin);
                $templateId = $template->id;
            }

            $inserted = 0;
            $now = now();
            $toInsert = [];
            $existingKeys = Schedule::whereBetween('date', [$preview['start_date'], $preview['end_date']])
                ->get()
                ->mapWithKeys(fn (Schedule $s) => ["{$s->date}|" . substr($s->time, 0, 5) => true]);

            foreach ($preview['slots_to_create'] as $slot) {
                $key = "{$slot['date']}|{$slot['time']}";
                if ($existingKeys->has($key)) {
                    continue;
                }
                $existingKeys[$key] = true;
                $toInsert[] = [
                    'id' => (string) Str::uuid(),
                    'date' => $slot['date'],
                    'time' => $slot['time'],
                    'capacity' => $slot['capacity'],
                    'daily_capacity' => null,
                    'status' => 'AKTIF',
                    'template_id' => $templateId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $inserted++;
            }

            if (!empty($toInsert)) {
                foreach (array_chunk($toInsert, 500) as $chunk) {
                    Schedule::insert($chunk);
                }
            }

            return $inserted;
        });

        $this->realtime->emit('schedule.capacity.updated', [
            'generated_count' => $createdCount,
            'start_date' => $preview['start_date'],
            'end_date' => $preview['end_date'],
        ]);

        return [
            'created_count' => $createdCount,
            'duplicate_skipped_count' => $preview['duplicate_slots_count'],
            'template' => $template,
            'preview_summary' => [
                'start_date' => $preview['start_date'],
                'end_date' => $preview['end_date'],
                'times' => $preview['times'],
            ],
        ];
    }

    public function listTemplates(): array
    {
        return ScheduleTemplate::orderBy('is_active', 'desc')
            ->orderBy('updated_at', 'desc')
            ->get()
            ->toArray();
    }

    public function persistTemplate(array $data, ?Admin $admin = null): ScheduleTemplate
    {
        $payload = [
            'name' => trim((string) ($data['name'] ?? 'Template Jadwal')),
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'start_date' => $data['start_date'] ?? null,
            'end_date' => $data['end_date'] ?? null,
            'operational_days' => array_values(array_map('intval', $data['operational_days'] ?? [])),
            'mode' => strtoupper((string) ($data['mode'] ?? 'CUSTOM_TIMES')),
            'open_time' => $data['open_time'] ?? null,
            'close_time' => $data['close_time'] ?? null,
            'interval_minutes' => (int) ($data['interval_minutes'] ?? 60),
            'break_periods' => $this->normalizeBreaks($data['break_periods'] ?? []),
            'custom_times' => $data['custom_times'] ?? [],
            'session_configs' => null,
            'session_capacity' => null,
            'daily_capacity' => null,
            'excluded_dates' => array_values(array_filter($data['excluded_dates'] ?? [])),
            'auto_extend_enabled' => !empty($data['auto_extend_enabled']),
            'auto_extend_days' => max(1, (int) ($data['auto_extend_days'] ?? 7)),
            'notes' => $data['notes'] ?? null,
        ];

        if (!empty($data['id'])) {
            $tpl = ScheduleTemplate::findOrFail($data['id']);
            $tpl->update($payload);
            return $tpl->fresh();
        }

        $payload['id'] = (string) Str::uuid();
        $payload['created_by'] = $admin?->id;
        $payload['created_by_name'] = $admin?->name ?? 'Admin';

        return ScheduleTemplate::create($payload);
    }

    public function deleteTemplate(string $id): void
    {
        $tpl = ScheduleTemplate::findOrFail($id);
        $tpl->delete();
    }

    public function extendFromTemplate(string $templateId, ?int $days = null, ?string $startDate = null, ?string $endDate = null, ?Admin $admin = null): array
    {
        $tpl = ScheduleTemplate::findOrFail($templateId);

        if (!$startDate || !$endDate) {
            $lastGenerated = Schedule::where('template_id', $tpl->id)->max('date');
            $baseEnd = $lastGenerated ?: ($tpl->end_date ?: now()->toDateString());
            $startDt = Carbon::createFromFormat('Y-m-d', $baseEnd)->addDay();
            $extendDays = max(1, $days ?? $tpl->auto_extend_days ?? 7);
            $startDate = $startDt->format('Y-m-d');
            $endDate = $startDt->copy()->addDays($extendDays - 1)->format('Y-m-d');
        }

        $result = $this->generate([
            'template_id' => $tpl->id,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'operational_days' => $tpl->operational_days,
            'mode' => $tpl->mode,
            'open_time' => $tpl->open_time,
            'close_time' => $tpl->close_time,
            'interval_minutes' => $tpl->interval_minutes,
            'break_periods' => $tpl->break_periods ?? [],
            'custom_times' => $tpl->custom_times ?? [],
            'excluded_dates' => $tpl->excluded_dates ?? [],
        ], $admin);

        $tpl->end_date = max((string) ($tpl->end_date ?? ''), $endDate);
        $tpl->save();

        return $result;
    }

    public function getOperationalConfig(): array
    {
        $tpl = ScheduleTemplate::where('is_active', true)
            ->orderByDesc('updated_at')
            ->first();

        $idealGroupSize = $this->slotCapacity->getIdealGroupSize();

        if (!$tpl) {
            return [
                'id' => null,
                'is_configured' => false,
                'start_date' => '',
                'end_date' => '',
                'operational_days' => [],
                'custom_times' => [],
                'session_capacity' => 7,
                'ideal_group_size' => $idealGroupSize,
                'excluded_dates' => [],
            ];
        }

        $times = array_values(array_unique(array_map(
            fn ($t) => substr((string) $t, 0, 5),
            $tpl->custom_times ?: []
        )));
        sort($times);

        return [
            'id' => $tpl->id,
            'is_configured' => true,
            'name' => $tpl->name,
            'start_date' => $tpl->start_date ?: '',
            'end_date' => $tpl->end_date ?: '',
            'operational_days' => $tpl->operational_days ?: [],
            'custom_times' => $times,
            'session_capacity' => max(1, (int) ($tpl->session_capacity ?? 7)),
            'ideal_group_size' => $idealGroupSize,
            'excluded_dates' => $tpl->excluded_dates ?: [],
            'updated_at' => $tpl->updated_at,
        ];
    }

    public function saveOperationalConfig(array $config, ?Admin $admin = null): array
    {
        $startStr = trim((string) ($config['start_date'] ?? ''));
        $endStr = trim((string) ($config['end_date'] ?? ''));
        if ($startStr === '' || $endStr === '') {
            throw new InvalidArgumentException('Tanggal mulai dan tanggal akhir periode wajib diisi.');
        }

        $startDt = Carbon::createFromFormat('Y-m-d', $startStr);
        $endDt = Carbon::createFromFormat('Y-m-d', $endStr);
        if ($endDt->lt($startDt)) {
            throw new InvalidArgumentException('Tanggal akhir periode harus sama dengan atau setelah tanggal mulai.');
        }
        if ($startDt->diffInDays($endDt) > 400) {
            throw new InvalidArgumentException('Rentang periode pembangkitan maksimal 400 hari (~1 tahun).');
        }

        $opDays = array_values(array_unique(array_map('intval', $config['operational_days'] ?? [])));
        $opDays = array_values(array_filter($opDays, fn ($d) => $d >= 1 && $d <= 7));
        if (empty($opDays)) {
            throw new InvalidArgumentException('Pilih minimal satu hari operasional (Senin–Minggu).');
        }

        $times = $this->computeTimes([
            'mode' => 'CUSTOM_TIMES',
            'custom_times' => $config['custom_times'] ?? [],
            'break_periods' => [],
        ]);

        $sessionCap = (int) ($config['session_capacity'] ?? 7);
        if ($sessionCap < 1) {
            throw new InvalidArgumentException('Kuota per sesi minimal 1 peserta.');
        }

        $excludedRaw = $config['excluded_dates'] ?? [];
        if (is_string($excludedRaw)) {
            $excludedRaw = preg_split('/[\s,;]+/', $excludedRaw, -1, PREG_SPLIT_NO_EMPTY);
        }
        $excludedDates = array_values(array_unique(array_filter($excludedRaw)));
        sort($excludedDates);

        $syncStats = DB::transaction(function () use ($startStr, $endStr, $opDays, $times, $sessionCap, $excludedDates, $admin) {
            $today = Carbon::now('Asia/Jakarta')->toDateString();
            // Never overwrite historical dates prior to today when propagating edits
            $effectiveStart = max($today, $startStr);

            $tpl = ScheduleTemplate::where('is_active', true)->orderByDesc('updated_at')->first();
            $payload = [
                'name' => 'Pengaturan Jadwal Periode',
                'is_active' => true,
                'start_date' => $startStr,
                'end_date' => $endStr,
                'operational_days' => $opDays,
                'mode' => 'CUSTOM_TIMES',
                'custom_times' => $times,
                'session_configs' => null,
                'break_periods' => [],
                'session_capacity' => $sessionCap,
                'daily_capacity' => null,
                'excluded_dates' => $excludedDates,
                'auto_extend_enabled' => false,
                'auto_extend_days' => max(1, Carbon::parse($startStr)->diffInDays(Carbon::parse($endStr)) + 1),
            ];

            if ($tpl) {
                $tpl->update($payload);
            } else {
                $payload['id'] = (string) Str::uuid();
                $payload['created_by'] = $admin?->id;
                $payload['created_by_name'] = $admin?->name ?? 'Admin';
                $tpl = ScheduleTemplate::create($payload);
            }

            if ($endStr < $effectiveStart) {
                return [
                    'created' => 0,
                    'updated' => 0,
                    'removed_empty' => 0,
                    'protected_with_reservations' => 0,
                ];
            }

            $stats = $this->syncHorizonSchedules($tpl, $effectiveStart, $endStr, false);

            // Clean up any unbooked future slots generated by this template beyond the new end_date
            $extraSlots = Schedule::where('template_id', $tpl->id)
                ->where('date', '>', max($today, $endStr))
                ->get();
            if ($extraSlots->isNotEmpty()) {
                $extraBooked = \App\Models\Reservation::whereIn('schedule_id', $extraSlots->pluck('id'))
                    ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                    ->where('late_payment_conflict', false)
                    ->selectRaw('schedule_id, COALESCE(SUM(participant_count), 0) as total_booked')
                    ->groupBy('schedule_id')
                    ->pluck('total_booked', 'schedule_id');

                $extraDeleteIds = [];
                foreach ($extraSlots as $es) {
                    if ((int) ($extraBooked[$es->id] ?? 0) > 0) {
                        $stats['protected_with_reservations']++;
                        continue;
                    }
                    $extraDeleteIds[] = $es->id;
                    $stats['removed_empty']++;
                }
                if (!empty($extraDeleteIds)) {
                    foreach (array_chunk($extraDeleteIds, 500) as $chunk) {
                        Schedule::whereIn('id', $chunk)->delete();
                    }
                }
            }

            return $stats;
        });

        $this->realtime->emit('schedule.capacity.updated', [
            'action' => 'operational_config_saved',
            'start_date' => $startStr,
            'end_date' => $endStr,
        ]);

        return [
            'config' => $this->getOperationalConfig(),
            'sync' => $syncStats,
        ];
    }

    /**
     * Kept for interface safety; explicit period schedules are generated directly on save.
     */
    public function ensureRollingHorizon(): void
    {
        // Period-based generation operates strictly on the admin-configured start_date..end_date range.
    }

    protected function syncHorizonSchedules(ScheduleTemplate $tpl, string $startStr, string $endStr, bool $appendOnly = false): array
    {
        $opDays = array_map('intval', $tpl->operational_days ?: []);
        $times = array_values(array_unique(array_map(
            fn ($t) => substr((string) $t, 0, 5),
            $tpl->custom_times ?: []
        )));
        sort($times);
        $sessionCap = max(1, (int) ($tpl->session_capacity ?? 7));
        $excludedDates = $tpl->excluded_dates ?: [];

        $existing = Schedule::whereBetween('date', [$startStr, $endStr])->get();
        $existingByKey = $existing->keyBy(fn (Schedule $s) => "{$s->date}|" . substr($s->time, 0, 5));

        // Preload active booked participant sums per schedule_id in 1 single query
        $bookedBySchedule = \App\Models\Reservation::whereIn('schedule_id', $existing->pluck('id'))
            ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
            ->where('late_payment_conflict', false)
            ->selectRaw('schedule_id, COALESCE(SUM(participant_count), 0) as total_booked')
            ->groupBy('schedule_id')
            ->pluck('total_booked', 'schedule_id');

        $activeSlotKeys = [];
        $toInsert = [];
        $created = 0;
        $updated = 0;
        $removedEmpty = 0;
        $protected = 0;
        $now = now();

        $period = CarbonPeriod::create($startStr, $endStr);
        foreach ($period as $day) {
            $dStr = $day->format('Y-m-d');
            $isoDay = (int) $day->dayOfWeekIso;
            $isOpenDay = in_array($isoDay, $opDays, true) && !in_array($dStr, $excludedDates, true);

            if (!$isOpenDay) {
                continue;
            }

            foreach ($times as $t) {
                $key = "{$dStr}|{$t}";
                $activeSlotKeys[$key] = true;
                /** @var Schedule|null $slot */
                $slot = $existingByKey->get($key);

                if (!$slot) {
                    $toInsert[] = [
                        'id' => (string) Str::uuid(),
                        'date' => $dStr,
                        'time' => $t,
                        'capacity' => $sessionCap,
                        'daily_capacity' => null,
                        'status' => 'AKTIF',
                        'template_id' => $tpl->id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                    $created++;
                } elseif (!$appendOnly) {
                    $booked = (int) ($bookedBySchedule[$slot->id] ?? 0);
                    if ($booked > 0 && $sessionCap < $booked) {
                        $protected++;
                    }
                    $safeCapacity = max($booked, $sessionCap);
                    $targetStatus = $slot->status === 'TIDAK_AKTIF'
                        ? 'TIDAK_AKTIF'
                        : ($booked >= $safeCapacity ? 'PENUH' : 'AKTIF');

                    $slot->capacity = $safeCapacity;
                    $slot->daily_capacity = null;
                    $slot->template_id = $slot->template_id ?: $tpl->id;
                    $slot->status = $targetStatus;
                    $slot->save();
                    $updated++;
                }
            }
        }

        if (!empty($toInsert)) {
            foreach (array_chunk($toInsert, 500) as $chunk) {
                Schedule::insert($chunk);
            }
        }

        // Remove obsolete future slots within [effectiveStart..endStr] only if they have NO active reservations
        if (!$appendOnly) {
            $deleteIds = [];
            foreach ($existing as $slot) {
                $key = "{$slot->date}|" . substr($slot->time, 0, 5);
                if (isset($activeSlotKeys[$key])) {
                    continue;
                }
                $booked = (int) ($bookedBySchedule[$slot->id] ?? 0);
                if ($booked > 0) {
                    $protected++;
                    continue;
                }
                $deleteIds[] = $slot->id;
                $removedEmpty++;
            }

            if (!empty($deleteIds)) {
                foreach (array_chunk($deleteIds, 500) as $chunk) {
                    Schedule::whereIn('id', $chunk)->delete();
                }
            }
        }

        return [
            'created' => $created,
            'updated' => $updated,
            'removed_empty' => $removedEmpty,
            'protected_with_reservations' => $protected,
        ];
    }
}
