<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_login_with_email_and_receive_jwt(): void
    {
        Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin',
            'name' => 'Admin Sukan',
            'email' => 'admin@sukanrivertubing.com',
            'password' => Hash::make('admin123'),
            'role' => 'admin',
        ]);

        $response = $this->postJson('/api/admin/login', [
            'email' => 'admin@sukanrivertubing.com',
            'password' => 'admin123',
        ]);

        $response->assertStatus(200)
            ->assertJsonStructure([
                'success',
                'data' => [
                    'token',
                    'token_type',
                    'expires_in',
                    'admin' => ['id', 'username', 'email', 'name', 'role'],
                ],
            ])
            ->assertJsonPath('data.admin.role', 'admin');

        $token = $response->json('data.token');

        // Test protected route
        $meResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/admin/me');

        $meResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'email' => 'admin@sukanrivertubing.com',
                    'role' => 'admin',
                ],
            ]);
    }

    public function test_admin_can_login_with_username(): void
    {
        Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'adminsukan',
            'name' => 'Admin Sukan',
            'email' => 'admin@sukanrivertubing.com',
            'password' => Hash::make('secret123'),
            'role' => 'admin',
        ]);

        $response = $this->postJson('/api/admin/login', [
            'login' => 'adminsukan',
            'password' => 'secret123',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.admin.username', 'adminsukan');
    }

    public function test_login_validates_empty_credentials(): void
    {
        $response = $this->postJson('/api/admin/login', [
            'login' => '',
            'password' => '',
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);
    }

    public function test_login_rejects_invalid_credentials(): void
    {
        Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin',
            'name' => 'Admin Sukan',
            'email' => 'admin@sukanrivertubing.com',
            'password' => Hash::make('admin123'),
            'role' => 'admin',
        ]);

        $response = $this->postJson('/api/admin/login', [
            'login' => 'admin',
            'password' => 'wrong-password',
        ]);

        $response->assertStatus(401)
            ->assertJsonPath('success', false);
    }

    public function test_non_admin_role_is_rejected_at_login_and_middleware(): void
    {
        $nonAdmin = Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'visitor',
            'name' => 'Pengunjung Biasa',
            'email' => 'visitor@example.com',
            'password' => Hash::make('secret123'),
            'role' => 'user',
        ]);

        $loginResponse = $this->postJson('/api/admin/login', [
            'login' => 'visitor@example.com',
            'password' => 'secret123',
        ]);

        $loginResponse->assertStatus(403)
            ->assertJsonPath('success', false);

        // Even with a forged/issued token carrying non-admin role, middleware must reject
        $jwtService = app(JwtService::class);
        $tokenData = $jwtService->generateToken($nonAdmin);

        $meResponse = $this->withHeader('Authorization', 'Bearer ' . $tokenData['token'])
            ->getJson('/api/admin/me');

        $meResponse->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    public function test_unauthorized_without_jwt(): void
    {
        $this->getJson('/api/admin/me')->assertStatus(401);
        $this->getJson('/api/admin/stats')->assertStatus(401);
    }

    public function test_logout_invalidates_jwt_token(): void
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin',
            'name' => 'Admin Sukan',
            'email' => 'admin@sukanrivertubing.com',
            'password' => Hash::make('admin123'),
            'role' => 'admin',
        ]);

        $token = app(JwtService::class)->generateToken($admin)['token'];

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/admin/logout')
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/admin/me')
            ->assertStatus(401);
    }
}
