<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CapacityAndPaymentTest extends TestCase
{
    use RefreshDatabase;

    protected function createEmptySchedule(string $time = '08:00', ?string $date = null, string $status = 'AKTIF'): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date ?: now()->toDateString(),
            'time' => $time,
            'capacity' => 7,
            'status' => $status,
        ]);
    }

    // 1. Reservasi 1 orang pada sesi dengan kuota awal 7 berhasil (sisa 6).
    public function test_reservation_1_person_on_empty_session_succeeds(): void
    {
        $schedule = $this->createEmptySchedule('08:00');

        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Peserta Satu',
            'phone' => '081234567891',
            'participant_count' => 1,
            'payment_method' => 'FULL_PAYMENT',
        ]);

        $response->assertStatus(201);
        $this->assertEquals(1, $response->json('data.participant_count'));

        $schedResponse = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(7, $schedResponse->json('data.capacity'));
        $this->assertEquals(1, $schedResponse->json('data.currentParticipants'));
        $this->assertEquals(6, $schedResponse->json('data.remaining'));
        $this->assertEquals('TERSEDIA', $schedResponse->json('data.availability'));
    }

    // 2. Reservasi 7 orang memenuhi kuota awal 7 dan menandai sesi PENUH.
    public function test_reservation_7_people_fills_default_quota_7(): void
    {
        $schedule = $this->createEmptySchedule('09:00');

        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Rombongan Tujuh',
            'phone' => '081234567892',
            'participant_count' => 7,
            'payment_method' => 'FULL_PAYMENT',
        ]);
        $response->assertStatus(201)
            ->assertJsonPath('data.grouping_status', 'KELOMPOK_LENGKAP');

        $schedResponse = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(7, $schedResponse->json('data.currentParticipants'));
        $this->assertEquals(0, $schedResponse->json('data.remaining'));
        $this->assertEquals('PENUH', $schedResponse->json('data.availability'));
    }

    // 3. Reservasi melebihi kuota sesi (8 pada kuota 7) ditolak, serta 5+2 berhasil dan 5+3 ditolak.
    public function test_session_quota_blocks_overbooking_and_tracks_remaining(): void
    {
        $schedule = $this->createEmptySchedule('10:00');

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Melebihi Kuota',
            'phone' => '081234567893',
            'participant_count' => 8,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(422);

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup 5',
            'phone' => '081234567894',
            'participant_count' => 5,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup 3 Over',
            'phone' => '081234567895',
            'participant_count' => 3,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(422);

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup 2 Pas',
            'phone' => '081234567896',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Penuh 1 Orang',
            'phone' => '081234567897',
            'participant_count' => 1,
            'payment_method' => 'ONSITE',
        ])->assertStatus(422);
    }

    // 4. Sesi berbeda menjaga kuota masing-masing dan sesi tertutup ditolak.
    public function test_different_sessions_maintain_independent_quota_and_closed_rejected(): void
    {
        $schedule1 = $this->createEmptySchedule('08:00');
        $schedule2 = $this->createEmptySchedule('09:00');
        $closed = $this->createEmptySchedule('10:00', null, 'TIDAK_AKTIF');

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule1->id,
            'name' => 'Grup Sesi 1',
            'phone' => '081234567801',
            'participant_count' => 7,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        $sched2Response = $this->getJson("/api/schedules/{$schedule2->id}");
        $this->assertEquals(0, $sched2Response->json('data.currentParticipants'));
        $this->assertEquals(7, $sched2Response->json('data.remaining'));
        $this->assertEquals('TERSEDIA', $sched2Response->json('data.availability'));

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule2->id,
            'name' => 'Grup Sesi 2',
            'phone' => '081234567802',
            'participant_count' => 7,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        $this->postJson('/api/reservations', [
            'schedule_id' => $closed->id,
            'name' => 'Coba Sesi Tutup',
            'phone' => '081234567894',
            'participant_count' => 2,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(422);
    }

    // 8. Tidak ada lagi pilihan atau perhitungan DP 50% (DP ditolak).
    public function test_dp_payment_method_rejected(): void
    {
        $schedule = $this->createEmptySchedule('10:00');

        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Tes DP',
            'phone' => '081234567803',
            'participant_count' => 2,
            'payment_method' => 'DP',
        ]);

        // Harus ditolak dengan validasi error karena DP tidak ada dalam daftar yang diizinkan
        $response->assertStatus(422);
    }

    // 9. Metode pembayaran lain yang masih digunakan tetap berfungsi (FULL_PAYMENT dan ONSITE).
    public function test_active_payment_methods_work_properly(): void
    {
        $schedule = $this->createEmptySchedule('11:00');

        // Test FULL_PAYMENT
        $resFull = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Bayar Lunas',
            'phone' => '081234567804',
            'participant_count' => 2,
            'payment_method' => 'FULL_PAYMENT',
        ]);
        $resFull->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'payment' => [
                        'payment_method' => 'FULL_PAYMENT',
                        'total_amount' => 50000,
                    ],
                ],
            ]);

        // Test ONSITE (Bayar di tempat)
        $resOnsite = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Bayar Di Lokasi',
            'phone' => '081234567805',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ]);
        $resOnsite->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'payment' => [
                        'payment_method' => 'ONSITE',
                        'total_amount' => 75000,
                    ],
                ],
            ]);
    }

    // 10. Dashboard admin menampilkan jumlah peserta terdaftar tanpa batas kapasitas buatan.
    public function test_admin_dashboard_displays_registered_participants_without_capacity(): void
    {
        $today = now()->toDateString();
        $schedule = $this->createEmptySchedule('08:00', $today);

        // Buat 3 peserta
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Peserta Dashboard',
            'phone' => '081234567806',
            'participant_count' => 3,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        // Buat token admin
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'name' => 'Admin Sukan',
            'email' => 'admin_test@sukanrivertubing.com',
            'password' => bcrypt('password123'),
            'role' => 'SUPER_ADMIN',
        ]);

        $jwtService = new JwtService();
        $tokenData = $jwtService->generateToken($admin);
        $token = $tokenData['token'];

        $response = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/stats');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ]);

        $todaySchedules = $response->json('data.today_schedules');
        $this->assertNotEmpty($todaySchedules);

        $session08 = collect($todaySchedules)->firstWhere('time', '08:00');
        $this->assertNotNull($session08);
        $this->assertEquals(7, $session08['capacity']);
        $this->assertEquals(3, $session08['booked']);
        $this->assertEquals(4, $session08['remaining']);
        $this->assertEquals('TERSEDIA', $session08['status']);
    }
}
