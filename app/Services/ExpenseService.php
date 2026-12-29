<?php

namespace App\Services;

use App\Models\Admin;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\ExpenseHistory;
use App\Models\GuidePayroll;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ExpenseService
{
    public function listCategories(bool $includeInactive = true): array
    {
        $query = ExpenseCategory::query()
            ->withCount(['expenses as paid_count' => fn ($q) => $q->where('status', 'PAID')])
            ->withSum(['expenses as paid_total' => fn ($q) => $q->where('status', 'PAID')], 'amount')
            ->orderBy('sort_order')
            ->orderBy('name');

        if (!$includeInactive) {
            $query->where('is_active', true);
        }

        return $query->get()->toArray();
    }

    public function createCategory(array $data): ExpenseCategory
    {
        $name = trim((string) $data['name']);
        $rawCode = trim((string) ($data['code'] ?? ''));
        $code = $rawCode !== ''
            ? strtoupper(preg_replace('/[^A-Za-z0-9]+/', '_', $rawCode))
            : strtoupper(preg_replace('/[^A-Za-z0-9]+/', '_', Str::ascii($name)));
        $code = trim($code, '_');
        if ($code === '') {
            $code = 'KAT_' . strtoupper(Str::random(5));
        }

        $base = $code;
        $i = 2;
        while (ExpenseCategory::where('code', $code)->exists()) {
            $code = "{$base}_{$i}";
            $i++;
        }

        $maxOrder = (int) ExpenseCategory::max('sort_order');

        return ExpenseCategory::create([
            'id' => (string) Str::uuid(),
            'code' => substr($code, 0, 40),
            'name' => $name,
            'description' => $data['description'] ?? null,
            'is_system' => false,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
            'sort_order' => $data['sort_order'] ?? ($maxOrder + 1),
        ]);
    }

    public function updateCategory(string $id, array $data): ExpenseCategory
    {
        $cat = ExpenseCategory::findOrFail($id);

        if ($cat->code === 'HONOR_PEMANDU' && array_key_exists('is_active', $data) && !$data['is_active']) {
            throw new InvalidArgumentException('Kategori sistem Honor Pemandu tidak dapat dinonaktifkan karena terhubung dengan penggajian pemandu.');
        }

        $cat->update([
            'name' => isset($data['name']) ? trim((string) $data['name']) : $cat->name,
            'description' => array_key_exists('description', $data) ? $data['description'] : $cat->description,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $cat->is_active,
            'sort_order' => $data['sort_order'] ?? $cat->sort_order,
        ]);

        return $cat->fresh();
    }

    public function nextTransactionNumber(string $date): string
    {
        $dateCode = str_replace('-', '', substr($date, 2, 8));
        if (strlen($dateCode) !== 6) {
            $dateCode = date('ymd');
        }

        $latest = Expense::where('transaction_number', 'LIKE', "EXP-{$dateCode}-%")
            ->orderByDesc('transaction_number')
            ->lockForUpdate()
            ->first();

        $next = 1;
        if ($latest) {
            $parts = explode('-', $latest->transaction_number);
            $next = ((int) end($parts)) + 1;
        }

        do {
            $trx = sprintf('EXP-%s-%03d', $dateCode, $next);
            $exists = Expense::where('transaction_number', $trx)->exists();
            if ($exists) {
                $next++;
            }
        } while ($exists);

        return $trx;
    }

    public function listExpenses(array $filters = []): array
    {
        $baseQuery = Expense::with(['category', 'guide', 'payrollPeriod', 'histories']);

        if (!empty($filters['search'])) {
            $s = trim((string) $filters['search']);
            $baseQuery->where(function ($q) use ($s) {
                $q->where('transaction_number', 'LIKE', "%{$s}%")
                  ->orWhere('title', 'LIKE', "%{$s}%")
                  ->orWhere('description', 'LIKE', "%{$s}%")
                  ->orWhere('recipient_name', 'LIKE', "%{$s}%");
            });
        }

        if (!empty($filters['category_id'])) {
            $baseQuery->where('category_id', $filters['category_id']);
        }

        if (!empty($filters['status'])) {
            $baseQuery->where('status', strtoupper((string) $filters['status']));
        }

        if (!empty($filters['start_date'])) {
            $baseQuery->where('expense_date', '>=', $filters['start_date']);
        }

        if (!empty($filters['end_date'])) {
            $baseQuery->where('expense_date', '<=', $filters['end_date']);
        }

        $allMatching = (clone $baseQuery)->get();
        $paidTotal = (int) $allMatching->where('status', 'PAID')->sum('amount');
        $pendingTotal = (int) $allMatching->where('status', 'PENDING')->sum('amount');
        $cancelledCount = $allMatching->where('status', 'CANCELLED')->count();

        $byCategory = [];
        foreach ($allMatching->where('status', 'PAID') as $exp) {
            $catId = $exp->category_id;
            if (!isset($byCategory[$catId])) {
                $byCategory[$catId] = [
                    'category_id' => $catId,
                    'code' => $exp->category?->code ?? 'LAINNYA',
                    'name' => $exp->category?->name ?? 'Lainnya',
                    'sort_order' => $exp->category?->sort_order ?? 99,
                    'total_amount' => 0,
                    'transaction_count' => 0,
                ];
            }
            $byCategory[$catId]['total_amount'] += (int) $exp->amount;
            $byCategory[$catId]['transaction_count']++;
        }
        usort($byCategory, fn ($a, $b) => $a['sort_order'] <=> $b['sort_order']);

        $perPage = min(100, max(5, (int) ($filters['per_page'] ?? 20)));
        $paginated = $baseQuery->orderBy('expense_date', 'desc')
            ->orderBy('created_at', 'desc')
            ->paginate($perPage);

        return [
            'data' => $paginated->items(),
            'meta' => [
                'current_page' => $paginated->currentPage(),
                'last_page' => $paginated->lastPage(),
                'per_page' => $paginated->perPage(),
                'total' => $paginated->total(),
            ],
            'summary' => [
                'total_paid' => $paidTotal,
                'total_pending' => $pendingTotal,
                'paid_count' => $allMatching->where('status', 'PAID')->count(),
                'pending_count' => $allMatching->where('status', 'PENDING')->count(),
                'cancelled_count' => $cancelledCount,
                'total_records' => $allMatching->count(),
                'by_category' => array_values($byCategory),
            ],
        ];
    }

    public function getDetail(string $id): Expense
    {
        return Expense::with(['category', 'guide', 'payrollPeriod', 'guidePayroll', 'histories'])
            ->findOrFail($id);
    }

    public function createExpense(array $data, ?UploadedFile $proofFile = null, ?Admin $admin = null): Expense
    {
        return DB::transaction(function () use ($data, $proofFile, $admin) {
            $category = ExpenseCategory::findOrFail($data['category_id']);
            if (!$category->is_active) {
                throw new InvalidArgumentException("Kategori '{$category->name}' sedang tidak aktif.");
            }

            $qty = isset($data['quantity']) && $data['quantity'] !== '' ? (int) $data['quantity'] : null;
            $unitPrice = isset($data['unit_price']) && $data['unit_price'] !== '' ? (int) $data['unit_price'] : null;
            $amount = isset($data['amount']) && $data['amount'] !== '' ? (int) $data['amount'] : null;

            if ($amount === null && $qty !== null && $unitPrice !== null) {
                $amount = $qty * $unitPrice;
            }
            if (!$amount || $amount <= 0) {
                throw new InvalidArgumentException('Total nominal pengeluaran harus lebih dari Rp 0.');
            }

            $expenseDate = (string) ($data['expense_date'] ?? now()->toDateString());
            $trxNumber = $this->nextTransactionNumber($expenseDate);

            $proofMeta = $this->storeProofFile($proofFile);

            $status = strtoupper((string) ($data['status'] ?? 'PAID'));
            if (!in_array($status, ['PAID', 'PENDING'], true)) {
                $status = 'PAID';
            }

            $expense = Expense::create([
                'id' => (string) Str::uuid(),
                'transaction_number' => $trxNumber,
                'expense_date' => $expenseDate,
                'category_id' => $category->id,
                'title' => trim((string) $data['title']),
                'description' => $data['description'] ?? null,
                'quantity' => $qty,
                'unit_price' => $unitPrice,
                'amount' => $amount,
                'payment_method' => strtoupper((string) ($data['payment_method'] ?? 'TUNAI')),
                'recipient_name' => $data['recipient_name'] ?? null,
                'proof_file' => $proofMeta['file'],
                'proof_path' => $proofMeta['path'],
                'notes' => $data['notes'] ?? null,
                'status' => $status,
                'guide_id' => $data['guide_id'] ?? null,
                'payroll_period_id' => $data['payroll_period_id'] ?? null,
                'created_by' => $admin?->id,
                'created_by_name' => $admin?->name ?? 'Admin',
            ]);

            ExpenseHistory::create([
                'id' => (string) Str::uuid(),
                'expense_id' => $expense->id,
                'action_type' => 'CREATED',
                'previous_amount' => null,
                'new_amount' => $amount,
                'previous_status' => null,
                'new_status' => $status,
                'note' => 'Transaksi pengeluaran dicatat.',
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
            ]);

            return $this->getDetail($expense->id);
        });
    }

    public function updateExpense(string $id, array $data, ?UploadedFile $proofFile = null, ?Admin $admin = null): Expense
    {
        return DB::transaction(function () use ($id, $data, $proofFile, $admin) {
            $expense = Expense::lockForUpdate()->findOrFail($id);
            if ($expense->status === 'CANCELLED') {
                throw new InvalidArgumentException('Transaksi pengeluaran yang telah dibatalkan tidak dapat diubah.');
            }

            $prevAmount = (int) $expense->amount;
            $prevStatus = $expense->status;

            if (isset($data['category_id'])) {
                $cat = ExpenseCategory::findOrFail($data['category_id']);
                $expense->category_id = $cat->id;
            }
            if (isset($data['expense_date'])) {
                $expense->expense_date = $data['expense_date'];
            }
            if (isset($data['title'])) {
                $expense->title = trim((string) $data['title']);
            }
            if (array_key_exists('description', $data)) {
                $expense->description = $data['description'];
            }
            if (array_key_exists('quantity', $data)) {
                $expense->quantity = $data['quantity'] !== '' && $data['quantity'] !== null ? (int) $data['quantity'] : null;
            }
            if (array_key_exists('unit_price', $data)) {
                $expense->unit_price = $data['unit_price'] !== '' && $data['unit_price'] !== null ? (int) $data['unit_price'] : null;
            }
            if (isset($data['amount'])) {
                $newAmount = (int) $data['amount'];
                if ($newAmount <= 0) {
                    throw new InvalidArgumentException('Total nominal pengeluaran harus lebih dari Rp 0.');
                }
                $expense->amount = $newAmount;
            }
            if (isset($data['payment_method'])) {
                $expense->payment_method = strtoupper((string) $data['payment_method']);
            }
            if (array_key_exists('recipient_name', $data)) {
                $expense->recipient_name = $data['recipient_name'];
            }
            if (array_key_exists('notes', $data)) {
                $expense->notes = $data['notes'];
            }
            if (isset($data['status']) && in_array(strtoupper((string) $data['status']), ['PAID', 'PENDING'], true)) {
                $expense->status = strtoupper((string) $data['status']);
            }

            if ($proofFile) {
                $proofMeta = $this->storeProofFile($proofFile);
                $expense->proof_file = $proofMeta['file'];
                $expense->proof_path = $proofMeta['path'];
            }

            $expense->save();

            $changeReason = trim((string) ($data['change_note'] ?? ''));
            ExpenseHistory::create([
                'id' => (string) Str::uuid(),
                'expense_id' => $expense->id,
                'action_type' => $prevStatus !== $expense->status ? 'STATUS_CHANGED' : 'UPDATED',
                'previous_amount' => $prevAmount,
                'new_amount' => $expense->amount,
                'previous_status' => $prevStatus,
                'new_status' => $expense->status,
                'note' => $changeReason !== '' ? $changeReason : 'Data transaksi pengeluaran diperbarui.',
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
            ]);

            return $this->getDetail($expense->id);
        });
    }

    public function cancelExpense(string $id, string $reason, ?Admin $admin = null): Expense
    {
        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Alasan pembatalan wajib diisi.');
        }

        return DB::transaction(function () use ($id, $cleanReason, $admin) {
            $expense = Expense::lockForUpdate()->findOrFail($id);
            if ($expense->status === 'CANCELLED') {
                throw new InvalidArgumentException('Transaksi pengeluaran ini sudah dibatalkan sebelumnya.');
            }

            $prevStatus = $expense->status;
            $prevAmount = (int) $expense->amount;

            $expense->status = 'CANCELLED';
            $expense->cancelled_by = $admin?->id;
            $expense->cancelled_by_name = $admin?->name ?? 'Admin';
            $expense->cancelled_at = now();
            $expense->cancel_reason = $cleanReason;
            $expense->save();

            ExpenseHistory::create([
                'id' => (string) Str::uuid(),
                'expense_id' => $expense->id,
                'action_type' => 'CANCELLED',
                'previous_amount' => $prevAmount,
                'new_amount' => $prevAmount,
                'previous_status' => $prevStatus,
                'new_status' => 'CANCELLED',
                'note' => "Dibatalkan: {$cleanReason}",
                'admin_id' => $admin?->id,
                'admin_name' => $admin?->name ?? 'Admin',
            ]);

            return $this->getDetail($expense->id);
        });
    }

    /**
     * Synchronize one GuidePayroll record into the unified expenses table without duplication.
     */
    public function syncFromGuidePayroll(GuidePayroll $payroll, ?Admin $admin = null, string $note = ''): ?Expense
    {
        if ($payroll->payment_status !== 'SUDAH_DIBAYAR' || (int) $payroll->honor_amount <= 0) {
            return null;
        }

        $payroll->loadMissing(['guide', 'period']);
        $guideName = $payroll->guide?->name ?? 'Pemandu';
        $periodCode = $payroll->period?->period_code ?? $payroll->period_code;

        $category = ExpenseCategory::where('code', 'HONOR_PEMANDU')->first();
        if (!$category) {
            $category = ExpenseCategory::create([
                'id' => (string) Str::uuid(),
                'code' => 'HONOR_PEMANDU',
                'name' => 'Honor Pemandu',
                'description' => 'Pembayaran gaji atau honor mingguan pemandu river tubing',
                'is_system' => true,
                'is_active' => true,
                'sort_order' => 1,
            ]);
        }

        $existing = Expense::where('guide_payroll_id', $payroll->id)->lockForUpdate()->first();
        $expDate = $payroll->payment_date ?: now()->toDateString();

        if ($existing) {
            $prevAmount = (int) $existing->amount;
            $prevStatus = $existing->status;
            $existing->update([
                'expense_date' => $expDate,
                'title' => "Honor Pemandu - {$guideName} ({$periodCode})",
                'description' => "Honor mingguan pemandu {$guideName} periode {$payroll->start_date} s.d. {$payroll->end_date}.",
                'unit_price' => (int) $payroll->honor_amount,
                'amount' => (int) $payroll->honor_amount,
                'payment_method' => $payroll->payment_method ?: $existing->payment_method,
                'recipient_name' => $guideName,
                'notes' => $payroll->notes,
                'status' => 'PAID',
            ]);

            if ($prevAmount !== (int) $payroll->honor_amount || $prevStatus !== 'PAID') {
                ExpenseHistory::create([
                    'id' => (string) Str::uuid(),
                    'expense_id' => $existing->id,
                    'action_type' => 'UPDATED',
                    'previous_amount' => $prevAmount,
                    'new_amount' => (int) $payroll->honor_amount,
                    'previous_status' => $prevStatus,
                    'new_status' => 'PAID',
                    'note' => $note !== '' ? $note : 'Disinkronkan dari perubahan/koreksi honor mingguan pemandu.',
                    'admin_id' => $admin?->id,
                    'admin_name' => $admin?->name ?? 'Admin',
                ]);
            }

            return $existing;
        }

        $trxNumber = $this->nextTransactionNumber($expDate);
        $expense = Expense::create([
            'id' => (string) Str::uuid(),
            'transaction_number' => $trxNumber,
            'expense_date' => $expDate,
            'category_id' => $category->id,
            'title' => "Honor Pemandu - {$guideName} ({$periodCode})",
            'description' => "Pembayaran honor mingguan pemandu {$guideName} periode {$payroll->start_date} s.d. {$payroll->end_date}.",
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
            'created_by' => $admin?->id ?? $payroll->confirmed_by,
            'created_by_name' => $admin?->name ?? $payroll->confirmed_by_name ?? 'Admin',
        ]);

        ExpenseHistory::create([
            'id' => (string) Str::uuid(),
            'expense_id' => $expense->id,
            'action_type' => 'CREATED',
            'previous_amount' => null,
            'new_amount' => (int) $payroll->honor_amount,
            'previous_status' => null,
            'new_status' => 'PAID',
            'note' => $note !== '' ? $note : "Otomatis tercatat dari konfirmasi honor mingguan {$periodCode}.",
            'admin_id' => $admin?->id ?? $payroll->confirmed_by,
            'admin_name' => $admin?->name ?? $payroll->confirmed_by_name ?? 'Admin',
        ]);

        return $expense;
    }

    protected function storeProofFile(?UploadedFile $file): array
    {
        if (!$file) {
            return ['file' => null, 'path' => null];
        }

        $ext = strtolower($file->getClientOriginalExtension() ?: 'jpg');
        if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'pdf'], true)) {
            throw new InvalidArgumentException('Bukti nota harus berupa gambar (JPG, JPEG, PNG, WEBP) atau PDF.');
        }

        $storedName = date('YmdHis') . '-' . Str::random(8) . '.' . $ext;
        $folder = 'expense-proofs/' . date('Ym');
        $path = Storage::disk('local')->putFileAs($folder, $file, $storedName);

        return [
            'file' => $file->getClientOriginalName() ?: $storedName,
            'path' => $path,
        ];
    }
}
