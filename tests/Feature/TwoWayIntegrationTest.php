<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Group;
use App\Models\Guide;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class TwoWayIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function createAdminToken(): array
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'name' => 'Admin Pengelola',
            'email' => 'admin_e2e_' . Str::random(5) . '@sukanrivertubing.com',
            'password' => bcrypt('password123'),
        ]);

        return [$admin, (new JwtService())->generateToken($admin)['token']];
    }

    protected function createSchedule(string $time = '09:00', int $capacity = 7, string $status = 'AKTIF'): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->addDay()->toDateString(),
            'time' => $time,
            'capacity' => $capacity,
            'status' => $status,
        ]);
    }

    public function test_user_cod_reservation_admin_confirm_verify_dashboard_and_pdf_ticket(): void
    {
        [, $token] = $this->createAdminToken();
        $schedule = $this->createSchedule('09:00');

        // 1. User membuat reservasi COD/ONSITE
        $bookRes = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Rina Maharani',
            'phone' => '081233445566',
            'email' => 'rina@example.com',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ]);
        $bookRes->assertStatus(201);

        $resId = $bookRes->json('data.id');
        $resCode = $bookRes->json('data.reservation_code');
        $paymentId = $bookRes->json('data.payment.id');

        // 2. Data reservasi muncul di Admin & slot berkurang di User
        $adminList = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/reservations');
        $adminList->assertStatus(200);
        $this->assertTrue(collect($adminList->json('data'))->contains('id', $resId));

        $schedCheck = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(3, $schedCheck->json('data.currentParticipants'));
        $this->assertEquals(4, $schedCheck->json('data.remaining'));

        // 3. Admin mengonfirmasi reservasi -> User check sees TERKONFIRMASI
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/reservations/{$resId}/status", [
                'reservation_status' => 'TERKONFIRMASI',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.reservation_status', 'TERKONFIRMASI');

        $userCheck = $this->getJson("/api/reservations/check?query={$resCode}");
        $userCheck->assertStatus(200);
        $this->assertEquals('TERKONFIRMASI', $userCheck->json('data.0.reservation_status'));

        // 4. Admin verifikasi COD -> payment & payment_transactions PAID, Dashboard stats & revenue update
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/verify-cod", [
                'note' => 'Diterima tunai di basecamp',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'PAID');

        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'payment_status' => 'PAID',
        ]);
        $this->assertDatabaseHas('payment_transactions', [
            'reservation_id' => $resId,
            'payment_status' => 'PAID',
            'gross_amount' => 75000,
        ]);

        $stats = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/stats');
        $stats->assertStatus(200);
        $this->assertEquals(75000, $stats->json('data.total_revenue'));
        $this->assertEquals(1, $stats->json('data.total_reservations'));
        $this->assertGreaterThanOrEqual(1, count($stats->json('data.recent_transactions')));

        // 5. User dapat mengunduh e-ticket PDF setelah pembayaran lunas
        $pdfRes = $this->get("/api/reservations/{$resCode}/ticket");
        $pdfRes->assertStatus(200);
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('content-type'));
    }

    public function test_online_reservation_fails_cleanly_before_db_write_if_midtrans_unconfigured(): void
    {
        Config::set('services.midtrans.server_key', '');
        Config::set('services.midtrans.client_key', '');

        $schedule = $this->createSchedule('10:00');

        $res = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'No Gateway',
            'phone' => '081211112222',
            'participant_count' => 2,
            'payment_method' => 'MIDTRANS',
        ]);

        $res->assertStatus(422);
        $this->assertEquals(0, Reservation::count());
        $this->assertEquals(0, Payment::count());
        $this->assertEquals(0, PaymentTransaction::count());
    }

    public function test_admin_schedule_updates_and_inactive_toggle_sync_to_public(): void
    {
        [, $token] = $this->createAdminToken();
        $schedule = $this->createSchedule('11:00', 7, 'AKTIF');

        // Booking 3 peserta dulu
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Pemesan Awal',
            'phone' => '081277778888',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        // Tidak boleh turunkan kapasitas di bawah terisi (3)
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson("/api/admin/schedules/{$schedule->id}", ['capacity' => 2])
            ->assertStatus(422);

        // Admin turunkan kapasitas ke 5 -> User melihat remaining 2
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson("/api/admin/schedules/{$schedule->id}", ['capacity' => 5])
            ->assertStatus(200);

        $publicDetail = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(5, $publicDetail->json('data.capacity'));
        $this->assertEquals(2, $publicDetail->json('data.remaining'));

        // Admin tidak bisa hapus jadwal yang masih punya reservasi aktif
        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson("/api/admin/schedules/{$schedule->id}")
            ->assertStatus(422);

        // Admin nonaktifkan jadwal -> hilang dari GET /api/schedules publik & ditolak saat booking
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson("/api/admin/schedules/{$schedule->id}", ['status' => 'TIDAK_AKTIF'])
            ->assertStatus(200);

        $publicList = $this->getJson('/api/schedules?date=' . $schedule->date);
        $this->assertFalse(collect($publicList->json('data'))->contains('id', $schedule->id));

        $adminList = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/schedules?date=' . $schedule->date);
        $this->assertTrue(collect($adminList->json('data'))->contains('id', $schedule->id));

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Pemesan Telat',
            'phone' => '081277779999',
            'participant_count' => 1,
            'payment_method' => 'ONSITE',
        ])->assertStatus(422);
    }

    public function test_change_requests_reschedule_participants_cancel_and_reject_sync_two_way(): void
    {
        [, $token] = $this->createAdminToken();
        $schedA = $this->createSchedule('08:00', 7, 'AKTIF');
        $schedB = $this->createSchedule('13:00', 7, 'AKTIF');

        // User buat reservasi 2 orang di sesi 08:00
        $book = $this->postJson('/api/reservations', [
            'schedule_id' => $schedA->id,
            'name' => 'Budi Santoso',
            'phone' => '081355556666',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);
        $resId = $book->json('data.id');
        $resCode = $book->json('data.reservation_code');

        // 1. User ajukan RESCHEDULE -> Admin setujui dengan new_schedule_id ke schedB
        $reqResched = $this->postJson('/api/change-requests', [
            'reservation_id' => $resId,
            'type' => 'RESCHEDULE',
            'requested_change' => 'Pindah ke sesi 13:00',
            'reason' => 'Terjebak macet',
        ])->assertStatus(201);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson('/api/admin/change-requests/' . $reqResched->json('data.id'), [
                'status' => 'APPROVED',
                'admin_note' => 'Dipindahkan ke 13:00 WIB',
                'new_schedule_id' => $schedB->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'APPROVED');

        // Slot schedA pulih ke 7, schedB berkurang 2 -> remaining 5
        $this->assertEquals(7, $this->getJson("/api/schedules/{$schedA->id}")->json('data.remaining'));
        $this->assertEquals(5, $this->getJson("/api/schedules/{$schedB->id}")->json('data.remaining'));

        // 2. User ajukan CHANGE_PARTICIPANTS ke 4 orang -> Admin setujui dengan new_participant_count=4
        $reqPart = $this->postJson('/api/change-requests', [
            'reservation_id' => $resId,
            'type' => 'CHANGE_PARTICIPANTS',
            'requested_change' => 'Tambah jadi 4 orang',
        ])->assertStatus(201);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson('/api/admin/change-requests/' . $reqPart->json('data.id'), [
                'status' => 'APPROVED',
                'admin_note' => 'Peserta diperbarui jadi 4 orang',
                'new_participant_count' => 4,
            ])
            ->assertStatus(200);

        $this->assertEquals(3, $this->getJson("/api/schedules/{$schedB->id}")->json('data.remaining'));
        $check = $this->getJson("/api/reservations/check?query={$resCode}");
        $this->assertEquals(4, $check->json('data.0.participant_count'));
        $this->assertEquals(100000, $check->json('data.0.total_price'));

        // 3. User ajukan CANCEL -> Admin REJECT dulu untuk cek catatan penolakan muncul di User
        $reqReject = $this->postJson('/api/change-requests', [
            'reservation_id' => $resId,
            'type' => 'CANCEL',
            'requested_change' => 'Batal berangkat',
        ])->assertStatus(201);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson('/api/admin/change-requests/' . $reqReject->json('data.id'), [
                'status' => 'REJECTED',
                'admin_note' => 'Pembatalan H-0 ditolak sesuai ketentuan',
            ])
            ->assertStatus(200);

        // User check melihat riwayat change_requests + admin_note
        $checkAfterReject = $this->getJson("/api/reservations/check?query={$resCode}");
        $this->assertEquals(4, $checkAfterReject->json('data.0.participant_count'));
        $this->assertCount(3, $checkAfterReject->json('data.0.change_requests'));

        // 4. Admin setujui CANCEL baru -> status reservasi BATAL, payment CANCELLED, kapasitas pulih 7
        $reqCancel = $this->postJson('/api/change-requests', [
            'reservation_id' => $resId,
            'type' => 'CANCEL',
            'requested_change' => 'Batal final',
        ])->assertStatus(201);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson('/api/admin/change-requests/' . $reqCancel->json('data.id'), [
                'status' => 'APPROVED',
                'admin_note' => 'Disetujui batal',
            ])
            ->assertStatus(200);

        $this->assertDatabaseHas('reservations', [
            'id' => $resId,
            'reservation_status' => 'BATAL',
        ]);
        $this->assertDatabaseHas('payments', [
            'reservation_id' => $resId,
            'payment_status' => 'CANCELLED',
        ]);
        $this->assertDatabaseHas('payment_transactions', [
            'reservation_id' => $resId,
            'payment_status' => 'CANCELLED',
        ]);
        $this->assertEquals(7, $this->getJson("/api/schedules/{$schedB->id}")->json('data.remaining'));
    }

    public function test_admin_cancel_and_overpayment_guards(): void
    {
        [, $token] = $this->createAdminToken();
        $schedule = $this->createSchedule('14:00');

        $book = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Dewi Lestari',
            'phone' => '081344445555',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);
        $resId = $book->json('data.id');
        $paymentId = $book->json('data.payment.id');

        // Overpayment (total 50000, kirim 60000) harus ditolak 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/record", [
                'amount' => 60000,
                'payment_method' => 'ONSITE',
            ])
            ->assertStatus(422);

        // Bayar pas 50000 sukses -> bayar kedua kali (double payment) harus ditolak 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/record", [
                'amount' => 50000,
                'payment_method' => 'ONSITE',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'PAID');

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/record", [
                'amount' => 10000,
                'payment_method' => 'ONSITE',
            ])
            ->assertStatus(422);

        // Admin cancel reservasi lain melepaskan slot dan mengubah payment/transactions jadi CANCELLED
        $book2 = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Eko Prasetyo',
            'phone' => '081366667777',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);
        $res2Id = $book2->json('data.id');

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/reservations/{$res2Id}/status", [
                'reservation_status' => 'BATAL',
            ])
            ->assertStatus(200);

        $this->assertDatabaseHas('payments', [
            'reservation_id' => $res2Id,
            'payment_status' => 'CANCELLED',
        ]);
        $this->assertDatabaseHas('payment_transactions', [
            'reservation_id' => $res2Id,
            'payment_status' => 'CANCELLED',
        ]);
        // Tinggal 2 peserta dari Dewi
        $this->assertEquals(2, $this->getJson("/api/schedules/{$schedule->id}")->json('data.currentParticipants'));
    }

    public function test_grouping_and_guide_lifecycle_enforces_rules_and_releases_guide(): void
    {
        [, $token] = $this->createAdminToken();
        $schedA = $this->createSchedule('08:00');
        $schedB = $this->createSchedule('10:00');

        $resA = $this->postJson('/api/reservations', [
            'schedule_id' => $schedA->id,
            'name' => 'Rombongan 5',
            'phone' => '081411112222',
            'participant_count' => 5,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        $resB = $this->postJson('/api/reservations', [
            'schedule_id' => $schedB->id,
            'name' => 'Rombongan Lain',
            'phone' => '081411113333',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        $resA2 = $this->postJson('/api/reservations', [
            'schedule_id' => $schedA->id,
            'name' => 'Rombongan Tambah 3',
            'phone' => '081411114444',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        // Buat kloter di schedA
        $groupRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups', ['schedule_id' => $schedA->id])
            ->assertStatus(201);
        $groupId = $groupRes->json('data.id');

        // Masukkan reservasi schedB ke kloter schedA -> ditolak 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/member', [
                'group_id' => $groupId,
                'reservation_id' => $resB->json('data.id'),
            ])
            ->assertStatus(422);

        // Masukkan 5 org + 2 org -> total 7 org -> group status menjadi LENGKAP
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/member', [
                'group_id' => $groupId,
                'reservation_id' => $resA->json('data.id'),
            ])
            ->assertStatus(201);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/member', [
                'group_id' => $groupId,
                'reservation_id' => $resA2->json('data.id'),
            ])
            ->assertStatus(201);

        $this->assertEquals('LENGKAP', Group::findOrFail($groupId)->status);

        // Duplikat member ditolak 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/member', [
                'group_id' => $groupId,
                'reservation_id' => $resA->json('data.id'),
            ])
            ->assertStatus(422);

        // Buat guide & tugaskan ke kloter
        $guideRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/guides', [
                'name' => 'Pemandu Joko',
                'phone' => '081500001111',
                'rate' => 120000,
            ])
            ->assertStatus(201);
        $guideId = $guideRes->json('data.id');

        $assignRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $guideId,
                'group_id' => $groupId,
                'schedule_id' => $schedA->id,
                'assignment_date' => $schedA->date,
                'start_time' => $schedA->time,
                'participant_count' => 7,
            ])
            ->assertStatus(201);

        $this->assertEquals('DITUGASKAN', Guide::findOrFail($guideId)->status);

        // Penugasan duplikat ke kloter/jadwal sama ditolak 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $guideId,
                'group_id' => $groupId,
                'schedule_id' => $schedA->id,
                'assignment_date' => $schedA->date,
                'start_time' => $schedA->time,
                'participant_count' => 7,
            ])
            ->assertStatus(422);

        // Kloter DONE -> status SELESAI, assignment SELESAI, dan Guide kembali TERSEDIA
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/groups/{$groupId}/status", [
                'progress_status' => 'DONE',
            ])
            ->assertStatus(200);

        $this->assertEquals('SELESAI', Group::findOrFail($groupId)->status);
        $this->assertEquals('TERSEDIA', Guide::findOrFail($guideId)->status);

        $this->assertDatabaseHas('guide_assignments', [
            'id' => $assignRes->json('data.id'),
            'assignment_status' => 'SELESAI',
        ]);
    }

    public function test_backfill_payment_transactions_migration_is_idempotent(): void
    {
        $schedule = $this->createSchedule('15:00');
        $res = Reservation::create([
            'id' => (string) Str::uuid(),
            'reservation_code' => 'SRT-LEGACY-001',
            'schedule_id' => $schedule->id,
            'name' => 'Data Lama',
            'phone' => '081200009999',
            'participant_count' => 2,
            'payment_participant_count' => 2,
            'grouping_option' => 'JOIN_GROUP',
            'total_price' => 50000,
            'reservation_status' => 'TERKONFIRMASI',
            'grouping_status' => 'MENUNGGU_PENGELOMPOKAN',
        ]);
        Payment::create([
            'id' => (string) Str::uuid(),
            'reservation_id' => $res->id,
            'transaction_code' => 'PAY-LEGACY-001',
            'payment_method' => 'ONSITE',
            'total_amount' => 50000,
            'amount_paid' => 50000,
            'remaining_amount' => 0,
            'payment_status' => 'PAID',
            'paid_at' => now(),
        ]);

        $migration = require database_path('migrations/2026_12_14_000001_backfill_payment_transactions_from_payments.php');
        $migration->up();
        $migration->up();

        $this->assertEquals(1, PaymentTransaction::where('reservation_id', $res->id)->count());
        $this->assertDatabaseHas('payment_transactions', [
            'reservation_id' => $res->id,
            'order_id' => 'PAY-LEGACY-001',
            'gross_amount' => 50000,
            'payment_status' => 'PAID',
            'transaction_id' => null,
            'snap_token' => null,
        ]);
    }

    public function test_core_api_custom_checkout_va_channel_switch_qris_and_webhook_settlement(): void
    {
        [, $token] = $this->createAdminToken();
        $schedule = $this->createSchedule('11:00');

        // 1. Config endpoint lists Core API enabled & channels without exposing server_key
        $cfgRes = $this->getJson('/api/payments/midtrans/config')->assertStatus(200);
        $this->assertTrue($cfgRes->json('data.core_api_enabled'));
        $channels = collect($cfgRes->json('data.available_channels'))->pluck('id');
        $this->assertTrue($channels->contains('qris'));
        $this->assertTrue($channels->contains('bca_va'));
        $this->assertTrue($channels->contains('gopay'));
        $this->assertTrue($channels->contains('mandiri_bill'));

        // 2. Create reservation with checkout_mode=core_api (no Snap token created)
        $bookRes = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Sari Custom Checkout',
            'phone' => '081288887777',
            'participant_count' => 3,
            'payment_method' => 'MIDTRANS',
            'checkout_mode' => 'core_api',
        ])->assertStatus(201);

        $resId = $bookRes->json('data.id');
        $resCode = $bookRes->json('data.reservation_code');
        $firstOrderId = $bookRes->json('order_id');
        $this->assertNull($bookRes->json('snap_token'));

        // 3. Charge BCA VA via Core API
        Http::fake([
            'https://api.sandbox.midtrans.com/v2/charge' => Http::sequence()
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Success, Bank Transfer transaction is created',
                    'transaction_id' => 'core-tx-va-001',
                    'order_id' => $firstOrderId,
                    'gross_amount' => '75000.00',
                    'payment_type' => 'bank_transfer',
                    'transaction_status' => 'pending',
                    'fraud_status' => 'accept',
                    'va_numbers' => [['bank' => 'bca', 'va_number' => '12345000111222']],
                    'expiry_time' => now()->addMinutes(15)->format('Y-m-d H:i:s'),
                ], 200)
                ->push([
                    'status_code' => '201',
                    'status_message' => 'Qris transaction is created',
                    'transaction_id' => 'core-tx-qris-002',
                    'order_id' => $firstOrderId,
                    'gross_amount' => '75000.00',
                    'payment_type' => 'qris',
                    'transaction_status' => 'pending',
                    'fraud_status' => 'accept',
                    'qr_string' => '000201010212MOCKQRSTRING',
                    'actions' => [
                        ['name' => 'generate-qr-code-v2', 'method' => 'GET', 'url' => 'https://api.sandbox.midtrans.com/v2/qris/mock/qr-code'],
                    ],
                    'expiry_time' => now()->addMinutes(15)->format('Y-m-d H:i:s'),
                ], 200),
            'https://api.sandbox.midtrans.com/v2/*/cancel' => Http::response(['status_code' => '200'], 200),
        ]);

        $vaCharge = $this->postJson('/api/payments/midtrans/charge', [
            'reservation_code' => $resCode,
            'channel' => 'bca_va',
        ])->assertStatus(200);

        $this->assertEquals('12345000111222', $vaCharge->json('data.instructions.va_number'));
        $this->assertEquals('BCA', $vaCharge->json('data.instructions.bank'));

        // Re-request same channel -> idempotent reuse (no extra /v2/charge HTTP call)
        $vaReuse = $this->postJson('/api/payments/midtrans/charge', [
            'reservation_code' => $resCode,
            'channel' => 'bca_va',
        ])->assertStatus(200);
        $this->assertEquals('12345000111222', $vaReuse->json('data.instructions.va_number'));

        // 4. Switch method to QRIS -> cancels old order & issues QR instructions with fresh order_id
        $qrisCharge = $this->postJson('/api/payments/midtrans/charge', [
            'reservation_code' => $resCode,
            'channel' => 'qris',
        ])->assertStatus(200);

        $this->assertEquals('qris', $qrisCharge->json('data.instructions.channel'));
        $this->assertEquals('https://api.sandbox.midtrans.com/v2/qris/mock/qr-code', $qrisCharge->json('data.instructions.qr_image_url'));
        $activeOrderId = $qrisCharge->json('data.transaction.order_id');
        $this->assertNotEquals($firstOrderId, $activeOrderId);

        // 5. Settlement webhook confirms reservation & updates Admin Dashboard revenue
        $sig = hash('sha512', $activeOrderId . '200' . '75000.00' . config('services.midtrans.server_key'));
        Http::fake([
            "https://api.sandbox.midtrans.com/v2/{$activeOrderId}/status" => Http::response([
                'order_id' => $activeOrderId,
                'transaction_id' => 'core-tx-qris-002',
                'transaction_status' => 'settlement',
                'fraud_status' => 'accept',
                'payment_type' => 'qris',
                'status_code' => '200',
                'gross_amount' => '75000.00',
            ], 200),
        ]);

        $this->postJson('/api/payments/midtrans/notification', [
            'order_id' => $activeOrderId,
            'status_code' => '200',
            'gross_amount' => '75000.00',
            'transaction_status' => 'settlement',
            'signature_key' => $sig,
        ])->assertStatus(200);

        $this->assertDatabaseHas('reservations', [
            'id' => $resId,
            'reservation_status' => 'TERKONFIRMASI',
        ]);
        $this->assertDatabaseHas('payments', [
            'reservation_id' => $resId,
            'payment_status' => 'PAID',
        ]);

        $stats = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/stats')
            ->assertStatus(200);
        $this->assertEquals(75000, $stats->json('data.total_revenue'));
    }
}
