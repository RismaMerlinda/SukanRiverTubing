<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('schedule_templates')) {
            Schema::create('schedule_templates', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('name', 120);
                $table->boolean('is_active')->default(true);
                $table->string('start_date', 10)->nullable();
                $table->string('end_date', 10)->nullable();
                $table->json('operational_days');
                $table->string('mode', 20)->default('CUSTOM_TIMES'); // AUTO_INTERVAL | CUSTOM_TIMES
                $table->string('open_time', 5)->nullable();
                $table->string('close_time', 5)->nullable();
                $table->integer('interval_minutes')->default(60);
                $table->json('break_periods')->nullable();
                $table->json('custom_times')->nullable();
                $table->integer('session_capacity')->nullable();
                $table->integer('daily_capacity')->nullable();
                $table->json('excluded_dates')->nullable();
                $table->boolean('auto_extend_enabled')->default(false);
                $table->integer('auto_extend_days')->default(7);
                $table->text('notes')->nullable();
                $table->uuid('created_by')->nullable();
                $table->string('created_by_name', 120)->nullable();
                $table->timestamps();
            });
        }

        Schema::table('schedules', function (Blueprint $table) {
            if (!Schema::hasColumn('schedules', 'template_id')) {
                $table->uuid('template_id')->nullable()->after('status');
                $table->index('template_id');
            }
            if (!Schema::hasColumn('schedules', 'daily_capacity')) {
                $table->integer('daily_capacity')->nullable()->after('capacity');
            }
        });
    }

    public function down(): void
    {
        Schema::table('schedules', function (Blueprint $table) {
            if (Schema::hasColumn('schedules', 'template_id')) {
                $table->dropIndex(['template_id']);
                $table->dropColumn('template_id');
            }
            if (Schema::hasColumn('schedules', 'daily_capacity')) {
                $table->dropColumn('daily_capacity');
            }
        });

        Schema::dropIfExists('schedule_templates');
    }
};
