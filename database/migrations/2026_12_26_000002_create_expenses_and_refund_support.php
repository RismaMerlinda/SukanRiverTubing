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
        if (!Schema::hasTable('expense_categories')) {
            Schema::create('expense_categories', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('code', 40)->unique();
                $table->string('name', 120);
                $table->text('description')->nullable();
                $table->boolean('is_system')->default(false);
                $table->boolean('is_active')->default(true);
                $table->integer('sort_order')->default(0);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('expenses')) {
            Schema::create('expenses', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('transaction_number', 40)->unique();
                $table->string('expense_date', 10);
                $table->uuid('category_id');
                $table->string('title', 200);
                $table->text('description')->nullable();
                $table->integer('quantity')->nullable();
                $table->bigInteger('unit_price')->nullable();
                $table->bigInteger('amount');
                $table->string('payment_method', 40)->default('TUNAI');
                $table->string('recipient_name', 150)->nullable();
                $table->string('proof_file', 255)->nullable();
                $table->string('proof_path', 500)->nullable();
                $table->text('notes')->nullable();
                $table->string('status', 30)->default('PAID');
                $table->uuid('guide_payroll_id')->nullable()->unique();
                $table->uuid('guide_id')->nullable();
                $table->uuid('payroll_period_id')->nullable();
                $table->uuid('created_by')->nullable();
                $table->string('created_by_name', 120)->nullable();
                $table->uuid('cancelled_by')->nullable();
                $table->string('cancelled_by_name', 120)->nullable();
                $table->timestamp('cancelled_at')->nullable();
                $table->text('cancel_reason')->nullable();
                $table->timestamps();

                $table->foreign('category_id')->references('id')->on('expense_categories')->onDelete('restrict');
                $table->index(['expense_date', 'status']);
                $table->index('category_id');
                $table->index('guide_id');
                $table->index('payroll_period_id');
            });
        }

        if (!Schema::hasTable('expense_histories')) {
            Schema::create('expense_histories', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('expense_id');
                $table->string('action_type', 30);
                $table->bigInteger('previous_amount')->nullable();
                $table->bigInteger('new_amount')->nullable();
                $table->string('previous_status', 30)->nullable();
                $table->string('new_status', 30)->nullable();
                $table->text('note')->nullable();
                $table->uuid('admin_id')->nullable();
                $table->string('admin_name', 120)->default('Sistem');
                $table->timestamps();

                $table->foreign('expense_id')->references('id')->on('expenses')->onDelete('cascade');
                $table->index(['expense_id', 'created_at']);
            });
        }

        if (Schema::hasTable('payments')) {
            Schema::table('payments', function (Blueprint $table) {
                if (!Schema::hasColumn('payments', 'refund_amount')) {
                    $table->bigInteger('refund_amount')->default(0)->after('amount_paid');
                }
                if (!Schema::hasColumn('payments', 'refunded_at')) {
                    $table->timestamp('refunded_at')->nullable()->after('refund_amount');
                }
            });
        }

        // Seed 7 default operational expense categories
        $now = now();
        $defaultCategories = [
            ['code' => 'HONOR_PEMANDU', 'name' => 'Honor Pemandu', 'description' => 'Pembayaran gaji atau honor mingguan pemandu river tubing', 'is_system' => true, 'sort_order' => 1],
            ['code' => 'TRANSPORTASI', 'name' => 'Transportasi', 'description' => 'Biaya BBM, sewa antar-jemput peserta, dan operasional kendaraan', 'is_system' => false, 'sort_order' => 2],
            ['code' => 'PERLENGKAPAN', 'name' => 'Pembelian Perlengkapan', 'description' => 'Pembelian ban tubing, helm, pelampung, dayung, dan perlengkapan safety', 'is_system' => false, 'sort_order' => 3],
            ['code' => 'PEMELIHARAAN', 'name' => 'Pemeliharaan dan Perbaikan', 'description' => 'Perawatan peralatan, perbaikan ban, dan pemeliharaan fasilitas basecamp/jalur', 'is_system' => false, 'sort_order' => 4],
            ['code' => 'KONSUMSI', 'name' => 'Konsumsi', 'description' => 'Penyediaan makanan, minuman hangat, snack peserta, atau konsumsi operasional', 'is_system' => false, 'sort_order' => 5],
            ['code' => 'ADMINISTRASI', 'name' => 'Biaya Administrasi', 'description' => 'Keperluan ATK, cetak dokumen, kuota internet, listrik, dan retribusi', 'is_system' => false, 'sort_order' => 6],
            ['code' => 'LAINNYA', 'name' => 'Biaya Operasional Lainnya', 'description' => 'Pengeluaran operasional lain di luar kategori utama', 'is_system' => false, 'sort_order' => 7],
        ];

        $honorCategoryId = null;
        foreach ($defaultCategories as $cat) {
            $existing = DB::table('expense_categories')->where('code', $cat['code'])->first();
            if (!$existing) {
                $catId = (string) Str::uuid();
                DB::table('expense_categories')->insert([
                    'id' => $catId,
                    'code' => $cat['code'],
                    'name' => $cat['name'],
                    'description' => $cat['description'],
                    'is_system' => $cat['is_system'],
                    'is_active' => true,
                    'sort_order' => $cat['sort_order'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                if ($cat['code'] === 'HONOR_PEMANDU') {
                    $honorCategoryId = $catId;
                }
            } elseif ($cat['code'] === 'HONOR_PEMANDU') {
                $honorCategoryId = $existing->id;
            }
        }

        // Backfill existing paid weekly guide payrolls into expenses idempotently
        if ($honorCategoryId && Schema::hasTable('guide_payrolls')) {
            $paidPayrolls = DB::table('guide_payrolls')
                ->where('payment_status', 'SUDAH_DIBAYAR')
                ->where('honor_amount', '>', 0)
                ->orderBy('payment_date')
                ->orderBy('created_at')
                ->get();

            $seq = 1;
            foreach ($paidPayrolls as $payroll) {
                if (DB::table('expenses')->where('guide_payroll_id', $payroll->id)->exists()) {
                    continue;
                }
                $guide = DB::table('guides')->where('id', $payroll->guide_id)->first();
                $guideName = $guide?->name ?? 'Pemandu';
                $expDate = $payroll->payment_date ?: $payroll->end_date ?: $now->toDateString();
                $dateCode = str_replace('-', '', substr($expDate, 2, 8));
                if (strlen($dateCode) !== 6) {
                    $dateCode = $now->format('ymd');
                }
                do {
                    $trxNumber = sprintf('EXP-%s-%03d', $dateCode, $seq);
                    $seq++;
                } while (DB::table('expenses')->where('transaction_number', $trxNumber)->exists());

                $expenseId = (string) Str::uuid();
                DB::table('expenses')->insert([
                    'id' => $expenseId,
                    'transaction_number' => $trxNumber,
                    'expense_date' => $expDate,
                    'category_id' => $honorCategoryId,
                    'title' => "Honor Pemandu - {$guideName} ({$payroll->period_code})",
                    'description' => "Integrasi pembayaran honor mingguan pemandu {$guideName} untuk periode {$payroll->start_date} s.d. {$payroll->end_date}.",
                    'quantity' => 1,
                    'unit_price' => (int) $payroll->honor_amount,
                    'amount' => (int) $payroll->honor_amount,
                    'payment_method' => $payroll->payment_method ?: 'TUNAI',
                    'recipient_name' => $guideName,
                    'notes' => $payroll->notes,
                    'status' => 'PAID',
                    'guide_payroll_id' => $payroll->id,
                    'guide_id' => $payroll->guide_id,
                    'payroll_period_id' => $payroll->period_id,
                    'created_by' => $payroll->confirmed_by,
                    'created_by_name' => $payroll->confirmed_by_name ?: 'Admin',
                    'created_at' => $payroll->paid_at ?: $now,
                    'updated_at' => $now,
                ]);

                DB::table('expense_histories')->insert([
                    'id' => (string) Str::uuid(),
                    'expense_id' => $expenseId,
                    'action_type' => 'MIGRATED_FROM_PAYROLL',
                    'previous_amount' => null,
                    'new_amount' => (int) $payroll->honor_amount,
                    'previous_status' => null,
                    'new_status' => 'PAID',
                    'note' => "Dimigrasi otomatis dari catatan honor mingguan {$payroll->period_code}.",
                    'admin_id' => $payroll->confirmed_by,
                    'admin_name' => $payroll->confirmed_by_name ?: 'Sistem',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('payments')) {
            Schema::table('payments', function (Blueprint $table) {
                $cols = array_filter(['refund_amount', 'refunded_at'], fn ($c) => Schema::hasColumn('payments', $c));
                if (!empty($cols)) {
                    $table->dropColumn($cols);
                }
            });
        }

        Schema::dropIfExists('expense_histories');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('expense_categories');
    }
};
