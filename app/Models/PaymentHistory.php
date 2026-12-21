<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PaymentHistory extends Model
{
    use HasUuids;

    protected $table = 'payment_histories';

    protected $fillable = [
        'payment_id',
        'amount',
        'type',
        'payment_method',
        'transaction_code',
        'proof_file',
        'proof_path',
        'uploaded_at',
        'acted_by',
        'rejection_reason',
        'note',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'uploaded_at' => 'datetime',
        ];
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'acted_by');
    }
}
