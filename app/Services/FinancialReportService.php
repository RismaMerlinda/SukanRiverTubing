<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Group;
use App\Models\Payment;
use App\Models\Reservation;
use App\Models\Setting;
use Carbon\Carbon;
use Carbon\CarbonPeriod;

class FinancialReportService
{
    public function resolvePeriod(array $filters): array
    {
        $type = strtolower((string) ($filters['period_type'] ?? 'monthly'));
        $now = Carbon::now('Asia/Jakarta');

        switch ($type) {
            case 'daily':
                $date = !empty($filters['date'])
                    ? Carbon::parse($filters['date'], 'Asia/Jakarta')
                    : $now->copy();
                $start = $date->copy()->startOfDay();
                $end = $date->copy()->endOfDay();
                $label = 'Harian — ' . $start->locale('id')->translatedFormat('d F Y');
                break;

            case 'weekly':
                if (!empty($filters['start_date']) && !empty($filters['end_date'])) {
                    $start = Carbon::parse($filters['start_date'], 'Asia/Jakarta')->startOfDay();
                    $end = Carbon::parse($filters['end_date'], 'Asia/Jakarta')->endOfDay();
                } else {
                    $anchor = !empty($filters['date'])
                        ? Carbon::parse($filters['date'], 'Asia/Jakarta')
                        : $now->copy();
                    $start = $anchor->copy()->startOfWeek(Carbon::MONDAY)->startOfDay();
                    $end = $anchor->copy()->endOfWeek(Carbon::SUNDAY)->endOfDay();
                }
                $label = 'Mingguan — ' . $start->format('d/m/Y') . ' s.d. ' . $end->format('d/m/Y');
                break;

            case 'yearly':
                $year = (int) ($filters['year'] ?? $now->year);
                $start = Carbon::create($year, 1, 1, 0, 0, 0, 'Asia/Jakarta')->startOfDay();
                $end = Carbon::create($year, 12, 31, 23, 59, 59, 'Asia/Jakarta')->endOfDay();
                $label = "Tahunan — Tahun {$year}";
                break;

            case 'custom':
                $startStr = $filters['start_date'] ?? $now->copy()->startOfMonth()->toDateString();
                $endStr = $filters['end_date'] ?? $now->toDateString();
                $start = Carbon::parse($startStr, 'Asia/Jakarta')->startOfDay();
                $end = Carbon::parse($endStr, 'Asia/Jakarta')->endOfDay();
                if ($end->lt($start)) {
                    [$start, $end] = [$end->copy()->startOfDay(), $start->copy()->endOfDay()];
                }
                $label = 'Periode Kustom — ' . $start->format('d/m/Y') . ' s.d. ' . $end->format('d/m/Y');
                break;

            case 'monthly':
            default:
                $type = 'monthly';
                $monthStr = !empty($filters['month']) ? (string) $filters['month'] : $now->format('Y-m');
                $anchor = Carbon::createFromFormat('Y-m', substr($monthStr, 0, 7), 'Asia/Jakarta');
                $start = $anchor->copy()->startOfMonth()->startOfDay();
                $end = $anchor->copy()->endOfMonth()->endOfDay();
                $label = 'Bulanan — ' . $start->locale('id')->translatedFormat('F Y');
                break;
        }

        return [
            'period_type' => $type,
            'start_date' => $start->toDateString(),
            'end_date' => $end->toDateString(),
            'start_datetime' => $start->toDateTimeString(),
            'end_datetime' => $end->toDateTimeString(),
            'label' => $label,
        ];
    }

    public function getReport(array $filters = []): array
    {
        $period = $this->resolvePeriod($filters);
        $startDate = $period['start_date'];
        $endDate = $period['end_date'];

        // 1. Confirmed & received payments ONLY (exclude unpaid/pending/waiting/rejected/failed/expired/cancelled)
        $payments = Payment::with(['reservation.schedule', 'histories'])
            ->where('payment_status', 'PAID')
            ->get()
            ->filter(function (Payment $p) use ($startDate, $endDate) {
                $resStatus = $p->reservation?->reservation_status;
                if (in_array($resStatus, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                    return false;
                }
                $receiptDt = $p->paid_at ?? $p->verified_at ?? $p->updated_at ?? $p->created_at;
                $receiptDate = $receiptDt ? Carbon::parse($receiptDt)->timezone('Asia/Jakarta')->toDateString() : null;
                if (!$receiptDate) {
                    return false;
                }
                return $receiptDate >= $startDate && $receiptDate <= $endDate;
            })
            ->sortBy(function (Payment $p) {
                $dt = $p->paid_at ?? $p->verified_at ?? $p->updated_at ?? $p->created_at;
                return $dt ? Carbon::parse($dt)->format('Y-m-d H:i:s') : '';
            })
            ->values();

        $incomeRows = [];
        $totalIncome = 0;
        $totalRefunds = 0;

        foreach ($payments as $idx => $payment) {
            $res = $payment->reservation;
            $receiptDt = $payment->paid_at ?? $payment->verified_at ?? $payment->updated_at ?? $payment->created_at;
            $receivedDate = $receiptDt
                ? Carbon::parse($receiptDt)->timezone('Asia/Jakarta')->toDateString()
                : $startDate;

            $historyRefunds = (int) $payment->histories->where('type', 'REFUND')->sum('amount');
            $refund = max((int) ($payment->refund_amount ?? 0), $historyRefunds);
            $grossPaid = (int) $payment->amount_paid;
            $netReceived = max(0, $grossPaid - $refund);

            $totalIncome += $netReceived;
            $totalRefunds += $refund;

            $incomeRows[] = [
                'no' => $idx + 1,
                'id' => $payment->id,
                'received_date' => $receivedDate,
                'reservation_code' => $res?->reservation_code ?? $payment->order_id ?? '-',
                'customer_name' => $res?->name ?? '-',
                'participant_count' => (int) ($res?->participant_count ?? 0),
                'payment_method' => $this->formatMethodLabel($payment->payment_method),
                'payment_method_code' => $payment->payment_method,
                'gross_amount' => $grossPaid,
                'refund_amount' => $refund,
                'amount' => $netReceived,
                'payment_status' => 'LUNAS (TERKONFIRMASI)',
            ];
        }

        // 2. Actual paid operational expenses ONLY (guide payroll already synced uniquely by guide_payroll_id)
        $expenses = Expense::with('category')
            ->where('status', 'PAID')
            ->whereBetween('expense_date', [$startDate, $endDate])
            ->orderBy('expense_date', 'asc')
            ->orderBy('created_at', 'asc')
            ->get();

        $expenseRows = [];
        $totalExpense = 0;
        $categoryTotalsMap = [];

        $categories = ExpenseCategory::orderBy('sort_order')->orderBy('name')->get();
        foreach ($categories as $cat) {
            $categoryTotalsMap[$cat->id] = [
                'category_id' => $cat->id,
                'code' => $cat->code,
                'name' => $cat->name,
                'sort_order' => (int) $cat->sort_order,
                'transaction_count' => 0,
                'total_amount' => 0,
            ];
        }

        foreach ($expenses as $idx => $exp) {
            $amount = (int) $exp->amount;
            $totalExpense += $amount;

            $catId = $exp->category_id;
            if (!isset($categoryTotalsMap[$catId])) {
                $categoryTotalsMap[$catId] = [
                    'category_id' => $catId,
                    'code' => $exp->category?->code ?? 'LAINNYA',
                    'name' => $exp->category?->name ?? 'Lainnya',
                    'sort_order' => 999,
                    'transaction_count' => 0,
                    'total_amount' => 0,
                ];
            }
            $categoryTotalsMap[$catId]['transaction_count']++;
            $categoryTotalsMap[$catId]['total_amount'] += $amount;

            $expenseRows[] = [
                'no' => $idx + 1,
                'id' => $exp->id,
                'expense_date' => $exp->expense_date,
                'transaction_number' => $exp->transaction_number,
                'category_id' => $catId,
                'category_code' => $exp->category?->code ?? 'LAINNYA',
                'category_name' => $exp->category?->name ?? 'Lainnya',
                'title' => $exp->title,
                'description' => $exp->description ?: ($exp->recipient_name ? "Penerima: {$exp->recipient_name}" : '-'),
                'payment_method' => $this->formatMethodLabel($exp->payment_method),
                'amount' => $amount,
            ];
        }

        $categorySummary = array_values(array_map(function ($item) use ($totalExpense) {
            $item['percentage'] = $totalExpense > 0
                ? round(($item['total_amount'] / $totalExpense) * 100, 1)
                : 0.0;
            return $item;
        }, $categoryTotalsMap));
        usort($categorySummary, fn ($a, $b) => $a['sort_order'] <=> $b['sort_order']);

        $netProfit = $totalIncome - $totalExpense;

        // 3. Operational support statistics within period (by reservation schedule date or creation)
        $periodReservations = Reservation::with('schedule')
            ->whereHas('schedule', fn ($q) => $q->whereBetween('date', [$startDate, $endDate]))
            ->get();

        $activePeriodRes = $periodReservations->filter(
            fn (Reservation $r) => !in_array($r->reservation_status, SlotCapacityService::INACTIVE_RESERVATION_STATUSES, true)
        );
        $confirmedPeriodRes = $periodReservations->whereIn('reservation_status', ['TERKONFIRMASI', 'SELESAI']);
        $completedGroups = Group::where('status', 'SELESAI')
            ->whereHas('schedule', fn ($q) => $q->whereBetween('date', [$startDate, $endDate]))
            ->count();

        // 4. Supporting comparison chart series (daily or monthly buckets depending on span)
        $chartSeries = $this->buildComparisonSeries($period['period_type'], $startDate, $endDate, $incomeRows, $expenseRows);

        return [
            'business' => [
                'name' => 'SUKAN RIVER TUBING',
                'location' => Setting::get('location', 'Desa Panembangan, Kec. Cilongok, Kab. Banyumas'),
                'whatsapp' => Setting::get('whatsapp', '081234567890'),
            ],
            'period' => $period,
            'generated_at' => Carbon::now('Asia/Jakarta')->format('d/m/Y H:i') . ' WIB',
            'summary' => [
                'total_income' => $totalIncome,
                'total_refunds' => $totalRefunds,
                'total_expense' => $totalExpense,
                'net_profit' => $netProfit,
                'income_count' => count($incomeRows),
                'expense_count' => count($expenseRows),
            ],
            'operational' => [
                'total_reservations' => $periodReservations->count(),
                'confirmed_reservations' => $confirmedPeriodRes->count(),
                'total_participants' => (int) $activePeriodRes->sum('participant_count'),
                'completed_groups' => $completedGroups,
                'paid_participants' => (int) collect($incomeRows)->sum('participant_count'),
            ],
            'income_rows' => $incomeRows,
            'expense_rows' => $expenseRows,
            'category_summary' => $categorySummary,
            'chart_series' => $chartSeries,
        ];
    }

    protected function buildComparisonSeries(string $periodType, string $startDate, string $endDate, array $incomeRows, array $expenseRows): array
    {
        $buckets = [];

        if ($periodType === 'yearly' || Carbon::parse($startDate)->diffInDays(Carbon::parse($endDate)) > 45) {
            $cursor = Carbon::parse($startDate)->startOfMonth();
            $limit = Carbon::parse($endDate)->startOfMonth();
            while ($cursor->lte($limit)) {
                $key = $cursor->format('Y-m');
                $buckets[$key] = [
                    'key' => $key,
                    'label' => $cursor->locale('id')->translatedFormat('M Y'),
                    'income' => 0,
                    'expense' => 0,
                ];
                $cursor->addMonth();
            }

            foreach ($incomeRows as $r) {
                $k = substr($r['received_date'], 0, 7);
                if (isset($buckets[$k])) {
                    $buckets[$k]['income'] += $r['amount'];
                }
            }
            foreach ($expenseRows as $e) {
                $k = substr($e['expense_date'], 0, 7);
                if (isset($buckets[$k])) {
                    $buckets[$k]['expense'] += $e['amount'];
                }
            }
        } else {
            $period = CarbonPeriod::create($startDate, $endDate);
            foreach ($period as $d) {
                $k = $d->format('Y-m-d');
                $buckets[$k] = [
                    'key' => $k,
                    'label' => $d->format('d/m'),
                    'income' => 0,
                    'expense' => 0,
                ];
            }

            foreach ($incomeRows as $r) {
                $k = $r['received_date'];
                if (isset($buckets[$k])) {
                    $buckets[$k]['income'] += $r['amount'];
                }
            }
            foreach ($expenseRows as $e) {
                $k = $e['expense_date'];
                if (isset($buckets[$k])) {
                    $buckets[$k]['expense'] += $e['amount'];
                }
            }
        }

        return array_values($buckets);
    }

    protected function formatMethodLabel(?string $method): string
    {
        return match (strtoupper((string) $method)) {
            'QRIS' => 'QRIS',
            'BCA_TRANSFER' => 'Transfer Bank BCA',
            'FULL_PAYMENT' => 'Transfer Manual',
            'ONSITE', 'COD' => 'Bayar di Lokasi (Tunai)',
            'TUNAI' => 'Tunai (Kas Basecamp)',
            'TRANSFER_BCA' => 'Transfer Bank BCA',
            'TRANSFER_BANK' => 'Transfer Bank',
            'E_WALLET' => 'E-Wallet',
            default => $method ?: '-',
        };
    }
}
