<?php

namespace App\Services;

use App\Models\ChangeRequest;
use App\Models\Group;
use App\Models\Guide;
use App\Models\Payment;
use App\Models\Reservation;
use App\Models\Schedule;
use Illuminate\Support\Facades\DB;

class AdminDashboardService
{
    public function getStats(): array
    {
        $today = now()->toDateString();

        $totalReservations = Reservation::count();
        $totalParticipants = Reservation::where('reservation_status', '!=', 'BATAL')->sum('participant_count');
        $confirmedReservations = Reservation::where('reservation_status', 'TERKONFIRMASI')->count();
        $pendingPayments = Reservation::where('reservation_status', 'MENUNGGU_PEMBAYARAN')->count();

        $todayReservations = Reservation::whereDate('created_at', $today)->count();
        $todayParticipants = Reservation::whereDate('created_at', $today)
            ->where('reservation_status', '!=', 'BATAL')
            ->sum('participant_count');

        $activeGroups = Group::where('status', '!=', 'SELESAI')->count();
        $availableGuides = Guide::where('status', 'TERSEDIA')->count();
        $totalGuides = Guide::count();

        $totalRevenue = Payment::sum('amount_paid');
        $thisMonthRevenue = Payment::whereYear('created_at', now()->year)
            ->whereMonth('created_at', now()->month)
            ->sum('amount_paid');

        $pendingChangeRequests = ChangeRequest::where('status', 'PENDING')->count();

        // Today's schedule sessions with capacity 7
        $todaySchedules = Schedule::where('date', $today)
            ->orderBy('time')
            ->get()
            ->map(function ($s) {
                $booked = (int) Reservation::where('schedule_id', $s->id)
                    ->where('reservation_status', '!=', 'BATAL')
                    ->sum('participant_count');
                $capacity = (int) ($s->capacity ?: 7);
                $remaining = max(0, $capacity - $booked);
                $status = ($s->status === 'PENUH' || $remaining <= 0)
                    ? 'PENUH'
                    : ($remaining <= 2 ? 'HAMPIR_PENUH' : 'TERSEDIA');
                return [
                    'id' => $s->id,
                    'time' => substr($s->time, 0, 5),
                    'capacity' => $capacity,
                    'booked' => $booked,
                    'remaining' => $remaining,
                    'status' => $status,
                ];
            });

        // Recent reservations
        $recentReservations = Reservation::with(['schedule', 'payment'])
            ->orderBy('created_at', 'desc')
            ->limit(5)
            ->get();

        return [
            'total_reservations' => $totalReservations,
            'total_participants' => (int) $totalParticipants,
            'confirmed_reservations' => $confirmedReservations,
            'pending_payments' => $pendingPayments,
            'today_reservations' => $todayReservations,
            'today_participants' => (int) $todayParticipants,
            'active_groups' => $activeGroups,
            'available_guides' => $availableGuides,
            'total_guides' => $totalGuides,
            'total_revenue' => (int) $totalRevenue,
            'this_month_revenue' => (int) $thisMonthRevenue,
            'pending_change_requests' => $pendingChangeRequests,
            'recent_reservations' => $recentReservations,
            'today_schedules' => $todaySchedules,
        ];
    }
}
