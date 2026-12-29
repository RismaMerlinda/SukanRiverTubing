<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\ChangeRequestController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\GroupingController;
use App\Http\Controllers\GuideController;
use App\Http\Controllers\GuidePayrollController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\RealtimeController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\ReservationController;
use App\Http\Controllers\ScheduleController;
use App\Http\Controllers\SettingController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Public API Routes
|--------------------------------------------------------------------------
*/
Route::get('/schedules', [ScheduleController::class, 'index']);
Route::get('/schedules/calendar-summary', [ScheduleController::class, 'calendarSummary']);
Route::get('/schedules/{id}', [ScheduleController::class, 'show']);
Route::get('/settings', [SettingController::class, 'index']);
Route::get('/public-summary', [SettingController::class, 'publicSummary']);
Route::post('/reservations', [ReservationController::class, 'create']);
Route::get('/reservations/check', [ReservationController::class, 'check']);
Route::get('/reservations/{code}/ticket', [ReservationController::class, 'downloadTicket']);
Route::get('/reservations/{code}/proof', [PaymentController::class, 'viewCustomerProof']);
Route::post('/change-requests', [ReservationController::class, 'changeRequest']);

// Manual Payment Configuration & Proof Upload
Route::get('/payments/config', [PaymentController::class, 'config']);
Route::post('/payments/select-method', [PaymentController::class, 'selectMethod']);
Route::post('/payments/upload-proof', [PaymentController::class, 'uploadProof']);

// Real-Time SSE & Polling Fallback
Route::get('/realtime/stream', [RealtimeController::class, 'stream']);
Route::get('/realtime/events', [RealtimeController::class, 'events']);

// Public admin login
Route::post('/admin/login', [AuthController::class, 'login']);

/*
|--------------------------------------------------------------------------
| Protected Admin Routes (JWT Middleware)
|--------------------------------------------------------------------------
*/
Route::middleware('jwt.admin')->prefix('admin')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/stats', [DashboardController::class, 'stats']);

    // Reservations
    Route::get('/reservations', [ReservationController::class, 'index']);
    Route::patch('/reservations/{id}/status', [ReservationController::class, 'updateStatus']);
    Route::patch('/reservations/{id}/grouping', [ReservationController::class, 'updateGroupingStatus']);

    // Schedules & Automatic Schedule Generator
    Route::get('/schedules', [ScheduleController::class, 'index']);
    Route::get('/schedules/manage', [ScheduleController::class, 'adminIndex']);
    Route::get('/schedules/config', [ScheduleController::class, 'getOperationalConfig']);
    Route::post('/schedules/config', [ScheduleController::class, 'saveOperationalConfig']);
    Route::get('/schedules/calendar-summary', [ScheduleController::class, 'calendarSummary']);
    Route::post('/schedules/preview', [ScheduleController::class, 'previewGenerate']);
    Route::post('/schedules/generate', [ScheduleController::class, 'generate']);
    Route::patch('/schedules/bulk-update', [ScheduleController::class, 'bulkUpdate']);
    Route::post('/schedules/bulk-delete', [ScheduleController::class, 'bulkDelete']);
    Route::get('/schedule-templates', [ScheduleController::class, 'templates']);
    Route::post('/schedule-templates', [ScheduleController::class, 'storeTemplate']);
    Route::delete('/schedule-templates/{id}', [ScheduleController::class, 'deleteTemplate']);
    Route::post('/schedule-templates/{id}/extend', [ScheduleController::class, 'extendFromTemplate']);
    Route::get('/schedules/{id}', [ScheduleController::class, 'show']);
    Route::post('/schedules', [ScheduleController::class, 'store']);
    Route::put('/schedules/{id}', [ScheduleController::class, 'update']);
    Route::delete('/schedules/{id}', [ScheduleController::class, 'destroy']);

    // Groups & Grouping
    Route::get('/groups', [GroupingController::class, 'index']);
    Route::get('/groups/recommendations', [GroupingController::class, 'recommendations']);
    Route::post('/groups/apply-recommendation', [GroupingController::class, 'applyRecommendation']);
    Route::post('/groups', [GroupingController::class, 'store']);
    Route::post('/groups/member', [GroupingController::class, 'addMember']);
    Route::delete('/groups/{id}/member/{reservationId}', [GroupingController::class, 'removeMember']);
    Route::patch('/groups/{id}/status', [GroupingController::class, 'updateStatus']);
    Route::post('/groups/{id}/confirm', [GroupingController::class, 'confirm']);
    Route::delete('/groups/{id}', [GroupingController::class, 'dissolve']);

    // Guides
    Route::get('/guides', [GuideController::class, 'index']);
    Route::post('/guides', [GuideController::class, 'store']);
    Route::put('/guides/{id}', [GuideController::class, 'update']);
    Route::delete('/guides/{id}', [GuideController::class, 'destroy']);

    // Guide Assignments & Honor
    Route::post('/assignments', [GuideController::class, 'assign']);
    Route::get('/assignments/honors', [GuideController::class, 'honorList']);
    Route::patch('/assignments/{id}/honor-payment', [GuideController::class, 'updateHonorPayment']);

    // Weekly Guide Payroll (Penggajian Mingguan Pemandu)
    Route::get('/payrolls', [GuidePayrollController::class, 'index']);
    Route::post('/payrolls/periods', [GuidePayrollController::class, 'createPeriod']);
    Route::patch('/payrolls/periods/{periodId}', [GuidePayrollController::class, 'updatePeriod']);
    Route::post('/payrolls/periods/{periodId}/sync-guides', [GuidePayrollController::class, 'syncGuides']);
    Route::patch('/payrolls/{id}/amount', [GuidePayrollController::class, 'updateAmount']);
    Route::post('/payrolls/{id}/pay', [GuidePayrollController::class, 'confirmPayment']);
    Route::get('/payrolls/guide/{guideId}/history', [GuidePayrollController::class, 'guideHistory']);

    // Pengeluaran Operasional (Expenses & Categories)
    Route::get('/expense-categories', [ExpenseController::class, 'categories']);
    Route::post('/expense-categories', [ExpenseController::class, 'storeCategory']);
    Route::put('/expense-categories/{id}', [ExpenseController::class, 'updateCategory']);
    Route::get('/expenses', [ExpenseController::class, 'index']);
    Route::get('/expenses/{id}', [ExpenseController::class, 'show']);
    Route::get('/expenses/{id}/proof', [ExpenseController::class, 'viewProof']);
    Route::post('/expenses', [ExpenseController::class, 'store']);
    Route::post('/expenses/{id}', [ExpenseController::class, 'update']);
    Route::put('/expenses/{id}', [ExpenseController::class, 'update']);
    Route::post('/expenses/{id}/cancel', [ExpenseController::class, 'cancel']);

    // Laporan Rekapitulasi Keuangan & Ekspor Excel/PDF
    Route::get('/reports/financial', [ReportController::class, 'financial']);
    Route::get('/reports/export/excel', [ReportController::class, 'exportExcel']);
    Route::get('/reports/export/pdf', [ReportController::class, 'exportPdf']);

    // Payments, Manual Verification, COD Verification & WhatsApp Retry
    Route::get('/payments', [PaymentController::class, 'index']);
    Route::get('/payments/{id}', [PaymentController::class, 'show']);
    Route::get('/payments/{id}/proof', [PaymentController::class, 'viewAdminProof']);
    Route::post('/payments/{id}/approve', [PaymentController::class, 'approve']);
    Route::post('/payments/{id}/reject', [PaymentController::class, 'reject']);
    Route::get('/transactions', [PaymentController::class, 'transactions']);
    Route::post('/payments/{id}/record', [PaymentController::class, 'record']);
    Route::post('/payments/{id}/verify-cod', [PaymentController::class, 'verifyCod']);
    Route::post('/notifications/{id}/retry', [PaymentController::class, 'retryNotification']);

    // Change Requests
    Route::get('/change-requests', [ChangeRequestController::class, 'index']);
    Route::patch('/change-requests/{id}', [ChangeRequestController::class, 'update']);

    // Settings
    Route::get('/settings', [SettingController::class, 'index']);
    Route::post('/settings', [SettingController::class, 'update']);
});
