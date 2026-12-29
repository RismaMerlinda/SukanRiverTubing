<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExpenseHistory extends Model
{
    use HasUuids;

    protected $table = 'expense_histories';

    protected $fillable = [
        'expense_id',
        'action_type',
        'previous_amount',
        'new_amount',
        'previous_status',
        'new_status',
        'note',
        'admin_id',
        'admin_name',
    ];

    protected function casts(): array
    {
        return [
            'previous_amount' => 'integer',
            'new_amount' => 'integer',
        ];
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class, 'expense_id');
    }
}
