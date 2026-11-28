<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GroupStatusHistory extends Model
{
    use HasUuids;

    protected $table = 'group_status_histories';

    protected $fillable = [
        'group_id',
        'change_type',
        'previous_status',
        'new_status',
        'changed_by',
        'note',
    ];

    public function group(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'group_id');
    }
}
