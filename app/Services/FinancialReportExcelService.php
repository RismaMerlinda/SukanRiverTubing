<?php

namespace App\Services;

use Symfony\Component\HttpFoundation\Response;

class FinancialReportExcelService
{
    public function __construct(
        protected FinancialReportService $reportService
    ) {}

    public function download(array $filters = []): Response
    {
        $report = $this->reportService->getReport($filters);
        $binary = $this->buildWorkbookBinary($report);

        $start = $report['period']['start_date'];
        $end = $report['period']['end_date'];
        $filename = "Laporan_Keuangan_Sukan_River_Tubing_{$start}_sd_{$end}.xlsx";

        return response($binary, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
        ]);
    }

    public function buildWorkbookBinary(array $report): string
    {
        $xlsx = new SimpleXlsxWriter();

        $incomeRows = $report['income_rows'];
        $expenseRows = $report['expense_rows'];
        $catSummary = $report['category_summary'];
        $period = $report['period'];
        $summary = $report['summary'];

        $incomeHeaderRow = 4;
        $incomeStart = 5;
        $incomeLast = $incomeStart + max(1, count($incomeRows)) - 1;
        $incomeTotalRow = $incomeLast + 1;

        $expHeaderRow = 4;
        $expStart = 5;
        $expLast = $expStart + max(1, count($expenseRows)) - 1;
        $expTotalRow = $expLast + 1;

        $catStart = 5;
        $catLast = $catStart + max(1, count($catSummary)) - 1;
        $catTotalRow = $catLast + 1;

        // =========================================================================
        // SHEET 1: RINGKASAN KEUANGAN
        // =========================================================================
        $sheet1Rows = [
            ['height' => 28, 'cells' => [
                ['t' => 'SUKAN RIVER TUBING — LAPORAN REKAPITULASI KEUANGAN OPERASIONAL', 's' => 1],
                ['t' => '', 's' => 1],
                ['t' => '', 's' => 1],
            ]],
            ['height' => 20, 'cells' => [
                ['t' => "Periode: {$period['label']} ({$period['start_date']} s.d. {$period['end_date']}) | Dicetak: {$report['generated_at']}", 's' => 2],
                ['t' => '', 's' => 2],
                ['t' => '', 's' => 2],
            ]],
            ['height' => 10, 'cells' => []],
            ['height' => 24, 'cells' => [
                ['t' => 'Komponen Rekapitulasi Keuangan', 's' => 3],
                ['t' => 'Nominal (Rp)', 's' => 3],
                ['t' => 'Keterangan Sumber Data', 's' => 3],
            ]],
            ['height' => 22, 'cells' => [
                ['t' => 'Total Pemasukan Tiket (Terkonfirmasi & Lunas)', 's' => 8],
                ['f' => "'Rincian Pemasukan'!G{$incomeTotalRow}", 'v' => $summary['total_income'], 's' => 7],
                ['t' => "{$summary['income_count']} transaksi diterima (dikurangi pengembalian dana jika ada)", 's' => 0],
            ]],
        ];

        foreach ($catSummary as $idx => $cat) {
            $catRowInSheet4 = $catStart + $idx;
            $sheet1Rows[] = [
                'height' => 20,
                'cells' => [
                    ['t' => "Pengeluaran: {$cat['name']}", 's' => 0],
                    ['f' => "'Rekap Pengeluaran per Kategori'!D{$catRowInSheet4}", 'v' => $cat['total_amount'], 's' => 5],
                    ['t' => "{$cat['transaction_count']} transaksi realisasi", 's' => 0],
                ],
            ];
        }

        $totalExpenseRowInSheet1 = 6 + count($catSummary); // 1-based Excel row index
        $sheet1Rows[] = [
            'height' => 23,
            'cells' => [
                ['t' => 'Total Keseluruhan Pengeluaran', 's' => 6],
                ['f' => "'Rincian Pengeluaran'!G{$expTotalRow}", 'v' => $summary['total_expense'], 's' => 7],
                ['t' => "{$summary['expense_count']} transaksi pengeluaran aktual", 's' => 6],
            ],
        ];
        $sheet1Rows[] = [
            'height' => 26,
            'cells' => [
                ['t' => 'LABA BERSIH OPERASIONAL (Pemasukan - Pengeluaran)', 's' => 6],
                ['f' => "B5-B{$totalExpenseRowInSheet1}", 'v' => $summary['net_profit'], 's' => 11],
                ['t' => $summary['net_profit'] >= 0 ? 'Surplus operasional bersih periode berjalan' : 'Defisit operasional periode berjalan', 's' => 6],
            ],
        ];

        $xlsx->addSheet('Ringkasan Keuangan', $sheet1Rows, [46, 22, 52], null, 4);

        // =========================================================================
        // SHEET 2: RINCIAN PEMASUKAN
        // =========================================================================
        $sheet2Rows = [
            ['height' => 28, 'cells' => array_merge(
                [['t' => 'RINCIAN PEMASUKAN OPERASIONAL — SUKAN RIVER TUBING', 's' => 1]],
                array_fill(0, 7, ['t' => '', 's' => 1])
            )],
            ['height' => 20, 'cells' => array_merge(
                [['t' => "Periode: {$period['label']} ({$period['start_date']} s.d. {$period['end_date']})", 's' => 2]],
                array_fill(0, 7, ['t' => '', 's' => 2])
            )],
            ['height' => 10, 'cells' => []],
            ['height' => 24, 'cells' => [
                ['t' => 'No.', 's' => 3],
                ['t' => 'Tanggal Penerimaan', 's' => 3],
                ['t' => 'Kode Reservasi', 's' => 3],
                ['t' => 'Nama Pemesan', 's' => 3],
                ['t' => 'Jumlah Peserta', 's' => 3],
                ['t' => 'Metode Pembayaran', 's' => 3],
                ['t' => 'Nominal Pemasukan', 's' => 3],
                ['t' => 'Status Pembayaran', 's' => 3],
            ]],
        ];

        if (empty($incomeRows)) {
            $sheet2Rows[] = [
                'height' => 22,
                'cells' => [
                    ['n' => 0, 's' => 4],
                    ['t' => '-', 's' => 4],
                    ['t' => '-', 's' => 4],
                    ['t' => 'Belum ada pemasukan terkonfirmasi pada periode ini', 's' => 0],
                    ['n' => 0, 's' => 9],
                    ['t' => '-', 's' => 4],
                    ['n' => 0, 's' => 5],
                    ['t' => '-', 's' => 4],
                ],
            ];
        } else {
            foreach ($incomeRows as $r) {
                $sheet2Rows[] = [
                    'height' => 20,
                    'cells' => [
                        ['n' => $r['no'], 's' => 4],
                        ['t' => $r['received_date'], 's' => 4],
                        ['t' => $r['reservation_code'], 's' => 4],
                        ['t' => $r['customer_name'], 's' => 0],
                        ['n' => $r['participant_count'], 's' => 9],
                        ['t' => $r['payment_method'], 's' => 0],
                        ['n' => $r['amount'], 's' => 5],
                        ['t' => $r['payment_status'], 's' => 4],
                    ],
                ];
            }
        }

        $totalParticipants = array_sum(array_column($incomeRows, 'participant_count'));
        $sheet2Rows[] = [
            'height' => 24,
            'cells' => [
                ['t' => 'TOTAL', 's' => 6],
                ['t' => '', 's' => 6],
                ['t' => '', 's' => 6],
                ['t' => count($incomeRows) . ' Transaksi Pemasukan', 's' => 6],
                ['f' => "SUM(E{$incomeStart}:E{$incomeLast})", 'v' => $totalParticipants, 's' => 6],
                ['t' => '', 's' => 6],
                ['f' => "SUM(G{$incomeStart}:G{$incomeLast})", 'v' => $summary['total_income'], 's' => 7],
                ['t' => '', 's' => 6],
            ],
        ];

        $xlsx->addSheet(
            'Rincian Pemasukan',
            $sheet2Rows,
            [7, 20, 20, 28, 16, 24, 22, 24],
            "A{$incomeHeaderRow}:H{$incomeLast}",
            4
        );

        // =========================================================================
        // SHEET 3: RINCIAN PENGELUARAN
        // =========================================================================
        $sheet3Rows = [
            ['height' => 28, 'cells' => array_merge(
                [['t' => 'RINCIAN PENGELUARAN OPERASIONAL — SUKAN RIVER TUBING', 's' => 1]],
                array_fill(0, 6, ['t' => '', 's' => 1])
            )],
            ['height' => 20, 'cells' => array_merge(
                [['t' => "Periode: {$period['label']} ({$period['start_date']} s.d. {$period['end_date']})", 's' => 2]],
                array_fill(0, 6, ['t' => '', 's' => 2])
            )],
            ['height' => 10, 'cells' => []],
            ['height' => 24, 'cells' => [
                ['t' => 'No.', 's' => 3],
                ['t' => 'Tanggal Pengeluaran', 's' => 3],
                ['t' => 'Nomor Transaksi', 's' => 3],
                ['t' => 'Kategori Pengeluaran', 's' => 3],
                ['t' => 'Nama / Keperluan Pengeluaran', 's' => 3],
                ['t' => 'Keterangan', 's' => 3],
                ['t' => 'Nominal Pengeluaran', 's' => 3],
            ]],
        ];

        if (empty($expenseRows)) {
            $sheet3Rows[] = [
                'height' => 22,
                'cells' => [
                    ['n' => 0, 's' => 4],
                    ['t' => '-', 's' => 4],
                    ['t' => '-', 's' => 4],
                    ['t' => '-', 's' => 0],
                    ['t' => 'Belum ada transaksi pengeluaran terealisasi pada periode ini', 's' => 0],
                    ['t' => '-', 's' => 0],
                    ['n' => 0, 's' => 5],
                ],
            ];
        } else {
            foreach ($expenseRows as $e) {
                $sheet3Rows[] = [
                    'height' => 22,
                    'cells' => [
                        ['n' => $e['no'], 's' => 4],
                        ['t' => $e['expense_date'], 's' => 4],
                        ['t' => $e['transaction_number'], 's' => 4],
                        ['t' => $e['category_name'], 's' => 0],
                        ['t' => $e['title'], 's' => 0],
                        ['t' => $e['description'], 's' => 0],
                        ['n' => $e['amount'], 's' => 5],
                    ],
                ];
            }
        }

        $sheet3Rows[] = [
            'height' => 24,
            'cells' => [
                ['t' => 'TOTAL', 's' => 6],
                ['t' => '', 's' => 6],
                ['t' => '', 's' => 6],
                ['t' => '', 's' => 6],
                ['t' => count($expenseRows) . ' Transaksi Pengeluaran', 's' => 6],
                ['t' => '', 's' => 6],
                ['f' => "SUM(G{$expStart}:G{$expLast})", 'v' => $summary['total_expense'], 's' => 7],
            ],
        ];

        $xlsx->addSheet(
            'Rincian Pengeluaran',
            $sheet3Rows,
            [7, 20, 20, 26, 32, 36, 22],
            "A{$expHeaderRow}:G{$expLast}",
            4
        );

        // =========================================================================
        // SHEET 4: REKAP PENGELUARAN PER KATEGORI
        // =========================================================================
        $sheet4Rows = [
            ['height' => 28, 'cells' => array_merge(
                [['t' => 'REKAPITULASI PENGELUARAN PER KATEGORI — SUKAN RIVER TUBING', 's' => 1]],
                array_fill(0, 4, ['t' => '', 's' => 1])
            )],
            ['height' => 20, 'cells' => array_merge(
                [['t' => "Periode: {$period['label']} ({$period['start_date']} s.d. {$period['end_date']})", 's' => 2]],
                array_fill(0, 4, ['t' => '', 's' => 2])
            )],
            ['height' => 10, 'cells' => []],
            ['height' => 24, 'cells' => [
                ['t' => 'No.', 's' => 3],
                ['t' => 'Kode Kategori', 's' => 3],
                ['t' => 'Kategori Pengeluaran', 's' => 3],
                ['t' => 'Total Pengeluaran', 's' => 3],
                ['t' => 'Porsi (%)', 's' => 3],
            ]],
        ];

        foreach ($catSummary as $idx => $cat) {
            $rNum = $catStart + $idx;
            $ratio = $summary['total_expense'] > 0 ? ($cat['total_amount'] / $summary['total_expense']) : 0;
            $sheet4Rows[] = [
                'height' => 21,
                'cells' => [
                    ['n' => $idx + 1, 's' => 4],
                    ['t' => $cat['code'], 's' => 4],
                    ['t' => $cat['name'], 's' => 0],
                    ['f' => "SUMIF('Rincian Pengeluaran'!\$D\${$expStart}:\$D\${$expLast}, C{$rNum}, 'Rincian Pengeluaran'!\$G\${$expStart}:\$G\${$expLast})", 'v' => $cat['total_amount'], 's' => 5],
                    ['f' => "IF(\$D\${$catTotalRow}=0, 0, D{$rNum}/\$D\${$catTotalRow})", 'v' => $ratio, 's' => 10],
                ],
            ];
        }

        $sheet4Rows[] = [
            'height' => 24,
            'cells' => [
                ['t' => 'TOTAL', 's' => 6],
                ['t' => '', 's' => 6],
                ['t' => 'Seluruh Kategori Pengeluaran', 's' => 6],
                ['f' => "SUM(D{$catStart}:D{$catLast})", 'v' => $summary['total_expense'], 's' => 7],
                ['f' => "SUM(E{$catStart}:E{$catLast})", 'v' => $summary['total_expense'] > 0 ? 1 : 0, 's' => 6],
            ],
        ];

        $xlsx->addSheet(
            'Rekap Pengeluaran per Kategori',
            $sheet4Rows,
            [7, 22, 34, 22, 14],
            "A4:E{$catLast}",
            4
        );

        return $xlsx->buildBinary();
    }
}
