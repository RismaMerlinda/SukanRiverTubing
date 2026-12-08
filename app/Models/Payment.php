<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Payment extends Model
{
    use HasUuids;

    protected $table = 'payments';

    protected $fillable = [
        'reservation_id',
        'order_id',
        'payment_method',
        'payment_type',
        'total_amount',
        'amount_paid',
        'remaining_amount',
        'payment_status',
        'fraud_status',
        'transaction_code',
        'transaction_id',
        'snap_token',
        'paid_at',
        'expired_at',
    ];

    protected function casts(): array
    {
        return [
            'paid_at' => 'datetime',
            'expired_at' => 'datetime',
            'total_amount' => 'integer',
            'amount_paid' => 'integer',
            'remaining_amount' => 'integer',
        ];
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class, 'reservation_id');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(PaymentHistory::class, 'payment_id');
    }
}
