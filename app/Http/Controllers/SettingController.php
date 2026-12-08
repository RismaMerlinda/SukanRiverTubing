<?php

namespace App\Http\Controllers;

use App\Models\Guide;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SettingController extends Controller
{
    public function index(): JsonResponse
    {
        $settings = Setting::all()->pluck('value', 'key')->toArray();

        return response()->json([
            'success' => true,
            'data' => $settings,
        ]);
    }

    public function publicSummary(): JsonResponse
    {
        $settings = Setting::all()->pluck('value', 'key')->toArray();

        $totalReservations = Reservation::whereNotIn('reservation_status', ['BATAL', 'KADALUARSA', 'GAGAL'])->count();
        $totalParticipants = (int) Reservation::whereNotIn('reservation_status', ['BATAL', 'KADALUARSA', 'GAGAL'])->sum('participant_count');
        $activeSchedules = Schedule::where('date', '>=', now()->toDateString())
            ->where('status', '!=', 'TIDAK_AKTIF')
            ->count();
        $totalGuides = Guide::where('status', '!=', 'TIDAK_AKTIF')->count();

        return response()->json([
            'success' => true,
            'data' => [
                'settings' => $settings,
                'stats' => [
                    'total_reservations' => $totalReservations,
                    'total_participants' => $totalParticipants,
                    'active_schedules' => $activeSchedules,
                    'total_guides' => $totalGuides,
                ],
            ],
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => 'required|array',
        ]);

        foreach ($validated['settings'] as $key => $value) {
            Setting::set($key, $value);
        }

        return response()->json([
            'success' => true,
            'message' => 'Pengaturan berhasil disimpan.',
            'data' => Setting::all()->pluck('value', 'key')->toArray(),
        ]);
    }
}
