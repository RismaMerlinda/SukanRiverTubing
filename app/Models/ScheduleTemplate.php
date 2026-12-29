<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ScheduleTemplate extends Model
{
    use HasUuids;

    protected $table = 'schedule_templates';

    protected $fillable = [
        'name',
        'is_active',
        'start_date',
        'end_date',
        'operational_days',
        'mode',
        'open_time',
        'close_time',
        'interval_minutes',
        'break_periods',
        'custom_times',
        'session_configs',
        'session_capacity',
        'daily_capacity',
        'excluded_dates',
        'auto_extend_enabled',
        'auto_extend_days',
        'notes',
        'created_by',
        'created_by_name',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'operational_days' => 'array',
            'interval_minutes' => 'integer',
            'break_periods' => 'array',
            'custom_times' => 'array',
            'session_configs' => 'array',
            'session_capacity' => 'integer',
            'daily_capacity' => 'integer',
            'excluded_dates' => 'array',
            'auto_extend_enabled' => 'boolean',
            'auto_extend_days' => 'integer',
        ];
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(Schedule::class, 'template_id');
    }
}
