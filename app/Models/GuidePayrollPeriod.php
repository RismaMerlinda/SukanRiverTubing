<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GuidePayrollPeriod extends Model
{
    use HasUuids;

    protected $table = 'guide_payroll_periods';

    protected $fillable = [
        'period_code',
        'year',
        'week_number',
        'start_date',
        'end_date',
        'label',
        'status',
        'notes',
        'created_by',
        'created_by_name',
    ];

    protected function casts(): array
    {
        return [
            'year' => 'integer',
            'week_number' => 'integer',
        ];
    }

    public function payrolls(): HasMany
    {
        return $this->hasMany(GuidePayroll::class, 'period_id');
    }
}
