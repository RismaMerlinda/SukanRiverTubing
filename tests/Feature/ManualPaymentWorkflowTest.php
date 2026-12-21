<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\NotificationLog;
use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\Schedule;
use App\Models\SlotHold;
use App\Services\JwtService;
use App\Services\WhatsAppService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ManualPaymentWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private function samplePng(): UploadedFile
    {
        $pngBinary = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        );

        return UploadedFile::fake()->createWithContent('bukti-transfer.png', $pngBinary);
    }

    private function createSchedule(string $time = '09:00'): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => $time,
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);
    }

    private function createAdminWithToken(): array
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin_manual_' . Str::random(4),
            'name' => 'Admin Verifikator',
            'email' => 'admin_' . Str::random(5) . '@sukanrivertubing.com',
            'password' => bcrypt('password123'),
            'role' => 'admin',
        ]);

        return [$admin, (new JwtService())->generateToken($admin)['token']];
    }

    public function test_qris_and_bca_reservation_method_selection_and_proof_upload(): void
    {
        Storage::fake('local');
        $schedule = $this->createSchedule('08:00');

        // 1. Payment config returns QRIS & BCA config cleanly
        $cfgRes = $this->getJson('/api/payments/config')->assertStatus(200);
        $this->assertEquals('QRIS', $cfgRes->json('data.methods.0.id'));
        $this->assertNotEmpty($cfgRes->json('data.methods.0.image_url'));
        $this->assertEquals('BCA_TRANSFER', $cfgRes->json('data.methods.1.id'));
        $this->assertEquals('Bank Central Asia', $cfgRes->json('data.methods.1.bank_name'));
        $this->assertEquals('1234567890', $cfgRes->json('data.methods.1.account_number'));
        $this->assertEquals('SUKAN RIVER TUBING', $cfgRes->json('data.methods.1.account_holder'));

        // 2. Reservation with QRIS
        $qrisRes = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Siti QRIS',
            'phone' => '081211110001',
            'participant_count' => 2,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        $qrisCode = $qrisRes->json('data.reservation_code');
        $this->postJson('/api/payments/select-method', [
            'reservation_code' => $qrisCode,
            'payment_method' => 'QRIS',
        ])->assertStatus(200)
            ->assertJsonPath('data.payment.payment_method', 'QRIS');

        $uploadQris = $this->post('/api/payments/upload-proof', [
            'reservation_code' => $qrisCode,
            'payment_method' => 'QRIS',
            'proof_image' => $this->samplePng(),
        ])->assertStatus(200);

        $uploadQris->assertJsonPath('data.payment.payment_status', 'WAITING_VERIFICATION');
        $proofPath = $uploadQris->json('data.payment.proof_path');
        $this->assertNotEmpty($proofPath);
        Storage::disk('local')->assertExists($proofPath);

        // 3. Reservation with BCA Transfer
        $bcaRes = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Budi BCA',
            'phone' => '081211110002',
            'participant_count' => 3,
            'payment_method' => 'BCA_TRANSFER',
        ])->assertStatus(201);

        $bcaCode = $bcaRes->json('data.reservation_code');
        $uploadBca = $this->post('/api/payments/upload-proof', [
            'reservation_code' => $bcaCode,
            'payment_method' => 'BCA_TRANSFER',
            'proof_image' => $this->samplePng(),
        ])->assertStatus(200);

        $uploadBca->assertJsonPath('data.payment.payment_method', 'BCA_TRANSFER')
            ->assertJsonPath('data.payment.payment_status', 'WAITING_VERIFICATION');
    }

    public function test_upload_validation_rejects_invalid_format_and_oversized_file(): void
    {
        Storage::fake('local');
        $schedule = $this->createSchedule('09:00');

        $res = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Test Validation',
            'phone' => '081211110003',
            'participant_count' => 2,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        $code = $res->json('data.reservation_code');

        // 4. Reject invalid format (PDF)
        $pdfFile = UploadedFile::fake()->create('receipt.pdf', 200, 'application/pdf');
        $this->postJson('/api/payments/upload-proof', [
            'reservation_code' => $code,
            'payment_method' => 'QRIS',
            'proof_image' => $pdfFile,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['proof_image']);

        // 5. Reject file > 5 MB (5120 KB)
        $hugePng = UploadedFile::fake()->create('huge.png', 6000, 'image/png');
        $this->postJson('/api/payments/upload-proof', [
            'reservation_code' => $code,
            'payment_method' => 'QRIS',
            'proof_image' => $hugePng,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['proof_image']);
    }

    public function test_admin_approve_reject_reupload_history_preservation_and_security(): void
    {
        Storage::fake('local');
        [$admin, $token] = $this->createAdminWithToken();
        $schedule = $this->createSchedule('10:00');

        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Dewi Verifikasi',
            'phone' => '081211110004',
            'participant_count' => 4,
            'payment_method' => 'FULL_PAYMENT',
            'whatsapp_opt_in' => true,
        ])->assertStatus(201);

        $resId = $booking->json('data.id');
        $code = $booking->json('data.reservation_code');
        $paymentId = $booking->json('data.payment.id');

        // Upload proof #1
        $up1 = $this->post('/api/payments/upload-proof', [
            'reservation_code' => $code,
            'payment_method' => 'BCA_TRANSFER',
            'proof_image' => $this->samplePng(),
        ])->assertStatus(200);
        $firstProofPath = $up1->json('data.payment.proof_path');
        $signedProofUrl1 = $up1->json('data.payment.customer_proof_url');

        // Authorized customer can access own signed proof URL; invalid signature is blocked (403)
        $this->get($signedProofUrl1)->assertStatus(200);
        $this->get("/api/reservations/{$code}/proof?signature=tampered-signature")->assertStatus(403);

        // Unauthorized user cannot access admin endpoints or forge approval
        $this->getJson('/api/admin/payments')->assertStatus(401);
        $this->getJson("/api/admin/payments/{$paymentId}/proof")->assertStatus(401);
        $this->postJson("/api/admin/payments/{$paymentId}/approve")->assertStatus(401);
        $this->postJson("/api/admin/payments/{$paymentId}/reject", ['rejection_reason' => 'palsu'])->assertStatus(401);

        // Admin sees payment in /admin/payments list & summary counts
        $adminList = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/payments?status=WAITING_VERIFICATION')
            ->assertStatus(200);
        $this->assertEquals(1, $adminList->json('summary.waiting_verification'));
        $this->assertTrue(collect($adminList->json('data'))->contains('id', $paymentId));

        // Admin can view proof image with JWT
        $this->withHeader('Authorization', "Bearer {$token}")
            ->get("/api/admin/payments/{$paymentId}/proof")
            ->assertStatus(200);

        // Admin rejects payment (requires reason)
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/reject", [])
            ->assertStatus(422);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/reject", [
                'rejection_reason' => 'Foto bukti transfer buram',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'REJECTED')
            ->assertJsonPath('data.rejection_reason', 'Foto bukti transfer buram');

        // Customer check reservation shows REJECTED + rejection_reason
        $checkRejected = $this->getJson("/api/reservations/check?query={$code}")->assertStatus(200);
        $this->assertEquals('REJECTED', $checkRejected->json('data.0.payment.payment_status'));
        $this->assertEquals('Foto bukti transfer buram', $checkRejected->json('data.0.payment.rejection_reason'));

        // Customer re-uploads proof #2 -> returns to WAITING_VERIFICATION & first proof file is preserved!
        $up2 = $this->post('/api/payments/upload-proof', [
            'reservation_code' => $code,
            'payment_method' => 'BCA_TRANSFER',
            'proof_image' => $this->samplePng(),
        ])->assertStatus(200);
        $secondProofPath = $up2->json('data.payment.proof_path');

        $this->assertNotEquals($firstProofPath, $secondProofPath);
        Storage::disk('local')->assertExists($firstProofPath);
        Storage::disk('local')->assertExists($secondProofPath);
        $this->assertEquals('WAITING_VERIFICATION', $up2->json('data.payment.payment_status'));

        // Admin approves payment -> PAID, sets verified_by, updates reservation TERKONFIRMASI, sends WhatsApp once
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/approve", [
                'note' => 'Nominal 100rb sesuai mutasi BCA',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'PAID')
            ->assertJsonPath('data.verified_by', $admin->id);

        $this->assertDatabaseHas('reservations', [
            'id' => $resId,
            'reservation_status' => 'TERKONFIRMASI',
        ]);

        // All histories preserved (upload #1, reject, upload #2, approve = 4 rows)
        $this->assertEquals(4, PaymentHistory::where('payment_id', $paymentId)->count());

        // Customer check reservation shows PAID & e-ticket downloadable
        $checkPaid = $this->getJson("/api/reservations/check?query={$code}")->assertStatus(200);
        $this->assertEquals('PAID', $checkPaid->json('data.0.payment.payment_status'));
        $this->assertEquals('TERKONFIRMASI', $checkPaid->json('data.0.reservation_status'));

        $this->assertCount(
            1,
            NotificationLog::where('reservation_id', $resId)->where('notification_type', 'WHATSAPP_PAID')->get()
        );
    }

    public function test_cod_reservation_and_admin_verification_still_work(): void
    {
        $schedule = $this->createSchedule('11:00');
        [, $token] = $this->createAdminWithToken();

        $cod = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Tamu COD',
            'phone' => '081299998888',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        $resId = $cod->json('data.id');
        $paymentId = $cod->json('data.payment.id');

        $this->assertDatabaseHas('notification_logs', [
            'reservation_id' => $resId,
            'notification_type' => 'WHATSAPP_COD',
        ]);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/verify-cod", [
                'note' => 'Dibayar tunai di basecamp',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'PAID');
    }

    public function test_waiting_verification_proof_is_not_expired_by_hold_release_while_unpaid_pending_expires(): void
    {
        Storage::fake('local');
        $schedule = $this->createSchedule('13:00');

        // Booking A never uploads proof -> expired hold releases slots
        $resA = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Tanpa Bukti',
            'phone' => '081200001111',
            'participant_count' => 4,
            'payment_method' => 'FULL_PAYMENT',
        ])->assertStatus(201);

        // Booking B uploads proof -> WAITING_VERIFICATION must NOT expire even if time advances
        $resB = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Sudah Upload',
            'phone' => '081200002222',
            'participant_count' => 3,
            'payment_method' => 'QRIS',
        ])->assertStatus(201);

        $this->post('/api/payments/upload-proof', [
            'reservation_code' => $resB->json('data.reservation_code'),
            'payment_method' => 'QRIS',
            'proof_image' => $this->samplePng(),
        ])->assertStatus(200);

        // Simulate hold expiry timestamp passed on Booking A
        SlotHold::where('reservation_id', $resA->json('data.id'))
            ->update(['expires_at' => now()->subMinutes(5)]);

        $schedCheck = $this->getJson("/api/schedules/{$schedule->id}")->assertStatus(200);
        // Only Booking B's 3 slots remain held; Booking A's 4 slots released!
        $this->assertEquals(3, $schedCheck->json('data.currentParticipants'));
        $this->assertEquals(4, $schedCheck->json('data.remaining'));

        $this->assertDatabaseHas('payments', [
            'reservation_id' => $resA->json('data.id'),
            'payment_status' => 'EXPIRED',
        ]);
        $this->assertDatabaseHas('payments', [
            'reservation_id' => $resB->json('data.id'),
            'payment_status' => 'WAITING_VERIFICATION',
        ]);
    }

    public function test_whatsapp_phone_normalization_and_realtime_events_endpoint(): void
    {
        $wa = new WhatsAppService();
        $this->assertEquals('6281234567890', $wa->normalizePhone('0812-3456-7890'));
        $this->assertEquals('6281234567890', $wa->normalizePhone('+62 812 3456 7890'));
        $this->assertEquals('6281234567890', $wa->normalizePhone('81234567890'));

        $this->getJson('/api/realtime/events?since=0')
            ->assertStatus(200)
            ->assertJsonStructure(['success', 'data' => ['latest_id', 'events']]);
    }
}
