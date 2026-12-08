<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SlotHold extends Model
{
    use HasUuids;

    protected $table = 'slot_holds';

    protected $fillable = [
        'schedule_id',
        'reservation_id',
        'participant_count',
        'status',
        'expires_at',
        'released_at',
    ];

    protected function casts(): array
    {
        return [
            'participant_count' => 'integer',
            'expires_at' => 'datetime',
            'released_at' => 'datetime',
        ];
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(Schedule::class, 'schedule_id');
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class, 'reservation_id');
    }
}
