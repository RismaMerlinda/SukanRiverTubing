<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            if (!Schema::hasColumn('reservations', 'whatsapp_opt_in')) {
                $table->boolean('whatsapp_opt_in')->default(true)->after('phone');
            }
            if (!Schema::hasColumn('reservations', 'hold_expires_at')) {
                $table->timestamp('hold_expires_at')->nullable()->after('reservation_status');
            }
            if (!Schema::hasColumn('reservations', 'confirmed_at')) {
                $table->timestamp('confirmed_at')->nullable()->after('hold_expires_at');
            }
            if (!Schema::hasColumn('reservations', 'late_payment_conflict')) {
                $table->boolean('late_payment_conflict')->default(false)->after('confirmed_at');
            }
        });

        Schema::table('payments', function (Blueprint $table) {
            if (!Schema::hasColumn('payments', 'order_id')) {
                $table->string('order_id', 80)->nullable()->unique()->after('reservation_id');
            }
            if (!Schema::hasColumn('payments', 'transaction_id')) {
                $table->string('transaction_id', 100)->nullable()->after('transaction_code');
            }
            if (!Schema::hasColumn('payments', 'payment_type')) {
                $table->string('payment_type', 50)->nullable()->after('payment_method');
            }
            if (!Schema::hasColumn('payments', 'fraud_status')) {
                $table->string('fraud_status', 30)->nullable()->after('payment_status');
            }
            if (!Schema::hasColumn('payments', 'snap_token')) {
                $table->string('snap_token', 255)->nullable()->after('transaction_id');
            }
            if (!Schema::hasColumn('payments', 'expired_at')) {
                $table->timestamp('expired_at')->nullable()->after('paid_at');
            }
        });

        if (!Schema::hasTable('payment_transactions')) {
            Schema::create('payment_transactions', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('reservation_id');
                $table->string('order_id', 80)->unique();
                $table->string('transaction_id', 100)->nullable()->index();
                $table->string('payment_method', 40);
                $table->string('payment_type', 50)->nullable();
                $table->integer('gross_amount');
                $table->string('payment_status', 30)->default('PENDING')->index();
                $table->string('transaction_status', 40)->nullable();
                $table->string('fraud_status', 30)->nullable();
                $table->string('snap_token', 255)->nullable();
                $table->text('snap_redirect_url')->nullable();
                $table->json('raw_payload')->nullable();
                $table->timestamp('paid_at')->nullable();
                $table->timestamp('expired_at')->nullable();
                $table->timestamps();

                $table->foreign('reservation_id')->references('id')->on('reservations')->onDelete('cascade');
                $table->index('reservation_id');
            });
        }

        if (!Schema::hasTable('slot_holds')) {
            Schema::create('slot_holds', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('schedule_id');
                $table->uuid('reservation_id')->unique();
                $table->integer('participant_count');
                $table->string('status', 25)->default('HELD')->index();
                $table->timestamp('expires_at')->nullable()->index();
                $table->timestamp('released_at')->nullable();
                $table->timestamps();

                $table->foreign('schedule_id')->references('id')->on('schedules')->onDelete('cascade');
                $table->foreign('reservation_id')->references('id')->on('reservations')->onDelete('cascade');
                $table->index(['schedule_id', 'status']);
            });
        }

        if (!Schema::hasTable('notification_logs')) {
            Schema::create('notification_logs', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('reservation_id');
                $table->string('notification_type', 50);
                $table->string('recipient', 30);
                $table->string('provider_message_id', 120)->nullable();
                $table->string('delivery_status', 30)->default('PENDING')->index();
                $table->integer('retry_count')->default(0);
                $table->text('error_message')->nullable();
                $table->json('payload')->nullable();
                $table->timestamp('sent_at')->nullable();
                $table->timestamps();

                $table->foreign('reservation_id')->references('id')->on('reservations')->onDelete('cascade');
                $table->index(['reservation_id', 'notification_type']);
            });
        }

        if (!Schema::hasTable('realtime_events')) {
            Schema::create('realtime_events', function (Blueprint $table) {
                $table->id();
                $table->string('event_name', 80)->index();
                $table->uuid('schedule_id')->nullable()->index();
                $table->uuid('reservation_id')->nullable()->index();
                $table->json('payload');
                $table->timestamp('created_at')->useCurrent()->index();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('realtime_events');
        Schema::dropIfExists('notification_logs');
        Schema::dropIfExists('slot_holds');
        Schema::dropIfExists('payment_transactions');

        Schema::table('payments', function (Blueprint $table) {
            $cols = ['order_id', 'transaction_id', 'payment_type', 'fraud_status', 'snap_token', 'expired_at'];
            foreach ($cols as $col) {
                if (Schema::hasColumn('payments', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('reservations', function (Blueprint $table) {
            $cols = ['whatsapp_opt_in', 'hold_expires_at', 'confirmed_at', 'late_payment_conflict'];
            foreach ($cols as $col) {
                if (Schema::hasColumn('reservations', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
