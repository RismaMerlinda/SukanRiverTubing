<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('guide_payroll_periods')) {
            Schema::create('guide_payroll_periods', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('period_code', 30)->unique();
                $table->smallInteger('year');
                $table->tinyInteger('week_number');
                $table->string('start_date', 10);
                $table->string('end_date', 10);
                $table->string('label', 120);
                $table->string('status', 30)->default('AKTIF');
                $table->text('notes')->nullable();
                $table->uuid('created_by')->nullable();
                $table->string('created_by_name', 120)->nullable();
                $table->timestamps();

                $table->unique(['year', 'week_number']);
                $table->index(['start_date', 'end_date']);
            });
        }

        if (!Schema::hasTable('guide_payrolls')) {
            Schema::create('guide_payrolls', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('period_id');
                $table->uuid('guide_id');
                $table->string('period_code', 30);
                $table->string('start_date', 10);
                $table->string('end_date', 10);
                $table->integer('honor_amount')->default(0);
                $table->string('payment_status', 30)->default('BELUM_DIBAYAR');
                $table->string('payment_date', 10)->nullable();
                $table->string('payment_method', 40)->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->uuid('confirmed_by')->nullable();
                $table->string('confirmed_by_name', 120)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->unique(['period_id', 'guide_id']);
                $table->foreign('period_id')
                    ->references('id')
                    ->on('guide_payroll_periods')
                    ->onDelete('cascade');
                $table->foreign('guide_id')
                    ->references('id')
                    ->on('guides')
                    ->onDelete('cascade');
                $table->index(['guide_id', 'start_date']);
                $table->index('payment_status');
            });
        }

        if (!Schema::hasTable('guide_payroll_histories')) {
            Schema::create('guide_payroll_histories', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('guide_payroll_id');
                $table->uuid('period_id');
                $table->uuid('guide_id');
                $table->string('action_type', 30);
                $table->integer('previous_amount')->nullable();
                $table->integer('new_amount')->nullable();
                $table->string('previous_status', 30)->nullable();
                $table->string('new_status', 30);
                $table->string('payment_date', 10)->nullable();
                $table->string('payment_method', 40)->nullable();
                $table->text('note')->nullable();
                $table->uuid('admin_id')->nullable();
                $table->string('admin_name', 120);
                $table->timestamps();

                $table->foreign('guide_payroll_id')
                    ->references('id')
                    ->on('guide_payrolls')
                    ->onDelete('cascade');
                $table->index(['guide_id', 'created_at']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('guide_payroll_histories');
        Schema::dropIfExists('guide_payrolls');
        Schema::dropIfExists('guide_payroll_periods');
    }
};
