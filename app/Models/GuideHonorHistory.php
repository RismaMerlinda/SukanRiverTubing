<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GuideHonorHistory extends Model
{
    use HasUuids;

    protected $table = 'guide_honor_histories';

    protected $fillable = [
        'guide_assignment_id',
        'guide_id',
        'group_id',
        'amount',
        'payment_status',
        'payment_date',
        'payment_method',
        'note',
        'recorded_by_id',
        'recorded_by_name',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'paid_at' => 'datetime',
        ];
    }

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(GuideAssignment::class, 'guide_assignment_id');
    }

    public function guide(): BelongsTo
    {
        return $this->belongsTo(Guide::class, 'guide_id');
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }
}
