<?php

namespace Tests\Feature;

use App\Models\Admin;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_login_and_receive_jwt(): void
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'name' => 'Admin Sukan',
            'email' => 'admin@sukanrivertubing.com',
            'password' => Hash::make('admin123'),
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
                    'admin' => ['id', 'email', 'name'],
                ],
            ]);

        $token = $response->json('data.token');

        // Test protected route
        $meResponse = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/admin/me');

        $meResponse->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'email' => 'admin@sukanrivertubing.com',
                ],
            ]);
    }

    public function test_unauthorized_without_jwt(): void
    {
        $response = $this->getJson('/api/admin/me');
        $response->assertStatus(401);
    }
}
