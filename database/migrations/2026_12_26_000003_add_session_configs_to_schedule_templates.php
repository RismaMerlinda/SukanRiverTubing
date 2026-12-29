<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('schedule_templates')) {
            Schema::table('schedule_templates', function (Blueprint $table) {
                if (!Schema::hasColumn('schedule_templates', 'session_configs')) {
                    $table->json('session_configs')->nullable()->after('custom_times');
                }
            });

            // Make legacy single-capacity columns nullable so each session can store its own capacity
            Schema::table('schedule_templates', function (Blueprint $table) {
                $table->integer('session_capacity')->nullable()->default(null)->change();
                $table->integer('daily_capacity')->nullable()->default(null)->change();
            });

            // Non-destructively backfill session_configs for any existing configured template
            $templates = DB::table('schedule_templates')->get();
            foreach ($templates as $tpl) {
                if (!empty($tpl->session_configs)) {
                    continue;
                }
                $times = json_decode((string) ($tpl->custom_times ?? '[]'), true);
                if (!is_array($times) || empty($times)) {
                    continue;
                }
                $cap = max(1, (int) ($tpl->session_capacity ?? 1));
                $configs = array_values(array_map(fn ($t) => [
                    'time' => substr((string) $t, 0, 5),
                    'capacity' => $cap,
                ], $times));
                $totalDaily = array_sum(array_column($configs, 'capacity'));

                DB::table('schedule_templates')
                    ->where('id', $tpl->id)
                    ->update([
                        'session_configs' => json_encode($configs),
                        'daily_capacity' => $totalDaily,
                    ]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('schedule_templates')) {
            Schema::table('schedule_templates', function (Blueprint $table) {
                if (Schema::hasColumn('schedule_templates', 'session_configs')) {
                    $table->dropColumn('session_configs');
                }
            });
        }
    }
};
