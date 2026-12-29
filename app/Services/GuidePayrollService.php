<?php

namespace App\Services;

use App\Models\Admin;
use App\Models\Guide;
use App\Models\GuidePayroll;
use App\Models\GuidePayrollHistory;
use App\Models\GuidePayrollPeriod;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class GuidePayrollService
{
    public function formatRangeLabel(string $startDate, string $endDate): string
    {
        $start = Carbon::parse($startDate, 'Asia/Jakarta');
        $end = Carbon::parse($endDate, 'Asia/Jakarta');
        $monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        $startLbl = $start->day . ' ' . ($monthsShort[$start->month - 1] ?? '') . ($start->year !== $end->year ? ' ' . $start->year : '');
        $endLbl = $end->day . ' ' . ($monthsShort[$end->month - 1] ?? '') . ' ' . $end->year;
        return "{$startLbl} – {$endLbl}";
    }

    protected function uniquePeriodCode(int $year, int $weekNumber, ?string $ignorePeriodId = null): string
    {
        $base = sprintf('%04d-W%02d', $year, $weekNumber);
        $code = $base;
        $counter = 2;
        while (
            GuidePayrollPeriod::where('period_code', $code)
                ->when($ignorePeriodId, fn ($q) => $q->where('id', '!=', $ignorePeriodId))
                ->exists()
        ) {
            $code = "{$base}-{$counter}";
            $counter++;
        }
        return $code;
    }

    public function resolveWeekBounds(int $year, int $weekNumber): array
    {
        if ($year < 2020 || $year > 2100 || $weekNumber < 1 || $weekNumber > 53) {
            throw new InvalidArgumentException('Minggu atau tahun penggajian tidak valid.');
        }

        $dt = Carbon::now('Asia/Jakarta')->setISODate($year, $weekNumber, 1);
        $start = $dt->copy()->startOfWeek(Carbon::MONDAY)->format('Y-m-d');
        $end = $dt->copy()->endOfWeek(Carbon::SUNDAY)->format('Y-m-d');
        $rangeLbl = $this->formatRangeLabel($start, $end);

        return [
            'year' => (int) $dt->isoWeekYear,
            'week_number' => (int) $dt->isoWeek,
            'period_code' => sprintf('%04d-W%02d', $dt->isoWeekYear, $dt->isoWeek),
            'start_date' => $start,
            'end_date' => $end,
            'label' => "Minggu {$dt->isoWeek}, {$dt->isoWeekYear} ({$rangeLbl})",
        ];
    }

    public function getDashboardData(?string $periodId = null, ?int $year = null, ?int $weekNumber = null, ?Admin $admin = null): array
    {
        // Initialize current ISO week period automatically on first use if no periods exist yet
        if (GuidePayrollPeriod::count() === 0) {
            $now = Carbon::now('Asia/Jakarta');
            $this->createPeriod([
                'year' => (int) $now->isoWeekYear,
                'week_number' => (int) $now->isoWeek,
            ], $admin);
        }

        $periods = GuidePayrollPeriod::orderBy('year', 'desc')
            ->orderBy('week_number', 'desc')
            ->get();

        $selectedPeriod = null;
        if ($periodId) {
            $selectedPeriod = GuidePayrollPeriod::findOrFail($periodId);
        } elseif ($year !== null && $weekNumber !== null) {
            $selectedPeriod = GuidePayrollPeriod::where('year', $year)
                ->where('week_number', $weekNumber)
                ->first();
        } else {
            $now = Carbon::now('Asia/Jakarta');
            $selectedPeriod = GuidePayrollPeriod::where('year', (int) $now->isoWeekYear)
                ->where('week_number', (int) $now->isoWeek)
                ->first() ?? $periods->first();
        }

        if (!$selectedPeriod) {
            return [
                'periods' => $periods->toArray(),
                'selected_period' => null,
                'summary' => [
                    'total_honor' => 0,
                    'total_unpaid' => 0,
                    'total_paid' => 0,
                    'guide_count' => 0,
                    'unpaid_count' => 0,
                    'paid_count' => 0,
                ],
                'data' => [],
            ];
        }

        // Sync missing active guides ONLY for current/ongoing or future periods (never alter closed past periods)
        if ($selectedPeriod->end_date >= Carbon::now('Asia/Jakarta')->toDateString()) {
            $this->syncGuidesForPeriod($selectedPeriod->id, $admin);
        }

        $payrolls = GuidePayroll::with(['guide', 'histories'])
            ->where('period_id', $selectedPeriod->id)
            ->get()
            ->sortBy(fn (GuidePayroll $p) => strtolower($p->guide?->name ?? ''))
            ->values();

        $summary = [
            'total_honor' => (int) $payrolls->sum('honor_amount'),
            'total_unpaid' => (int) $payrolls->where('payment_status', 'BELUM_DIBAYAR')->sum('honor_amount'),
            'total_paid' => (int) $payrolls->where('payment_status', 'SUDAH_DIBAYAR')->sum('honor_amount'),
            'guide_count' => $payrolls->count(),
            'unpaid_count' => $payrolls->where('payment_status', 'BELUM_DIBAYAR')->count(),
            'paid_count' => $payrolls->where('payment_status', 'SUDAH_DIBAYAR')->count(),
        ];

        return [
            'periods' => $periods->toArray(),
            'selected_period' => $selectedPeriod->toArray(),
            'summary' => $summary,
            'data' => $payrolls->toArray(),
        ];
    }

    public function createPeriod(array $data, ?Admin $admin = null): GuidePayrollPeriod
    {
        $hasCustomRange = !empty($data['start_date']) && !empty($data['end_date']);

        if ($hasCustomRange) {
            $start = Carbon::parse($data['start_date'], 'Asia/Jakarta')->format('Y-m-d');
            $end = Carbon::parse($data['end_date'], 'Asia/Jakarta')->format('Y-m-d');
            if ($end < $start) {
                throw new InvalidArgumentException('Tanggal akhir periode harus sama dengan atau setelah tanggal mulai.');
            }
            $startDt = Carbon::parse($start, 'Asia/Jakarta');
            $year = (int) $startDt->isoWeekYear;
            $weekNumber = (int) $startDt->isoWeek;
            $rangeLbl = $this->formatRangeLabel($start, $end);
            $customLabel = trim((string) ($data['label'] ?? ''));

            $bounds = [
                'year' => $year,
                'week_number' => $weekNumber,
                'period_code' => null, // assigned uniquely inside transaction
                'start_date' => $start,
                'end_date' => $end,
                'label' => $customLabel !== '' ? "{$customLabel} ({$rangeLbl})" : "Periode {$rangeLbl}",
            ];
        } elseif (!empty($data['start_date'])) {
            $dt = Carbon::parse($data['start_date'], 'Asia/Jakarta');
            $bounds = $this->resolveWeekBounds((int) $dt->isoWeekYear, (int) $dt->isoWeek);
        } else {
            $bounds = $this->resolveWeekBounds((int) $data['year'], (int) $data['week_number']);
        }

        return DB::transaction(function () use ($bounds, $data, $admin, $hasCustomRange) {
            $duplicateRange = GuidePayrollPeriod::where('start_date', $bounds['start_date'])
                ->where('end_date', $bounds['end_date'])
                ->lockForUpdate()
                ->exists();

            if ($duplicateRange) {
                throw new InvalidArgumentException("Periode penggajian untuk tanggal {$bounds['start_date']} s.d. {$bounds['end_date']} sudah ada.");
            }

            if (!$hasCustomRange) {
                $existsWeek = GuidePayrollPeriod::where('year', $bounds['year'])
                    ->where('week_number', $bounds['week_number'])
                    ->lockForUpdate()
                    ->exists();
                if ($existsWeek) {
                    throw new InvalidArgumentException("Periode penggajian untuk Minggu {$bounds['week_number']} Tahun {$bounds['year']} sudah ada.");
                }
            }

            $periodCode = $bounds['period_code'] ?: $this->uniquePeriodCode($bounds['year'], $bounds['week_number']);

            $period = GuidePayrollPeriod::create([
                'id' => (string) Str::uuid(),
                'period_code' => $periodCode,
                'year' => $bounds['year'],
                'week_number' => $bounds['week_number'],
                'start_date' => $bounds['start_date'],
                'end_date' => $bounds['end_date'],
                'label' => $bounds['label'],
                'status' => 'AKTIF',
                'notes' => $data['notes'] ?? null,
                'created_by' => $admin?->id,
                'created_by_name' => $admin?->name ?? 'Admin',
            ]);

            $this->seedMissingGuidesForPeriod($period, $admin);

            return $period;
        });
    }

    public function updatePeriodDates(string $periodId, array $data): GuidePayrollPeriod
    {
        $start = Carbon::parse($data['start_date'], 'Asia/Jakarta')->format('Y-m-d');
        $end = Carbon::parse($data['end_date'], 'Asia/Jakarta')->format('Y-m-d');

        if ($end < $start) {
            throw new InvalidArgumentException('Tanggal akhir periode harus sama dengan atau setelah tanggal mulai.');
        }

        return DB::transaction(function () use ($periodId, $start, $end, $data) {
            $period = GuidePayrollPeriod::lockForUpdate()->findOrFail($periodId);

            $duplicateRange = GuidePayrollPeriod::where('id', '!=', $period->id)
                ->where('start_date', $start)
                ->where('end_date', $end)
                ->lockForUpdate()
                ->exists();

            if ($duplicateRange) {
                throw new InvalidArgumentException("Sudah terdapat periode lain dengan tanggal {$start} s.d. {$end}.");
            }

            $startDt = Carbon::parse($start, 'Asia/Jakarta');
            $rangeLbl = $this->formatRangeLabel($start, $end);
            $customLabel = trim((string) ($data['label'] ?? ''));

            $period->start_date = $start;
            $period->end_date = $end;
            $period->year = (int) $startDt->isoWeekYear;
            $period->week_number = (int) $startDt->isoWeek;
            $period->label = $customLabel !== '' ? "{$customLabel} ({$rangeLbl})" : "Periode {$rangeLbl}";
            $period->save();

            GuidePayroll::where('period_id', $period->id)->update([
                'start_date' => $start,
                'end_date' => $end,
            ]);

            return $period;
        });
    }

    public function syncGuidesForPeriod(string $periodId, ?Admin $admin = null): int
    {
        return DB::transaction(function () use ($periodId, $admin) {
            $period = GuidePayrollPeriod::lockForUpdate()->findOrFail($periodId);
            return $this->seedMissingGuidesForPeriod($period, $admin);
        });
    }

    protected function seedMissingGuidesForPeriod(GuidePayrollPeriod $period, ?Admin $admin = null): int
    {
        $guides = Guide::where('status', '!=', 'TIDAK_AKTIF')
            ->orderBy('name')
            ->get();

        $existingGuideIds = GuidePayroll::where('period_id', $period->id)
            ->pluck('guide_id')
            ->all();

        $added = 0;
        foreach ($guides as $guide) {
            if (in_array($guide->id, $existingGuideIds, true)) {
                continue;
            }

            $payroll = GuidePayroll::create([
                'id' => (string) Str::uuid(),
                'period_id' => $period->id,
                'guide_id' => $guide->id,
                'period_code' => $period->period_code,
                'start_date' => $period->start_date,
                'end_date' => $period->end_date,
                'honor_amount' => 0,
                'payment_status' => 'BELUM_DIBAYAR',
            ]);

            GuidePayrollHistory::create([
                'id' => (string) Str::uuid(),
                'guide_payroll_id' => $payroll->id,
                'period_id' => $period->id,
                'guide_id' => $guide->id,
                'action_type' => 'CREATED',
                'previous_amount' => null,
                'new_amount' => 0,
                'previous_status' => null,
                'new_status' => 'BELUM_DIBAYAR',
                'note' => "Catatan gaji mingguan periode {$period->period_code} dibuat.",
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
            ]);

            $added++;
        }

        return $added;
    }

    public function updateAmount(string $payrollId, array $data, ?Admin $admin = null): GuidePayroll
    {
        return DB::transaction(function () use ($payrollId, $data, $admin) {
            $payroll = GuidePayroll::lockForUpdate()->findOrFail($payrollId);
            $newAmount = (int) $data['honor_amount'];
            $isCorrection = !empty($data['is_correction']);

            if ($newAmount < 0) {
                throw new InvalidArgumentException('Nominal honor tidak boleh bernilai negatif.');
            }

            if ($payroll->payment_status === 'SUDAH_DIBAYAR' && !$isCorrection) {
                throw new InvalidArgumentException('Honor yang sudah berstatus SUDAH_DIBAYAR tidak dapat diubah langsung. Gunakan mekanisme Koreksi dengan alasan tercatat.');
            }

            $previousAmount = (int) $payroll->honor_amount;
            $previousStatus = $payroll->payment_status;
            $notes = array_key_exists('notes', $data) ? $data['notes'] : $payroll->notes;

            if ($isCorrection) {
                $reason = trim((string) ($data['correction_reason'] ?? $notes ?? ''));
                if ($reason === '') {
                    throw new InvalidArgumentException('Alasan koreksi wajib diisi.');
                }
                $payroll->honor_amount = $newAmount;
                $payroll->notes = $notes;
                $payroll->save();

                app(ExpenseService::class)->syncFromGuidePayroll($payroll, $admin, "Koreksi nominal honor: {$reason}");

                GuidePayrollHistory::create([
                    'id' => (string) Str::uuid(),
                    'guide_payroll_id' => $payroll->id,
                    'period_id' => $payroll->period_id,
                    'guide_id' => $payroll->guide_id,
                    'action_type' => 'CORRECTION',
                    'previous_amount' => $previousAmount,
                    'new_amount' => $newAmount,
                    'previous_status' => $previousStatus,
                    'new_status' => $payroll->payment_status,
                    'payment_date' => $payroll->payment_date,
                    'payment_method' => $payroll->payment_method,
                    'note' => "Koreksi nominal: {$reason}",
                    'admin_id' => $admin?->id,
                    'admin_name' => $admin?->name ?? 'Admin',
                ]);
            } else {
                $payroll->honor_amount = $newAmount;
                $payroll->notes = $notes;
                $payroll->save();

                if ($previousAmount !== $newAmount || !empty($data['notes'])) {
                    GuidePayrollHistory::create([
                        'id' => (string) Str::uuid(),
                        'guide_payroll_id' => $payroll->id,
                        'period_id' => $payroll->period_id,
                        'guide_id' => $payroll->guide_id,
                        'action_type' => 'AMOUNT_UPDATED',
                        'previous_amount' => $previousAmount,
                        'new_amount' => $newAmount,
                        'previous_status' => $previousStatus,
                        'new_status' => $payroll->payment_status,
                        'note' => !empty($data['notes'])
                            ? $data['notes']
                            : 'Penyesuaian nominal honor mingguan.',
                        'admin_id' => $admin?->id,
                        'admin_name' => $admin?->name ?? 'Admin',
                    ]);
                }
            }

            return $payroll->load(['guide', 'period', 'histories']);
        });
    }

    public function confirmPayment(string $payrollId, array $data, ?Admin $admin = null): GuidePayroll
    {
        return DB::transaction(function () use ($payrollId, $data, $admin) {
            $payroll = GuidePayroll::lockForUpdate()->findOrFail($payrollId);

            if ($payroll->payment_status === 'SUDAH_DIBAYAR') {
                throw new InvalidArgumentException('Honor pemandu pada periode ini sudah berstatus SUDAH_DIBAYAR.');
            }

            $previousAmount = (int) $payroll->honor_amount;
            $effectiveAmount = array_key_exists('honor_amount', $data) && $data['honor_amount'] !== null
                ? (int) $data['honor_amount']
                : $previousAmount;

            if ($effectiveAmount <= 0) {
                throw new InvalidArgumentException('Nominal honor harus lebih besar dari Rp 0 sebelum menandai pembayaran sebagai SUDAH_DIBAYAR.');
            }

            $paidAt = now();
            $paymentDate = $data['payment_date'] ?? $paidAt->toDateString();
            $paymentMethod = strtoupper((string) ($data['payment_method'] ?? 'TUNAI'));
            $notes = $data['notes'] ?? $payroll->notes;

            $payroll->honor_amount = $effectiveAmount;
            $payroll->payment_status = 'SUDAH_DIBAYAR';
            $payroll->payment_date = $paymentDate;
            $payroll->payment_method = $paymentMethod;
            $payroll->paid_at = $paidAt;
            $payroll->confirmed_by = $admin?->id;
            $payroll->confirmed_by_name = $admin?->name ?? 'Admin';
            $payroll->notes = $notes;
            $payroll->save();

            GuidePayrollHistory::create([
                'id' => (string) Str::uuid(),
                'guide_payroll_id' => $payroll->id,
                'period_id' => $payroll->period_id,
                'guide_id' => $payroll->guide_id,
                'action_type' => 'PAYMENT_CONFIRMED',
                'previous_amount' => $previousAmount,
                'new_amount' => $effectiveAmount,
                'previous_status' => 'BELUM_DIBAYAR',
                'new_status' => 'SUDAH_DIBAYAR',
                'payment_date' => $paymentDate,
                'payment_method' => $paymentMethod,
                'note' => !empty($notes) ? $notes : 'Pembayaran honor mingguan dikonfirmasi.',
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
            ]);

            app(ExpenseService::class)->syncFromGuidePayroll($payroll, $admin);

            return $payroll->load(['guide', 'period', 'histories']);
        });
    }

    public function getGuideHistory(string $guideId): array
    {
        $guide = Guide::findOrFail($guideId);
        $payrolls = GuidePayroll::with(['period', 'histories'])
            ->where('guide_id', $guide->id)
            ->orderBy('start_date', 'desc')
            ->get();

        return [
            'guide' => $guide->toArray(),
            'summary' => [
                'periods_count' => $payrolls->count(),
                'total_honor' => (int) $payrolls->sum('honor_amount'),
                'total_paid' => (int) $payrolls->where('payment_status', 'SUDAH_DIBAYAR')->sum('honor_amount'),
                'total_unpaid' => (int) $payrolls->where('payment_status', 'BELUM_DIBAYAR')->sum('honor_amount'),
            ],
            'payrolls' => $payrolls->toArray(),
        ];
    }
}
