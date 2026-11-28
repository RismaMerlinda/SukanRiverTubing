<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('schedules', function (Blueprint $table) {
            $table->integer('capacity')->default(7)->change();
        });

        // Update capacity to 7 for all schedules
        DB::table('schedules')->update(['capacity' => 7]);
    }

    public function down(): void
    {
        Schema::table('schedules', function (Blueprint $table) {
            $table->integer('capacity')->default(60)->change();
        });
    }
};
