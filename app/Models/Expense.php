<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Expense extends Model
{
    use HasUuids;

    protected $table = 'expenses';

    protected $fillable = [
        'transaction_number',
        'expense_date',
        'category_id',
        'title',
        'description',
        'quantity',
        'unit_price',
        'amount',
        'payment_method',
        'recipient_name',
        'proof_file',
        'proof_path',
        'notes',
        'status',
        'guide_payroll_id',
        'guide_id',
        'payroll_period_id',
        'created_by',
        'created_by_name',
        'cancelled_by',
        'cancelled_by_name',
        'cancelled_at',
        'cancel_reason',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'unit_price' => 'integer',
            'amount' => 'integer',
            'cancelled_at' => 'datetime',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'category_id');
    }

    public function guide(): BelongsTo
    {
        return $this->belongsTo(Guide::class, 'guide_id');
    }

    public function payrollPeriod(): BelongsTo
    {
        return $this->belongsTo(GuidePayrollPeriod::class, 'payroll_period_id');
    }

    public function guidePayroll(): BelongsTo
    {
        return $this->belongsTo(GuidePayroll::class, 'guide_payroll_id');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(ExpenseHistory::class, 'expense_id')->orderBy('created_at', 'desc');
    }
}
