<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Guide extends Model
{
    use HasUuids;

    protected $table = 'guides';

    protected $fillable = [
        'guide_code',
        'name',
        'phone',
        'rate',
        'status',
        'notes',
    ];

    public function assignments(): HasMany
    {
        return $this->hasMany(GuideAssignment::class, 'guide_id');
    }
}
