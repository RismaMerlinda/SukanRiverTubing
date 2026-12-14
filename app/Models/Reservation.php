<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Reservation extends Model
{
    use HasUuids;

    protected $table = 'reservations';

    protected $fillable = [
        'reservation_code',
        'schedule_id',
        'name',
        'phone',
        'whatsapp_opt_in',
        'email',
        'participant_count',
        'payment_participant_count',
        'grouping_option',
        'reservation_status',
        'hold_expires_at',
        'confirmed_at',
        'late_payment_conflict',
        'grouping_status',
        'total_price',
        'actual_participant_count',
    ];

    protected function casts(): array
    {
        return [
            'whatsapp_opt_in' => 'boolean',
            'hold_expires_at' => 'datetime',
            'confirmed_at' => 'datetime',
            'late_payment_conflict' => 'boolean',
            'participant_count' => 'integer',
            'payment_participant_count' => 'integer',
            'total_price' => 'integer',
            'actual_participant_count' => 'integer',
        ];
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(Schedule::class, 'schedule_id');
    }

    public function payment(): HasOne
    {
        return $this->hasOne(Payment::class, 'reservation_id');
    }

    public function paymentTransactions(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class, 'reservation_id');
    }

    public function latestTransaction(): HasOne
    {
        return $this->hasOne(PaymentTransaction::class, 'reservation_id')->latestOfMany(['created_at', 'id']);
    }

    public function slotHold(): HasOne
    {
        return $this->hasOne(SlotHold::class, 'reservation_id');
    }

    public function notificationLogs(): HasMany
    {
        return $this->hasMany(NotificationLog::class, 'reservation_id');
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
