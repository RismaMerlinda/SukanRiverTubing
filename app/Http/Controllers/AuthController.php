<?php

namespace App\Http\Controllers;

use App\Models\Admin;
use App\Services\JwtService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function __construct(
        protected JwtService $jwtService
    ) {}

    public function login(Request $request): JsonResponse
    {
        $identifier = trim((string) (
            $request->input('login')
            ?? $request->input('email')
            ?? $request->input('username')
            ?? ''
        ));
        $password = (string) ($request->input('password') ?? '');

        if ($identifier === '' || $password === '') {
            return response()->json([
                'success' => false,
                'message' => 'Username atau email dan password wajib diisi.',
            ], 422);
        }

        $admin = Admin::where('email', $identifier)
            ->orWhere('username', $identifier)
            ->first();

        if (!$admin || !Hash::check($password, $admin->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Username/email atau password yang Anda masukkan salah.',
            ], 401);
        }

        if (!$admin->isAdmin()) {
            return response()->json([
                'success' => false,
                'message' => 'Akses ditolak. Hanya akun admin yang diizinkan masuk.',
            ], 403);
        }

        $tokenData = $this->jwtService->generateToken($admin);

        return response()->json([
            'success' => true,
            'message' => 'Login berhasil.',
            'data' => $tokenData,
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->attributes->get('jwt_token');
        if ($token) {
            $this->jwtService->invalidateToken($token);
        }

        return response()->json([
            'success' => true,
            'message' => 'Logout berhasil.',
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $admin = $request->attributes->get('admin');

        return response()->json([
            'success' => true,
            'data' => [
                'id' => $admin->id,
                'username' => $admin->username,
                'email' => $admin->email,
                'name' => $admin->name,
                'role' => $admin->role ?? 'admin',
            ],
        ]);
    }
}
