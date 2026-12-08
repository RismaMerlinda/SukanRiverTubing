<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\NotificationLog;
use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\PaymentTransaction;
use App\Models\RealtimeEvent;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\SlotHold;
use App\Services\JwtService;
use App\Services\WhatsAppService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

class MidtransRealtimeWhatsAppTicketTest extends TestCase
{
    use RefreshDatabase;

    protected function createSchedule(string $time = '11:00'): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => $time,
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);
    }

    protected function makeSignature(string $orderId, string $statusCode, string $grossAmount): string
    {
        $serverKey = config('services.midtrans.server_key');
        return hash('sha512', $orderId . $statusCode . $grossAmount . $serverKey);
    }

    public function test_online_reservation_creates_snap_token_and_recalculates_price_server_side(): void
    {
        $schedule = $this->createSchedule('09:00');

        // Send manipulated total_price from client; server must ignore and compute 3 * 25000 = 75000
        $res = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Andi Wijaya',
            'phone' => '081234567890',
            'email' => 'andi@example.com',
            'participant_count' => 3,
            'payment_method' => 'MIDTRANS',
            'total_price' => 1000,
        ]);

        $res->assertStatus(201);
        $this->assertEquals(75000, $res->json('data.total_price'));
        $this->assertEquals('snap-token-mock-12345', $res->json('snap_token'));
        $this->assertEquals('MENUNGGU_PEMBAYARAN', $res->json('data.reservation_status'));

        $this->assertDatabaseHas('payment_transactions', [
            'order_id' => $res->json('order_id'),
            'gross_amount' => 75000,
            'payment_status' => 'PENDING',
        ]);

        $this->assertDatabaseHas('slot_holds', [
            'schedule_id' => $schedule->id,
            'participant_count' => 3,
            'status' => 'HELD',
        ]);
    }

    public function test_settlement_webhook_confirms_reservation_updates_capacity_emits_realtime_and_sends_whatsapp_once(): void
    {
        $schedule = $this->createSchedule('11:00');

        // Already 5 booked
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Grup Lima',
            'phone' => '081111111111',
            'participant_count' => 5,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        // New online booking for 2 people
        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Siti Aminah',
            'phone' => '+6281234567890',
            'participant_count' => 2,
            'payment_method' => 'MIDTRANS',
            'whatsapp_opt_in' => true,
        ])->assertStatus(201);

        $orderId = $booking->json('order_id');
        $resId = $booking->json('data.id');
        $gross = '50000.00';

        Http::fake([
            'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response(['token' => 'x'], 201),
            "https://api.sandbox.midtrans.com/v2/{$orderId}/status" => Http::response([
                'order_id' => $orderId,
                'transaction_id' => 'mid-trx-qris-001',
                'transaction_status' => 'settlement',
                'fraud_status' => 'accept',
                'payment_type' => 'qris',
                'status_code' => '200',
                'gross_amount' => $gross,
            ], 200),
        ]);

        $payload = [
            'order_id' => $orderId,
            'status_code' => '200',
            'gross_amount' => $gross,
            'transaction_status' => 'settlement',
            'fraud_status' => 'accept',
            'payment_type' => 'qris',
            'transaction_id' => 'mid-trx-qris-001',
            'signature_key' => $this->makeSignature($orderId, '200', $gross),
        ];

        $this->postJson('/api/payments/midtrans/notification', $payload)->assertStatus(200);

        // Idempotent repeat notification (should NOT duplicate WhatsApp or break capacity)
        $this->postJson('/api/payments/midtrans/notification', $payload)
            ->assertStatus(200)
            ->assertJsonFragment(['message' => 'Notifikasi sudah diproses sebelumnya (idempotent).']);

        $this->assertDatabaseHas('reservations', [
            'id' => $resId,
            'reservation_status' => 'TERKONFIRMASI',
        ]);
        $this->assertDatabaseHas('payment_transactions', [
            'order_id' => $orderId,
            'payment_status' => 'PAID',
            'payment_type' => 'qris',
        ]);
        $this->assertDatabaseHas('slot_holds', [
            'reservation_id' => $resId,
            'status' => 'CONFIRMED',
        ]);

        // Capacity is now 7/7 PENUH
        $sched = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(7, $sched->json('data.currentParticipants'));
        $this->assertEquals(0, $sched->json('data.remaining'));
        $this->assertEquals('PENUH', $sched->json('data.availability'));

        // WhatsApp sent ONCE with normalized phone 6281234567890
        $waLogs = NotificationLog::where('reservation_id', $resId)
            ->where('notification_type', 'WHATSAPP_PAID')
            ->get();
        $this->assertCount(1, $waLogs);
        $this->assertEquals('6281234567890', $waLogs[0]->recipient);

        // Realtime events emitted
        $this->assertTrue(RealtimeEvent::where('event_name', 'reservation.confirmed')->where('reservation_id', $resId)->exists());
        $this->assertTrue(RealtimeEvent::where('event_name', 'schedule.capacity.updated')->where('schedule_id', $schedule->id)->exists());

        // E-Ticket PDF downloadable when PAID
        $pdfRes = $this->get("/api/reservations/{$booking->json('data.reservation_code')}/ticket");
        $pdfRes->assertStatus(200);
        $this->assertStringContainsString('%PDF', $pdfRes->getContent());
    }

    public function test_invalid_signature_webhook_is_rejected_and_gross_mismatch_rejected(): void
    {
        $schedule = $this->createSchedule('13:00');
        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Budi',
            'phone' => '081234567899',
            'participant_count' => 2,
            'payment_method' => 'MIDTRANS',
        ])->assertStatus(201);

        $orderId = $booking->json('order_id');

        // Invalid signature
        $this->postJson('/api/payments/midtrans/notification', [
            'order_id' => $orderId,
            'status_code' => '200',
            'gross_amount' => '50000.00',
            'transaction_status' => 'settlement',
            'signature_key' => 'invalid-signature',
        ])->assertStatus(401);

        // Valid signature but tampered gross amount (1000 instead of 50000)
        Http::fake([
            "https://api.sandbox.midtrans.com/v2/{$orderId}/status" => Http::response([], 404),
        ]);
        $this->postJson('/api/payments/midtrans/notification', [
            'order_id' => $orderId,
            'status_code' => '200',
            'gross_amount' => '1000.00',
            'transaction_status' => 'settlement',
            'signature_key' => $this->makeSignature($orderId, '200', '1000.00'),
        ])->assertStatus(422);
    }

    public function test_expired_and_failed_payments_release_slot_holds_back_to_available(): void
    {
        $schedule = $this->createSchedule('14:00');
        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Rombongan Penuh',
            'phone' => '081234567888',
            'participant_count' => 7,
            'payment_method' => 'MIDTRANS',
        ])->assertStatus(201);

        // Confirm currently full
        $this->assertEquals(0, $this->getJson("/api/schedules/{$schedule->id}")->json('data.remaining'));

        // Unpaid ticket download must fail
        $this->get("/api/reservations/{$booking->json('data.reservation_code')}/ticket")->assertStatus(422);

        $orderId = $booking->json('order_id');
        Http::fake([
            "https://api.sandbox.midtrans.com/v2/{$orderId}/status" => Http::response([
                'order_id' => $orderId,
                'transaction_id' => 'mid-exp-001',
                'transaction_status' => 'expire',
                'payment_type' => 'bank_transfer',
                'status_code' => '202',
                'gross_amount' => '175000.00',
            ], 200),
        ]);

        $this->postJson('/api/payments/midtrans/notification', [
            'order_id' => $orderId,
            'status_code' => '202',
            'gross_amount' => '175000.00',
            'transaction_status' => 'expire',
            'signature_key' => $this->makeSignature($orderId, '202', '175000.00'),
        ])->assertStatus(200);

        // Slot restored to 7 available
        $sched = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(0, $sched->json('data.currentParticipants'));
        $this->assertEquals(7, $sched->json('data.remaining'));
        $this->assertEquals('TERSEDIA', $sched->json('data.availability'));
    }

    public function test_late_payment_after_hold_expiry_does_not_overbook(): void
    {
        $schedule = $this->createSchedule('09:00');

        // User 1 holds 4 slots
        $res1 = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'User Satu',
            'phone' => '081200000001',
            'participant_count' => 4,
            'payment_method' => 'MIDTRANS',
        ])->assertStatus(201);

        // Simulate hold expiry after 15 minutes
        SlotHold::where('reservation_id', $res1->json('data.id'))
            ->update(['expires_at' => now()->subMinutes(5)]);

        // User 2 books all 7 slots cleanly because expired hold is automatically released
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'User Dua',
            'phone' => '081200000002',
            'participant_count' => 7,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        // Now User 1 completes payment late!
        $orderId = $res1->json('order_id');
        Http::fake([
            "https://api.sandbox.midtrans.com/v2/{$orderId}/status" => Http::response([
                'order_id' => $orderId,
                'transaction_id' => 'mid-late-001',
                'transaction_status' => 'settlement',
                'fraud_status' => 'accept',
                'payment_type' => 'gopay',
                'status_code' => '200',
                'gross_amount' => '100000.00',
            ], 200),
        ]);

        $this->postJson('/api/payments/midtrans/notification', [
            'order_id' => $orderId,
            'status_code' => '200',
            'gross_amount' => '100000.00',
            'transaction_status' => 'settlement',
            'signature_key' => $this->makeSignature($orderId, '200', '100000.00'),
        ])->assertStatus(200);

        // Must NOT exceed 7 capacity! Reservation 1 is marked conflict for admin resolution
        $this->assertDatabaseHas('reservations', [
            'id' => $res1->json('data.id'),
            'reservation_status' => 'PERLU_PENYELESAIAN_ADMIN',
            'late_payment_conflict' => 1,
        ]);
        $sched = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(7, $sched->json('data.currentParticipants'));
    }

    public function test_admin_cod_verification_marks_paid_and_sends_whatsapp(): void
    {
        $schedule = $this->createSchedule('10:00');
        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Tamu COD',
            'phone' => '081299998888',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        $paymentId = $booking->json('data.payment.id');
        $resId = $booking->json('data.id');

        // COD initial notification logged
        $this->assertDatabaseHas('notification_logs', [
            'reservation_id' => $resId,
            'notification_type' => 'WHATSAPP_COD',
        ]);

        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'name' => 'Admin Sukan',
            'email' => 'admin_cod@sukanrivertubing.com',
            'password' => bcrypt('password123'),
        ]);
        $token = (new JwtService())->generateToken($admin)['token'];

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/verify-cod", [
                'note' => 'Lunas di loket',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'PAID');

        $this->assertDatabaseHas('reservations', [
            'id' => $resId,
            'reservation_status' => 'TERKONFIRMASI',
        ]);
        $this->assertDatabaseHas('notification_logs', [
            'reservation_id' => $resId,
            'notification_type' => 'WHATSAPP_PAID',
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

    public function test_verify_payment_handles_404_pending_and_failed_states_without_marking_paid(): void
    {
        $schedule = $this->createSchedule('15:00');
        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Rina Poll',
            'phone' => '081277776666',
            'participant_count' => 2,
            'payment_method' => 'MIDTRANS',
        ])->assertStatus(201);

        $code = $booking->json('data.reservation_code');
        $orderId = $booking->json('order_id');
        $gross = '50000.00';

        Http::fake([
            "https://api.sandbox.midtrans.com/v2/{$orderId}/status" => Http::sequence()
                ->push([
                    'status_code' => '404',
                    'status_message' => "Transaction doesn't exist.",
                ], 404)
                ->push([
                    'order_id' => $orderId,
                    'transaction_id' => 'mid-pend-001',
                    'transaction_status' => 'pending',
                    'payment_type' => 'bank_transfer',
                    'status_code' => '201',
                    'gross_amount' => $gross,
                ], 200)
                ->push([
                    'order_id' => $orderId,
                    'transaction_id' => 'mid-deny-001',
                    'transaction_status' => 'deny',
                    'fraud_status' => 'deny',
                    'payment_type' => 'credit_card',
                    'status_code' => '202',
                    'gross_amount' => $gross,
                ], 200),
        ]);

        // 1. Gateway returns 404 before customer picks a payment method in Snap -> keep PENDING cleanly
        $this->postJson("/api/reservations/{$code}/verify-payment")
            ->assertStatus(200)
            ->assertJsonPath('data.payment.payment_status', 'PENDING')
            ->assertJsonPath('data.reservation_status', 'MENUNGGU_PEMBAYARAN');

        // 2. Gateway returns pending -> stay PENDING
        $this->postJson("/api/reservations/{$code}/verify-payment")
            ->assertStatus(200)
            ->assertJsonPath('data.payment.payment_status', 'PENDING')
            ->assertJsonPath('data.reservation_status', 'MENUNGGU_PEMBAYARAN');

        // 3. Gateway returns deny -> FAILED & GAGAL & slot released
        $this->postJson("/api/reservations/{$code}/verify-payment")
            ->assertStatus(200)
            ->assertJsonPath('data.payment.payment_status', 'FAILED')
            ->assertJsonPath('data.reservation_status', 'GAGAL');

        $sched = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(0, $sched->json('data.currentParticipants'));
        $this->assertEquals(7, $sched->json('data.remaining'));
    }

    public function test_verify_payment_and_webhook_together_remain_strictly_idempotent(): void
    {
        $schedule = $this->createSchedule('16:00');
        $booking = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Dina Race',
            'phone' => '081255554444',
            'participant_count' => 2,
            'payment_method' => 'MIDTRANS',
            'whatsapp_opt_in' => true,
        ])->assertStatus(201);

        $code = $booking->json('data.reservation_code');
        $orderId = $booking->json('order_id');
        $resId = $booking->json('data.id');
        $paymentId = $booking->json('data.payment.id');
        $gross = '50000.00';

        Http::fake([
            "https://api.sandbox.midtrans.com/v2/{$orderId}/status" => Http::response([
                'order_id' => $orderId,
                'transaction_id' => 'mid-race-001',
                'transaction_status' => 'settlement',
                'fraud_status' => 'accept',
                'payment_type' => 'qris',
                'status_code' => '200',
                'gross_amount' => $gross,
            ], 200),
        ]);

        // Auto-verification calls /verify-payment first
        $this->postJson("/api/reservations/{$code}/verify-payment")
            ->assertStatus(200)
            ->assertJsonPath('data.payment.payment_status', 'PAID')
            ->assertJsonPath('data.reservation_status', 'TERKONFIRMASI');

        // Webhook arrives right after for the same settlement
        $this->postJson('/api/payments/midtrans/notification', [
            'order_id' => $orderId,
            'status_code' => '200',
            'gross_amount' => $gross,
            'transaction_status' => 'settlement',
            'fraud_status' => 'accept',
            'payment_type' => 'qris',
            'transaction_id' => 'mid-race-001',
            'signature_key' => $this->makeSignature($orderId, '200', $gross),
        ])
            ->assertStatus(200)
            ->assertJsonFragment(['message' => 'Notifikasi sudah diproses sebelumnya (idempotent).']);

        // Strictly single PaymentHistory, single WHATSAPP_PAID log, and exact schedule capacity = 2
        $this->assertEquals(1, PaymentHistory::where('payment_id', $paymentId)->count());
        $this->assertEquals(1, NotificationLog::where('reservation_id', $resId)->where('notification_type', 'WHATSAPP_PAID')->count());

        $sched = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(2, $sched->json('data.currentParticipants'));
        $this->assertEquals(5, $sched->json('data.remaining'));
    }

    public function test_snap_connection_timeout_retries_once_with_same_order_id_and_succeeds(): void
    {
        $schedule = $this->createSchedule('10:30');
        $capturedOrderIds = [];
        $snapAttempts = 0;

        Http::swap(new \Illuminate\Http\Client\Factory());
        Http::fake(function ($request) use (&$capturedOrderIds, &$snapAttempts) {
            if (str_contains($request->url(), '/snap/v1/transactions')) {
                $snapAttempts++;
                $capturedOrderIds[] = $request['transaction_details']['order_id'] ?? null;
                if ($snapAttempts === 1) {
                    throw new ConnectionException('cURL error 28: Failed to connect to app.sandbox.midtrans.com port 443 after 15001 ms: Timeout was reached');
                }
                return Http::response([
                    'token' => 'snap-recovered-token-001',
                    'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v4/redirection/snap-recovered-token-001',
                ], 201);
            }

            if (str_contains($request->url(), '/status')) {
                return Http::response(['status_code' => '404', 'status_message' => "Transaction doesn't exist."], 404);
            }

            return Http::response([], 404);
        });

        $res = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Recovery User',
            'phone' => '081233334444',
            'participant_count' => 2,
            'payment_method' => 'MIDTRANS',
        ]);

        $res->assertStatus(201);
        $this->assertEquals('snap-recovered-token-001', $res->json('snap_token'));
        $this->assertEquals(2, $snapAttempts);
        $this->assertCount(2, $capturedOrderIds);
        $this->assertSame($capturedOrderIds[0], $capturedOrderIds[1]);
        $this->assertEquals(1, PaymentTransaction::where('reservation_id', $res->json('data.id'))->count());
    }

    public function test_persistent_snap_timeout_releases_slot_protects_data_and_hides_curl_error(): void
    {
        $schedule = $this->createSchedule('12:30');

        Http::swap(new \Illuminate\Http\Client\Factory());
        Http::fake(function ($request) {
            if (str_contains($request->url(), '/snap/v1/transactions')) {
                throw new ConnectionException('cURL error 28: Failed to connect to app.sandbox.midtrans.com port 443 after 15001 ms: Timeout was reached');
            }
            return Http::response(['status_code' => '404'], 404);
        });

        $res = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Timeout Guard',
            'phone' => '081288889999',
            'participant_count' => 3,
            'payment_method' => 'MIDTRANS',
        ]);

        $res->assertStatus(503)
            ->assertJsonPath('success', false)
            ->assertJsonPath('error_code', 'CONNECTION_TIMEOUT')
            ->assertJsonPath('retryable', true);

        $this->assertStringNotContainsString('cURL', (string) $res->json('message'));

        // Slot hold must be released and reservation must NOT be PAID or TERKONFIRMASI
        $this->assertDatabaseHas('reservations', [
            'name' => 'Timeout Guard',
            'reservation_status' => 'GAGAL',
        ]);
        $this->assertDatabaseMissing('reservations', ['reservation_status' => 'TERKONFIRMASI']);
        $this->assertDatabaseMissing('payments', ['payment_status' => 'PAID']);
        $this->assertDatabaseHas('slot_holds', [
            'schedule_id' => $schedule->id,
            'status' => 'RELEASED',
        ]);

        $sched = $this->getJson("/api/schedules/{$schedule->id}");
        $this->assertEquals(0, $sched->json('data.currentParticipants'));
        $this->assertEquals(7, $sched->json('data.remaining'));
        $this->assertEquals('TERSEDIA', $sched->json('data.availability'));
    }

    public function test_snap_401_is_classified_as_auth_error_distinct_from_network_timeout(): void
    {
        $schedule = $this->createSchedule('15:30');

        Http::swap(new \Illuminate\Http\Client\Factory());
        Http::fake([
            'https://app.sandbox.midtrans.com/snap/v1/transactions' => Http::response([
                'error_messages' => ['Access denied due to unauthorized transaction, please check client or server key'],
            ], 401),
        ]);

        $res = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Auth Err',
            'phone' => '081266667777',
            'participant_count' => 1,
            'payment_method' => 'MIDTRANS',
        ]);

        $res->assertStatus(502)
            ->assertJsonPath('error_code', 'AUTH_ERROR')
            ->assertJsonPath('retryable', false);
    }
}
