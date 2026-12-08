<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Schedule extends Model
{
    use HasUuids;

    protected $table = 'schedules';

    protected $fillable = [
        'date',
        'time',
        'capacity',
        'status',
    ];

    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class, 'schedule_id');
    }

    public function slotHolds(): HasMany
    {
        return $this->hasMany(SlotHold::class, 'schedule_id');
    }

    public function groups(): HasMany
    {
        return $this->hasMany(Group::class, 'schedule_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(GuideAssignment::class, 'schedule_id');
    }
}
