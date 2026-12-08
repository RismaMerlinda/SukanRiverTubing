<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Admin extends Model
{
    use HasUuids;

    protected $table = 'admins';

    protected $fillable = [
        'username',
        'email',
        'password',
        'name',
        'role',
    ];

    protected $attributes = [
        'role' => 'admin',
    ];

    protected $hidden = [
        'password',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
        ];
    }

    public function isAdmin(): bool
    {
        $role = strtolower((string) ($this->role ?? 'admin'));
        return in_array($role, ['admin', 'super_admin'], true);
    }
}
