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

    protected function createEmptySchedule(string $time = '08:00', ?string $date = null): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date ?: now()->toDateString(),
            'time' => $time,
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);
    }

    // 1. Reservasi 1 orang pada sesi kosong berhasil.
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

        // Sisa kuota harus 6
        $schedResponse = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(1, $schedResponse->json('data.currentParticipants'));
        $this->assertEquals(6, $schedResponse->json('data.remaining'));
        $this->assertEquals('TERSEDIA', $schedResponse->json('data.availability'));
    }

    // 2. Reservasi 7 orang pada sesi kosong berhasil.
    public function test_reservation_7_people_on_empty_session_succeeds(): void
    {
        $schedule = $this->createEmptySchedule('09:00');

        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Rombongan Lengkap',
            'phone' => '081234567892',
            'participant_count' => 7,
            'payment_method' => 'FULL_PAYMENT',
        ]);

        $response->assertStatus(201);
        $this->assertEquals(7, $response->json('data.participant_count'));

        // Status sesi harus PENUH dan sisa slot 0
        $schedResponse = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(7, $schedResponse->json('data.currentParticipants'));
        $this->assertEquals(0, $schedResponse->json('data.remaining'));
        $this->assertEquals('PENUH', $schedResponse->json('data.availability'));
    }

    // 3. Reservasi 8 orang pada satu sesi ditolak.
    public function test_reservation_8_people_on_single_session_rejected(): void
    {
        $schedule = $this->createEmptySchedule('10:00');

        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Melebihi Kuota',
            'phone' => '081234567893',
            'participant_count' => 8,
            'payment_method' => 'FULL_PAYMENT',
        ]);

        $response->assertStatus(422);
    }

    // 4. Jika sudah terisi 5 orang, reservasi 2 orang berhasil.
    public function test_when_5_booked_booking_2_more_succeeds(): void
    {
        $schedule = $this->createEmptySchedule('11:00');

        // Pesan 5 orang pertama
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup A',
            'phone' => '081234567894',
            'participant_count' => 5,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        // Pesan 2 orang lagi
        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup B',
            'phone' => '081234567895',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ]);

        $response->assertStatus(201);

        // Sekarang total terisi 7 orang (penuh)
        $schedResponse = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(7, $schedResponse->json('data.currentParticipants'));
        $this->assertEquals(0, $schedResponse->json('data.remaining'));
        $this->assertEquals('PENUH', $schedResponse->json('data.availability'));
    }

    // 5. Jika sudah terisi 5 orang, reservasi 3 orang ditolak.
    public function test_when_5_booked_booking_3_more_rejected(): void
    {
        $schedule = $this->createEmptySchedule('13:00');

        // Pesan 5 orang
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup A',
            'phone' => '081234567896',
            'participant_count' => 5,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        // Coba pesan 3 orang (5 + 3 = 8 > 7)
        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup C',
            'phone' => '081234567897',
            'participant_count' => 3,
            'payment_method' => 'FULL_PAYMENT',
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
            ]);
    }

    // 6. Jika sesi sudah terisi 7 orang, reservasi baru ditolak.
    public function test_when_7_booked_new_reservation_rejected(): void
    {
        $schedule = $this->createEmptySchedule('14:00');

        // Pesan 7 orang (penuh)
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup Penuh',
            'phone' => '081234567898',
            'participant_count' => 7,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        // Coba pesan 1 orang lagi
        $response = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Peserta Tambahan',
            'phone' => '081234567899',
            'participant_count' => 1,
            'payment_method' => 'FULL_PAYMENT',
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
            ]);
    }

    // 7. Sesi lain tetap memiliki kapasitas sendiri sebanyak 7 orang.
    public function test_different_sessions_maintain_independent_capacity_of_7(): void
    {
        $schedule1 = $this->createEmptySchedule('08:00');
        $schedule2 = $this->createEmptySchedule('09:00');

        // Pesan 7 orang pada sesi 1 (08:00)
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule1->id,
            'name' => 'Grup Sesi 1',
            'phone' => '081234567801',
            'participant_count' => 7,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        // Sesi 2 (09:00) harus tetap memiliki kuota penuh 7 orang
        $sched2Response = $this->getJson("/api/schedules/{$schedule2->id}");
        $this->assertEquals(0, $sched2Response->json('data.currentParticipants'));
        $this->assertEquals(7, $sched2Response->json('data.remaining'));
        $this->assertEquals('TERSEDIA', $sched2Response->json('data.availability'));

        // Reservasi pada sesi 2 dapat dilakukan hingga 7 orang
        $res2 = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule2->id,
            'name' => 'Grup Sesi 2',
            'phone' => '081234567802',
            'participant_count' => 7,
            'payment_method' => 'ONSITE',
        ]);
        $res2->assertStatus(201);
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

    // 10. Dashboard admin menampilkan kapasitas yang benar (7 orang per sesi).
    public function test_admin_dashboard_displays_session_capacity_of_7(): void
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
