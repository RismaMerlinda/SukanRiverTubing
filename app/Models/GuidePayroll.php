<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GuidePayroll extends Model
{
    use HasUuids;

    protected $table = 'guide_payrolls';

    protected $fillable = [
        'period_id',
        'guide_id',
        'period_code',
        'start_date',
        'end_date',
        'honor_amount',
        'payment_status',
        'payment_date',
        'payment_method',
        'paid_at',
        'confirmed_by',
        'confirmed_by_name',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'honor_amount' => 'integer',
            'paid_at' => 'datetime',
        ];
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(GuidePayrollPeriod::class, 'period_id');
    }

    public function guide(): BelongsTo
    {
        return $this->belongsTo(Guide::class, 'guide_id');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(GuidePayrollHistory::class, 'guide_payroll_id')
            ->orderBy('created_at', 'desc');
    }
}
