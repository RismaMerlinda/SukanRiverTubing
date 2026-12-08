<?php

namespace App\Services;

use App\Models\Admin;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Illuminate\Support\Facades\Cache;
use Throwable;

class JwtService
{
    protected string $secret;
    protected string $algo;
    protected int $ttl;

    public function __construct()
    {
        $this->secret = config('app.jwt_secret', env('JWT_SECRET', 'sukan_river_tubing_jwt_secret_key_default_2026'));
        $this->algo = 'HS256';
        $this->ttl = (int) env('JWT_EXPIRATION', 86400); // 24 hours default
    }

    public function generateToken(Admin $admin): array
    {
        $issuedAt = time();
        $expiresAt = $issuedAt + $this->ttl;
        $tokenId = bin2hex(random_bytes(16));

        $role = $admin->role ?? 'admin';

        $payload = [
            'jti' => $tokenId,
            'sub' => $admin->id,
            'username' => $admin->username,
            'email' => $admin->email,
            'name' => $admin->name,
            'role' => $role,
            'iat' => $issuedAt,
            'exp' => $expiresAt,
        ];

        $token = JWT::encode($payload, $this->secret, $this->algo);

        return [
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_in' => $this->ttl,
            'expires_at' => date('c', $expiresAt),
            'admin' => [
                'id' => $admin->id,
                'username' => $admin->username,
                'email' => $admin->email,
                'name' => $admin->name,
                'role' => $role,
            ],
        ];
    }

    public function verifyToken(string $token): ?object
    {
        try {
            $decoded = JWT::decode($token, new Key($this->secret, $this->algo));

            // Check if token was blacklisted/invalidated
            if (isset($decoded->jti) && Cache::has('jwt_blacklist_'.$decoded->jti)) {
                return null;
            }

            return $decoded;
        } catch (Throwable) {
            return null;
        }
    }

    public function invalidateToken(string $token): void
    {
        try {
            $decoded = JWT::decode($token, new Key($this->secret, $this->algo));
            if (isset($decoded->jti)) {
                $remainingTtl = max(1, $decoded->exp - time());
                Cache::put('jwt_blacklist_'.$decoded->jti, true, $remainingTtl);
            }
        } catch (Throwable) {
            // Token is already invalid, no further action needed
        }
    }
}
