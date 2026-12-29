<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('schedules')) {
            Schema::table('schedules', function (Blueprint $table) {
                $table->integer('capacity')->nullable()->default(null)->change();
                if (Schema::hasColumn('schedules', 'daily_capacity')) {
                    $table->integer('daily_capacity')->nullable()->default(null)->change();
                }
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
