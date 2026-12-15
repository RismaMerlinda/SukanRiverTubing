<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\ChangeRequestController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\GroupingController;
use App\Http\Controllers\GuideController;
use App\Http\Controllers\MidtransController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\RealtimeController;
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
Route::post('/reservations/{code}/verify-payment', [MidtransController::class, 'verifyByReservationCode']);
Route::post('/change-requests', [ReservationController::class, 'changeRequest']);

// Midtrans Public Config, Core API Charge & Webhook Notification
Route::get('/payments/midtrans/config', [MidtransController::class, 'config']);
Route::post('/payments/midtrans/charge', [MidtransController::class, 'charge']);
Route::post('/payments/midtrans/notification', [MidtransController::class, 'notification']);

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

    // Schedules
    Route::get('/schedules', [ScheduleController::class, 'index']);
    Route::get('/schedules/calendar-summary', [ScheduleController::class, 'calendarSummary']);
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

    // Payments, Midtrans Transactions, COD Verification & WhatsApp Retry
    Route::get('/payments', [PaymentController::class, 'index']);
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
