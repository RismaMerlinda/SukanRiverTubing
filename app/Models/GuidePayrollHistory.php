<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GuidePayrollHistory extends Model
{
    use HasUuids;

    protected $table = 'guide_payroll_histories';

    protected $fillable = [
        'guide_payroll_id',
        'period_id',
        'guide_id',
        'action_type',
        'previous_amount',
        'new_amount',
        'previous_status',
        'new_status',
        'payment_date',
        'payment_method',
        'note',
        'admin_id',
        'admin_name',
    ];

    protected function casts(): array
    {
        return [
            'previous_amount' => 'integer',
            'new_amount' => 'integer',
        ];
    }

    public function payroll(): BelongsTo
    {
        return $this->belongsTo(GuidePayroll::class, 'guide_payroll_id');
    }

    public function guide(): BelongsTo
    {
        return $this->belongsTo(Guide::class, 'guide_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(GuidePayrollPeriod::class, 'period_id');
    }
}
