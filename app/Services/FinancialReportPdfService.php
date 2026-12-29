<?php

namespace App\Services;

use App\Models\Admin;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;

class FinancialReportPdfService
{
    public function __construct(
        protected FinancialReportService $reportService
    ) {}

    public function download(array $filters = [], ?Admin $admin = null): Response
    {
        $report = $this->reportService->getReport($filters);

        $logoPath = public_path('images/logo-sukan.png');
        $logoBase64 = null;
        if (extension_loaded('gd') && file_exists($logoPath)) {
            $logoBase64 = 'data:image/png;base64,' . base64_encode(file_get_contents($logoPath));
        } else {
            // Vector SVG fallback when PHP GD extension is disabled on host
            $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
                . '<circle cx="32" cy="32" r="30" fill="#142c1f" stroke="#247844" stroke-width="3"/>'
                . '<path d="M12 36 Q22 28 32 36 T52 36" fill="none" stroke="#86efac" stroke-width="3.5" stroke-linecap="round"/>'
                . '<path d="M14 44 Q24 37 32 44 T50 44" fill="none" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>'
                . '<text x="32" y="25" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#ffffff">SRT</text>'
                . '</svg>';
            $logoBase64 = 'data:image/svg+xml;base64,' . base64_encode($svg);
        }

        $pdf = Pdf::loadView('reports.financial-report', [
            'report' => $report,
            'logoBase64' => $logoBase64,
            'printedBy' => $admin?->name ?? 'Admin Sukan',
        ])->setPaper('a4', 'portrait');

        $start = $report['period']['start_date'];
        $end = $report['period']['end_date'];
        $filename = "Laporan_Keuangan_Sukan_River_Tubing_{$start}_sd_{$end}.pdf";

        return $pdf->download($filename);
    }
}
