<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GuideAssignment extends Model
{
    use HasUuids;

    protected $table = 'guide_assignments';

    protected $fillable = [
        'guide_id',
        'group_id',
        'schedule_id',
        'assignment_date',
        'start_time',
        'participant_count',
        'rate',
        'assignment_status',
        'payment_status',
        'payment_date',
        'payment_method',
        'payment_note',
        'paid_at',
        'paid_by',
        'paid_by_name',
        'assigned_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'assigned_at' => 'datetime',
            'completed_at' => 'datetime',
            'paid_at' => 'datetime',
        ];
    }

    public function guide(): BelongsTo
    {
        return $this->belongsTo(Guide::class, 'guide_id');
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(Schedule::class, 'schedule_id');
    }

    public function honorHistories(): HasMany
    {
        return $this->hasMany(GuideHonorHistory::class, 'guide_assignment_id')
            ->orderBy('paid_at', 'desc');
    }
}
