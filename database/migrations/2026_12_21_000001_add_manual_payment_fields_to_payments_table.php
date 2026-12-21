<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            if (Schema::hasColumn('payments', 'payment_status')) {
                $table->string('payment_status', 40)->default('UNPAID')->change();
            }
            if (!Schema::hasColumn('payments', 'proof_file')) {
                $table->string('proof_file', 255)->nullable()->after('transaction_code');
            }
            if (!Schema::hasColumn('payments', 'proof_path')) {
                $table->string('proof_path', 500)->nullable()->after('proof_file');
            }
            if (!Schema::hasColumn('payments', 'uploaded_at')) {
                $table->timestamp('uploaded_at')->nullable()->after('proof_path');
            }
            if (!Schema::hasColumn('payments', 'verified_at')) {
                $table->timestamp('verified_at')->nullable()->after('uploaded_at');
            }
            if (!Schema::hasColumn('payments', 'verified_by')) {
                $table->uuid('verified_by')->nullable()->after('verified_at');
            }
            if (!Schema::hasColumn('payments', 'rejection_reason')) {
                $table->text('rejection_reason')->nullable()->after('verified_by');
            }
            if (!Schema::hasColumn('payments', 'admin_note')) {
                $table->text('admin_note')->nullable()->after('rejection_reason');
            }
        });

        Schema::table('payment_histories', function (Blueprint $table) {
            if (!Schema::hasColumn('payment_histories', 'payment_method')) {
                $table->string('payment_method', 30)->nullable()->after('type');
            }
            if (!Schema::hasColumn('payment_histories', 'proof_file')) {
                $table->string('proof_file', 255)->nullable()->after('payment_method');
            }
            if (!Schema::hasColumn('payment_histories', 'proof_path')) {
                $table->string('proof_path', 500)->nullable()->after('proof_file');
            }
            if (!Schema::hasColumn('payment_histories', 'uploaded_at')) {
                $table->timestamp('uploaded_at')->nullable()->after('proof_path');
            }
            if (!Schema::hasColumn('payment_histories', 'acted_by')) {
                $table->uuid('acted_by')->nullable()->after('uploaded_at');
            }
            if (!Schema::hasColumn('payment_histories', 'rejection_reason')) {
                $table->text('rejection_reason')->nullable()->after('acted_by');
            }
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $cols = array_filter([
                'proof_file',
                'proof_path',
                'uploaded_at',
                'verified_at',
                'verified_by',
                'rejection_reason',
                'admin_note',
            ], fn (string $c) => Schema::hasColumn('payments', $c));

            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });

        Schema::table('payment_histories', function (Blueprint $table) {
            $cols = array_filter([
                'payment_method',
                'proof_file',
                'proof_path',
                'uploaded_at',
                'acted_by',
                'rejection_reason',
            ], fn (string $c) => Schema::hasColumn('payment_histories', $c));

            if (!empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
