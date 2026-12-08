<?php

namespace App\Http\Middleware;

use App\Models\Admin;
use App\Services\JwtService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class JwtAdminMiddleware
{
    public function __construct(
        protected JwtService $jwtService
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        $header = $request->header('Authorization');

        if (!$header || !str_starts_with($header, 'Bearer ')) {
            return response()->json([
                'success' => false,
                'message' => 'Token autentikasi tidak ditemukan.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $token = substr($header, 7);
        $payload = $this->jwtService->verifyToken($token);

        if (!$payload || !isset($payload->sub)) {
            return response()->json([
                'success' => false,
                'message' => 'Sesi login tidak valid atau telah kedaluwarsa.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        $payloadRole = strtolower((string) ($payload->role ?? ''));
        if (!in_array($payloadRole, ['admin', 'super_admin'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya admin yang memiliki izin akses.',
            ], Response::HTTP_FORBIDDEN);
        }

        $admin = Admin::find($payload->sub);
        if (!$admin) {
            return response()->json([
                'success' => false,
                'message' => 'Pengguna admin tidak ditemukan.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        if (!$admin->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Akun ini tidak memiliki role admin.',
            ], Response::HTTP_FORBIDDEN);
        }

        // Attach authenticated admin and token to the request
        $request->attributes->set('admin', $admin);
        $request->attributes->set('jwt_token', $token);

        return $next($request);
    }
}
