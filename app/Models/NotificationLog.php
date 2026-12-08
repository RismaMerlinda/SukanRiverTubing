<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationLog extends Model
{
    use HasUuids;

    protected $table = 'notification_logs';

    protected $fillable = [
        'reservation_id',
        'notification_type',
        'recipient',
        'provider_message_id',
        'delivery_status',
        'retry_count',
        'error_message',
        'payload',
        'sent_at',
    ];

    protected function casts(): array
    {
        return [
            'retry_count' => 'integer',
            'payload' => 'array',
            'sent_at' => 'datetime',
        ];
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class, 'reservation_id');
    }
}
