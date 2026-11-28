<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('admins')) {
            Schema::create('admins', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('email')->unique();
                $table->string('password');
                $table->string('name');
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('schedules')) {
            Schema::create('schedules', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('date', 10);
                $table->string('time', 5);
                $table->integer('capacity')->default(60);
                $table->string('status', 20)->default('AKTIF');
                $table->timestamps();
                $table->unique(['date', 'time']);
                $table->index('date');
            });
        }

        if (!Schema::hasTable('reservations')) {
            Schema::create('reservations', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('reservation_code', 30)->unique();
                $table->uuid('schedule_id');
                $table->string('name');
                $table->string('phone', 20);
                $table->string('email')->nullable();
                $table->integer('participant_count');
                $table->integer('payment_participant_count');
                $table->string('grouping_option', 30);
                $table->string('reservation_status', 30)->default('MENUNGGU_PEMBAYARAN');
                $table->string('grouping_status', 40);
                $table->integer('total_price');
                $table->integer('actual_participant_count')->nullable();
                $table->timestamps();

                $table->foreign('schedule_id')->references('id')->on('schedules')->onDelete('cascade');
                $table->index('schedule_id');
                $table->index('phone');
                $table->index('reservation_status');
            });
        }

        if (!Schema::hasTable('payments')) {
            Schema::create('payments', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('reservation_id')->unique();
                $table->string('payment_method', 30);
                $table->integer('total_amount');
                $table->integer('amount_paid')->default(0);
                $table->integer('remaining_amount');
                $table->string('payment_status', 20)->default('UNPAID');
                $table->string('transaction_code', 40)->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->timestamps();

                $table->foreign('reservation_id')->references('id')->on('reservations')->onDelete('cascade');
            });
        }

        if (!Schema::hasTable('payment_histories')) {
            Schema::create('payment_histories', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('payment_id');
                $table->integer('amount');
                $table->string('type', 30);
                $table->string('transaction_code', 40)->nullable();
                $table->text('note')->nullable();
                $table->timestamps();

                $table->foreign('payment_id')->references('id')->on('payments')->onDelete('cascade');
                $table->index('payment_id');
            });
        }

        if (!Schema::hasTable('groups')) {
            Schema::create('groups', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('group_code', 30)->unique();
                $table->uuid('schedule_id');
                $table->string('status', 30)->default('MENUNGGU');
                $table->string('progress_status', 30)->default('NEW');
                $table->string('condition_status', 30)->default('NORMAL');
                $table->timestamps();

                $table->foreign('schedule_id')->references('id')->on('schedules')->onDelete('cascade');
                $table->index('schedule_id');
                $table->index('progress_status');
            });
        }

        if (!Schema::hasTable('group_members')) {
            Schema::create('group_members', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('group_id');
                $table->uuid('reservation_id')->unique();
                $table->integer('participant_count');
                $table->timestamps();

                $table->foreign('group_id')->references('id')->on('groups')->onDelete('cascade');
                $table->foreign('reservation_id')->references('id')->on('reservations')->onDelete('cascade');
                $table->index('group_id');
            });
        }

        if (!Schema::hasTable('group_status_histories')) {
            Schema::create('group_status_histories', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('group_id');
                $table->string('change_type', 30)->default('PROGRESS');
                $table->string('previous_status', 50)->nullable();
                $table->string('new_status', 50);
                $table->string('changed_by', 100);
                $table->text('note')->nullable();
                $table->timestamps();

                $table->foreign('group_id')->references('id')->on('groups')->onDelete('cascade');
                $table->index('group_id');
            });
        }

        if (!Schema::hasTable('guides')) {
            Schema::create('guides', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('guide_code', 30)->unique();
                $table->string('name', 100);
                $table->string('phone', 25);
                $table->integer('rate')->default(100000);
                $table->string('status', 30)->default('TERSEDIA');
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index('status');
            });
        }

        if (!Schema::hasTable('guide_assignments')) {
            Schema::create('guide_assignments', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('guide_id');
                $table->uuid('group_id');
                $table->uuid('schedule_id');
                $table->string('assignment_date', 10);
                $table->string('start_time', 5);
                $table->integer('participant_count');
                $table->integer('rate');
                $table->string('assignment_status', 30)->default('DITUGASKAN');
                $table->string('payment_status', 30)->default('BELUM_DIPROSES');
                $table->timestamp('assigned_at')->useCurrent();
                $table->timestamp('completed_at')->nullable();
                $table->timestamps();

                $table->foreign('guide_id')->references('id')->on('guides')->onDelete('cascade');
                $table->foreign('group_id')->references('id')->on('groups')->onDelete('cascade');
                $table->foreign('schedule_id')->references('id')->on('schedules')->onDelete('cascade');
                $table->index(['guide_id', 'schedule_id']);
                $table->index('assignment_date');
            });
        }

        if (!Schema::hasTable('change_requests')) {
            Schema::create('change_requests', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('reservation_id');
                $table->string('type', 30);
                $table->text('requested_change');
                $table->text('reason')->nullable();
                $table->string('status', 20)->default('PENDING');
                $table->text('admin_note')->nullable();
                $table->timestamps();

                $table->foreign('reservation_id')->references('id')->on('reservations')->onDelete('cascade');
                $table->index('reservation_id');
            });
        }

        if (!Schema::hasTable('settings')) {
            Schema::create('settings', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('key')->unique();
                $table->text('value');
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
        Schema::dropIfExists('change_requests');
        Schema::dropIfExists('guide_assignments');
        Schema::dropIfExists('guides');
        Schema::dropIfExists('group_status_histories');
        Schema::dropIfExists('group_members');
        Schema::dropIfExists('groups');
        Schema::dropIfExists('payment_histories');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('reservations');
        Schema::dropIfExists('schedules');
        Schema::dropIfExists('admins');
    }
};
