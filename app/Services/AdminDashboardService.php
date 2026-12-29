<?php

namespace App\Services;

use App\Models\ChangeRequest;
use App\Models\Group;
use App\Models\Guide;
use App\Models\NotificationLog;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;

class AdminDashboardService
{
    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected WhatsAppService $whatsApp
    ) {}

    public function getStats(): array
    {
        $this->slotCapacity->releaseExpiredHolds();

        $today = now()->toDateString();
        $monthStart = now()->startOfMonth();
        $monthEnd = now()->endOfMonth();

        $totalReservations = Reservation::count();
        $totalParticipants = Reservation::whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
            ->sum('participant_count');
        $confirmedReservations = Reservation::where('reservation_status', 'TERKONFIRMASI')->count();

        $pendingOnlineCount = Payment::whereNotIn('payment_method', ['ONSITE', 'COD'])
            ->whereIn('payment_status', ['PENDING', 'UNPAID', 'WAITING_VERIFICATION'])
            ->count();
        $pendingCodCount = Payment::whereIn('payment_method', ['ONSITE', 'COD'])
            ->whereIn('payment_status', ['PENDING', 'UNPAID'])
            ->count();
        $pendingPayments = $pendingOnlineCount + $pendingCodCount;

        $waitingVerificationCount = Payment::where('payment_status', 'WAITING_VERIFICATION')->count();
        $rejectedPaymentsCount = Payment::where('payment_status', 'REJECTED')->count();

        $paidOnlineCount = Payment::whereNotIn('payment_method', ['ONSITE', 'COD'])
            ->where('payment_status', 'PAID')
            ->count();
        $failedPaymentsCount = Payment::whereIn('payment_status', ['FAILED', 'CANCELLED', 'EXPIRED', 'REJECTED'])->count();
        $codReservationsCount = Payment::whereIn('payment_method', ['ONSITE', 'COD'])->count();
        $lateConflictCount = Reservation::where('late_payment_conflict', true)->count();

        $todayReservations = Reservation::whereDate('created_at', $today)->count();
        $todayParticipants = Reservation::whereDate('created_at', $today)
            ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
            ->sum('participant_count');

        $activeGroups = Group::where('status', '!=', 'SELESAI')->count();
        $availableGuides = Guide::where('status', 'TERSEDIA')->count();
        $totalGuides = Guide::count();

        // Count revenue from verified PAID transactions (and partial if any amount_paid > 0)
        $totalRevenue = Payment::where('payment_status', 'PAID')->sum('amount_paid');
        $thisMonthRevenue = Payment::where('payment_status', 'PAID')
            ->whereRaw('COALESCE(paid_at, created_at) BETWEEN ? AND ?', [
                $monthStart->toDateTimeString(),
                $monthEnd->toDateTimeString(),
            ])
            ->sum('amount_paid');

        $pendingChangeRequests = ChangeRequest::where('status', 'PENDING')->count();

        // WhatsApp delivery statistics
        $whatsappSentCount = NotificationLog::where('delivery_status', 'SENT')->count();
        $whatsappMockCount = NotificationLog::where('delivery_status', 'MOCK_SENT')->count();
        $whatsappFailedCount = NotificationLog::where('delivery_status', 'FAILED')->count();

        // Today's schedule sessions with actual capacity
        $todaySchedules = Schedule::where('date', $today)
            ->orderBy('time')
            ->get()
            ->map(function (Schedule $s) {
                $metrics = $this->slotCapacity->getScheduleMetrics($s);
                $metrics['schedule_status'] = $metrics['status'];
                $metrics['status'] = $metrics['availability'];
                return $metrics;
            });

        // Recent reservations with transaction + WhatsApp status
        $recentReservations = Reservation::with(['schedule', 'payment', 'latestTransaction', 'notificationLogs'])
            ->orderBy('created_at', 'desc')
            ->limit(8)
            ->get();

        // Recent payment transactions for admin detail table
        $recentTransactions = PaymentTransaction::with(['reservation.schedule', 'reservation.notificationLogs'])
            ->orderBy('created_at', 'desc')
            ->limit(10)
            ->get();

        return [
            'total_reservations' => $totalReservations,
            'total_participants' => (int) $totalParticipants,
            'confirmed_reservations' => $confirmedReservations,
            'pending_payments' => $pendingPayments,
            'pending_online_count' => $pendingOnlineCount,
            'pending_cod_count' => $pendingCodCount,
            'paid_online_count' => $paidOnlineCount,
            'waiting_verification_count' => $waitingVerificationCount,
            'rejected_payments_count' => $rejectedPaymentsCount,
            'failed_payments_count' => $failedPaymentsCount,
            'cod_reservations_count' => $codReservationsCount,
            'late_conflict_count' => $lateConflictCount,
            'today_reservations' => $todayReservations,
            'today_participants' => (int) $todayParticipants,
            'today_daily_booked' => $this->slotCapacity->getDailyBookedParticipants($today),
            'active_groups' => $activeGroups,
            'available_guides' => $availableGuides,
            'total_guides' => $totalGuides,
            'total_revenue' => (int) $totalRevenue,
            'this_month_revenue' => (int) $thisMonthRevenue,
            'pending_change_requests' => $pendingChangeRequests,
            'whatsapp_mode' => $this->whatsApp->isCloudConfigured() ? 'cloud' : 'mock',
            'whatsapp_sent_count' => $whatsappSentCount,
            'whatsapp_mock_count' => $whatsappMockCount,
            'whatsapp_failed_count' => $whatsappFailedCount,
            'recent_reservations' => $recentReservations,
            'recent_transactions' => $recentTransactions,
            'today_schedules' => $todaySchedules,
        ];
    }
}
