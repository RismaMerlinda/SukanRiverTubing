<?php

namespace App\Http\Controllers;

use App\Services\FinancialReportExcelService;
use App\Services\FinancialReportPdfService;
use App\Services\FinancialReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ReportController extends Controller
{
    public function __construct(
        protected FinancialReportService $reportService,
        protected FinancialReportExcelService $excelService,
        protected FinancialReportPdfService $pdfService
    ) {}

    public function financial(Request $request): JsonResponse
    {
        $filters = $request->only(['period_type', 'date', 'month', 'year', 'start_date', 'end_date']);

        return response()->json([
            'success' => true,
            'data' => $this->reportService->getReport($filters),
        ]);
    }

    public function exportExcel(Request $request): Response
    {
        $filters = $request->only(['period_type', 'date', 'month', 'year', 'start_date', 'end_date']);
        return $this->excelService->download($filters);
    }

    public function exportPdf(Request $request): Response
    {
        $filters = $request->only(['period_type', 'date', 'month', 'year', 'start_date', 'end_date']);
        $admin = $request->attributes->get('admin');
        return $this->pdfService->download($filters, $admin);
    }
}
