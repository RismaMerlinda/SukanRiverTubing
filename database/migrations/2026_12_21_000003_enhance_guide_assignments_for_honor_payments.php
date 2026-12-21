<?php

use App\Models\GuideAssignment;
use App\Models\GuideHonorHistory;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('guide_assignments', function (Blueprint $table) {
            if (!Schema::hasColumn('guide_assignments', 'payment_date')) {
                $table->string('payment_date', 10)->nullable()->after('payment_status');
            }
            if (!Schema::hasColumn('guide_assignments', 'payment_method')) {
                $table->string('payment_method', 40)->nullable()->after('payment_date');
            }
            if (!Schema::hasColumn('guide_assignments', 'payment_note')) {
                $table->text('payment_note')->nullable()->after('payment_method');
            }
            if (!Schema::hasColumn('guide_assignments', 'paid_at')) {
                $table->timestamp('paid_at')->nullable()->after('payment_note');
            }
            if (!Schema::hasColumn('guide_assignments', 'paid_by')) {
                $table->uuid('paid_by')->nullable()->after('paid_at');
            }
            if (!Schema::hasColumn('guide_assignments', 'paid_by_name')) {
                $table->string('paid_by_name', 120)->nullable()->after('paid_by');
            }
        });

        if (!Schema::hasTable('guide_honor_histories')) {
            Schema::create('guide_honor_histories', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('guide_assignment_id');
                $table->uuid('guide_id');
                $table->uuid('group_id');
                $table->integer('amount');
                $table->string('payment_status', 30);
                $table->string('payment_date', 10);
                $table->string('payment_method', 40);
                $table->text('note')->nullable();
                $table->uuid('recorded_by_id')->nullable();
                $table->string('recorded_by_name', 120);
                $table->timestamp('paid_at')->useCurrent();
                $table->timestamps();

                $table->foreign('guide_assignment_id')
                    ->references('id')
                    ->on('guide_assignments')
                    ->onDelete('cascade');
                $table->index(['guide_id', 'paid_at']);
            });
        }

        // Normalize legacy honor payment statuses safely & backfill any existing paid assignments
        DB::transaction(function () {
            GuideAssignment::where('payment_status', 'BELUM_DIPROSES')
                ->update(['payment_status' => 'BELUM_DIBAYAR']);

            GuideAssignment::where('payment_status', 'DIBAYAR')
                ->update(['payment_status' => 'SUDAH_DIBAYAR']);

            $paidAssignments = GuideAssignment::where('payment_status', 'SUDAH_DIBAYAR')
                ->lockForUpdate()
                ->get();

            foreach ($paidAssignments as $assignment) {
                $paidAt = $assignment->paid_at ?? $assignment->completed_at ?? $assignment->updated_at ?? now();
                $paymentDate = $assignment->payment_date ?? $paidAt->format('Y-m-d');
                $paymentMethod = $assignment->payment_method ?? 'TUNAI';
                $paidByName = $assignment->paid_by_name ?? 'Admin';

                $dirty = false;
                if (!$assignment->paid_at) {
                    $assignment->paid_at = $paidAt;
                    $dirty = true;
                }
                if (!$assignment->payment_date) {
                    $assignment->payment_date = $paymentDate;
                    $dirty = true;
                }
                if (!$assignment->payment_method) {
                    $assignment->payment_method = $paymentMethod;
                    $dirty = true;
                }
                if (!$assignment->paid_by_name) {
                    $assignment->paid_by_name = $paidByName;
                    $dirty = true;
                }
                if ($dirty) {
                    $assignment->save();
                }

                $hasHistory = GuideHonorHistory::where('guide_assignment_id', $assignment->id)->exists();
                if (!$hasHistory) {
                    GuideHonorHistory::create([
                        'id' => (string) Str::uuid(),
                        'guide_assignment_id' => $assignment->id,
                        'guide_id' => $assignment->guide_id,
                        'group_id' => $assignment->group_id,
                        'amount' => (int) $assignment->rate,
                        'payment_status' => 'SUDAH_DIBAYAR',
                        'payment_date' => $paymentDate,
                        'payment_method' => $paymentMethod,
                        'note' => $assignment->payment_note ?? 'Migrasi data riwayat pembayaran honor.',
                        'recorded_by_id' => $assignment->paid_by,
                        'recorded_by_name' => $paidByName,
                        'paid_at' => $paidAt,
                    ]);
                }
            }
        });
    }

    public function down(): void
    {
        // Keep honor payment audit records non-destructively
    }
};
