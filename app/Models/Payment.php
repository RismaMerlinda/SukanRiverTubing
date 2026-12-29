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

    protected $appends = ['amount', 'customer_proof_url'];

    protected $fillable = [
        'reservation_id',
        'order_id',
        'payment_method',
        'payment_type',
        'total_amount',
        'amount_paid',
        'refund_amount',
        'refunded_at',
        'remaining_amount',
        'payment_status',
        'fraud_status',
        'transaction_code',
        'proof_file',
        'proof_path',
        'uploaded_at',
        'verified_at',
        'verified_by',
        'rejection_reason',
        'admin_note',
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
            'uploaded_at' => 'datetime',
            'verified_at' => 'datetime',
            'total_amount' => 'integer',
            'amount_paid' => 'integer',
            'refund_amount' => 'integer',
            'refunded_at' => 'datetime',
            'remaining_amount' => 'integer',
        ];
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class, 'reservation_id');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(Admin::class, 'verified_by');
    }

    public function histories(): HasMany
    {
        return $this->hasMany(PaymentHistory::class, 'payment_id')->orderByDesc('created_at');
    }

    public function getAmountAttribute(): int
    {
        return (int) $this->total_amount;
    }

    public static function signProofToken(string $reservationId, string $reservationCode, string $proofPath, int $timestamp = 0): string
    {
        return hash_hmac(
            'sha256',
            "{$reservationId}|{$reservationCode}|{$proofPath}|{$timestamp}",
            (string) config('app.key')
        );
    }

    public function getCustomerProofUrlAttribute(): ?string
    {
        if (!$this->proof_path) {
            return null;
        }

        $reservation = $this->relationLoaded('reservation')
            ? $this->getRelation('reservation')
            : $this->reservation()->select(['id', 'reservation_code'])->first();

        if (!$reservation) {
            return null;
        }

        $ts = $this->uploaded_at?->timestamp ?? 0;
        $sig = self::signProofToken((string) $reservation->id, (string) $reservation->reservation_code, (string) $this->proof_path, $ts);

        return "/api/reservations/" . rawurlencode($reservation->reservation_code) . "/proof?signature={$sig}";
    }
}
