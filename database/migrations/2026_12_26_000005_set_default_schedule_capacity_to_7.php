<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('schedules')) {
            // Ensure existing null capacities are populated safely (at least 7, or current active bookings)
            $nullSchedules = DB::table('schedules')->whereNull('capacity')->get(['id']);
            foreach ($nullSchedules as $row) {
                $booked = (int) DB::table('reservations')
                    ->where('schedule_id', $row->id)
                    ->whereNotIn('reservation_status', ['BATAL', 'KADALUARSA', 'GAGAL'])
                    ->where('late_payment_conflict', false)
                    ->sum('participant_count');
                $cap = max(7, $booked);
                DB::table('schedules')->where('id', $row->id)->update([
                    'capacity' => $cap,
                    'daily_capacity' => null,
                    'status' => DB::raw("CASE WHEN status = 'TIDAK_AKTIF' THEN 'TIDAK_AKTIF' WHEN {$booked} >= {$cap} THEN 'PENUH' ELSE 'AKTIF' END"),
                ]);
            }

            Schema::table('schedules', function (Blueprint $table) {
                $table->integer('capacity')->default(7)->change();
            });
        }

        if (Schema::hasTable('schedule_templates')) {
            DB::table('schedule_templates')
                ->whereNull('session_capacity')
                ->update(['session_capacity' => 7, 'daily_capacity' => null]);

            Schema::table('schedule_templates', function (Blueprint $table) {
                $table->integer('session_capacity')->default(7)->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('schedules')) {
            Schema::table('schedules', function (Blueprint $table) {
                $table->integer('capacity')->nullable()->default(null)->change();
            });
        }
    }
};
