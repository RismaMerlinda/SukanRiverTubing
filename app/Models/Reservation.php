<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Reservation extends Model
{
    use HasUuids;

    protected $table = 'reservations';

    protected $fillable = [
        'reservation_code',
        'schedule_id',
        'name',
        'phone',
        'email',
        'participant_count',
        'payment_participant_count',
        'grouping_option',
        'reservation_status',
        'grouping_status',
        'total_price',
        'actual_participant_count',
    ];

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(Schedule::class, 'schedule_id');
    }

    public function payment(): HasOne
    {
        return $this->hasOne(Payment::class, 'reservation_id');
    }

    public function groupMember(): HasOne
    {
        return $this->hasOne(GroupMember::class, 'reservation_id');
    }

    public function changeRequests(): HasMany
    {
        return $this->hasMany(ChangeRequest::class, 'reservation_id');
    }
}
