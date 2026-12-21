<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('guide_payroll_periods', function (Blueprint $table) {
            try {
                $table->dropUnique('guide_payroll_periods_year_week_number_unique');
            } catch (\Throwable) {
                // Ignore if index name differs or does not exist
            }
            $table->index(['year', 'week_number']);
        });
    }

    public function down(): void
    {
        // Keep flexible custom period dates non-destructively
    }
};
