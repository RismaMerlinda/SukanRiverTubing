<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Group extends Model
{
    use HasUuids;

    protected $table = 'groups';

    protected $fillable = [
        'group_code',
        'schedule_id',
        'status',
        'progress_status',
        'condition_status',
    ];

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(Schedule::class, 'schedule_id');
    }

    public function members(): HasMany
    {
        return $this->hasMany(GroupMember::class, 'group_id');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(GroupStatusHistory::class, 'group_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(GuideAssignment::class, 'group_id');
    }
}
