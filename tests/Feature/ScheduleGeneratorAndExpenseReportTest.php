<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Guide;
use App\Models\GuidePayroll;
use App\Models\GuidePayrollPeriod;
use App\Models\Payment;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\ScheduleTemplate;
use App\Models\Setting;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class ScheduleGeneratorAndExpenseReportTest extends TestCase
{
    use RefreshDatabase;

    protected function actingAsAdminHeader(): array
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'email' => 'qa.admin@sukan.test',
            'username' => 'qaadmin',
            'name' => 'QA Admin',
            'role' => 'ADMIN',
            'password' => Hash::make('secret123'),
        ]);
        $jwt = app(JwtService::class)->generateToken($admin);
        $token = is_array($jwt) ? ($jwt['token'] ?? '') : $jwt;

        return [
            'Authorization' => "Bearer {$token}",
            'Accept' => 'application/json',
        ];
    }

    public function test_auto_interval_and_custom_schedule_generation_with_breaks_exclusions_and_no_duplicates(): void
    {
        $headers = $this->actingAsAdminHeader();

        // 1. Preview AUTO_INTERVAL with break 12:00-13:00 and excluded date
        $previewAuto = $this->postJson('/api/admin/schedules/preview', [
            'start_date' => '2027-01-01',
            'end_date' => '2027-01-03',
            'operational_days' => [1, 2, 3, 4, 5, 6, 7],
            'mode' => 'AUTO_INTERVAL',
            'open_time' => '08:00',
            'close_time' => '14:00',
            'interval_minutes' => 60,
            'break_periods' => [['start' => '12:00', 'end' => '13:00']],
            'excluded_dates' => ['2027-01-02'],
        ], $headers);

        $previewAuto->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'times' => ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00'],
                    'active_days_count' => 2,
                    'excluded_days_count' => 1,
                    'new_slots_count' => 12,
                ],
            ]);

        // 2. Generate CUSTOM_TIMES + save template
        $genRes = $this->postJson('/api/admin/schedules/generate', [
            'start_date' => '2027-01-01',
            'end_date' => '2027-01-03',
            'operational_days' => [1, 2, 3, 4, 5, 6, 7],
            'mode' => 'CUSTOM_TIMES',
            'custom_times' => ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00'],
            'excluded_dates' => ['2027-01-02'],
            'save_template' => true,
            'template_name' => 'Reguler Januari 2027',
            'auto_extend_enabled' => true,
            'auto_extend_days' => 2,
        ], $headers);

        $genRes->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'created_count' => 12,
                    'duplicate_skipped_count' => 0,
                ],
            ]);

        // 3. Re-running same period prevents duplicates
        $dupRes = $this->postJson('/api/admin/schedules/generate', [
            'start_date' => '2027-01-01',
            'end_date' => '2027-01-03',
            'operational_days' => [1, 2, 3, 4, 5, 6, 7],
            'mode' => 'CUSTOM_TIMES',
            'custom_times' => ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00'],
            'excluded_dates' => ['2027-01-02'],
        ], $headers);

        $dupRes->assertStatus(201)
            ->assertJson([
                'data' => [
                    'created_count' => 0,
                    'duplicate_skipped_count' => 12,
                ],
            ]);

        // 4. Extend template automatically adds next 2 days (12 slots)
        $tplId = $genRes->json('data.template.id');
        $extendRes = $this->postJson("/api/admin/schedule-templates/{$tplId}/extend", ['days' => 2], $headers);
        $extendRes->assertStatus(200)
            ->assertJson(['data' => ['created_count' => 12]]);

        // 5. Public schedule sync reflects default 7 session quota and no daily capacity limit
        $publicRes = $this->getJson('/api/schedules?date=2027-01-01');
        $publicRes->assertStatus(200);
        $slots = $publicRes->json('data');
        $this->assertCount(6, $slots);
        $this->assertEquals(7, $slots[0]['capacity']);
        $this->assertNull($slots[0]['daily_capacity']);
        $this->assertEquals(7, $slots[0]['ideal_group_size']);
    }

    public function test_unified_operational_config_auto_creates_default_quota_7_protects_bookings_and_syncs_period(): void
    {
        $headers = $this->actingAsAdminHeader();
        $today = now()->toDateString();
        $tomorrow = now()->addDay()->toDateString();
        $excluded = now()->addDays(3)->toDateString();
        $periodEnd = now()->addDays(90)->toDateString();

        // Unconfigured initial state: 0 schedules generated automatically, initial quota defaults to 7
        $this->assertEquals(0, Schedule::count());
        $initialConfig = $this->getJson('/api/admin/schedules/config', $headers);
        $initialConfig->assertStatus(200)
            ->assertJsonPath('data.is_configured', false)
            ->assertJsonPath('data.session_capacity', 7)
            ->assertJsonPath('data.custom_times', [])
            ->assertJsonPath('data.operational_days', []);
        $this->assertArrayNotHasKey('daily_capacity', $initialConfig->json('data'));

        // Save period config using initial quota 7 per departure hour
        $saveRes = $this->postJson('/api/admin/schedules/config', [
            'start_date' => $today,
            'end_date' => $periodEnd,
            'operational_days' => [1, 2, 3, 4, 5, 6, 7],
            'custom_times' => ['08:30', '10:30', '14:30'],
            'session_capacity' => 7,
            'excluded_dates' => [$excluded],
        ], $headers);

        $saveRes->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonPath('data.is_configured', true)
            ->assertJsonPath('data.session_capacity', 7);

        // Excluded date has 0 slots; tomorrow and periodEnd have the 3 configured sessions with quota 7
        $this->assertEquals(0, Schedule::where('date', $excluded)->count());
        $this->assertEquals(3, Schedule::where('date', $tomorrow)->count());
        $this->assertEquals(3, Schedule::where('date', $periodEnd)->count());
        $this->assertEquals(7, Schedule::where('date', $tomorrow)->where('time', '08:30')->firstOrFail()->capacity);
        $this->assertEquals(7, Schedule::where('date', $periodEnd)->where('time', '14:30')->firstOrFail()->capacity);
        $this->assertGreaterThanOrEqual(260, Schedule::count());

        // Create reservation for 5 participants on tomorrow's 10:30 slot (must remain protected)
        $slot1030 = Schedule::where('date', $tomorrow)->where('time', '10:30')->firstOrFail();
        $this->postJson('/api/reservations', [
            'schedule_id' => $slot1030->id,
            'name' => 'Pemesan Terlindungi',
            'phone' => '081234560000',
            'participant_count' => 5,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201);

        // Admin changes quota in Pengaturan Jadwal from 7 -> 12 and updates times across entire period
        $updateRes = $this->postJson('/api/admin/schedules/config', [
            'start_date' => $today,
            'end_date' => $periodEnd,
            'operational_days' => [1, 2, 3, 4, 5, 6, 7],
            'custom_times' => ['08:30', '16:00'],
            'session_capacity' => 12,
            'excluded_dates' => [$excluded],
        ], $headers);

        $updateRes->assertStatus(200)
            ->assertJsonPath('data.session_capacity', 12);
        // Booked 10:30 on tomorrow stays protected
        $this->assertTrue(Schedule::where('id', $slot1030->id)->exists());
        // Unbooked 10:30 & 14:30 across upcoming period are removed; 08:30 & 16:00 updated to quota 12 across period
        $this->assertEquals(0, Schedule::where('date', $periodEnd)->where('time', '10:30')->count());
        $this->assertEquals(0, Schedule::where('date', $tomorrow)->where('time', '14:30')->count());
        $this->assertEquals(12, Schedule::where('date', $tomorrow)->where('time', '08:30')->firstOrFail()->capacity);
        $this->assertEquals(12, Schedule::where('date', $periodEnd)->where('time', '16:00')->firstOrFail()->capacity);

        // Public API reflects the updated periodEnd schedules & quota 12 (with null daily_capacity)
        $publicRes = $this->getJson("/api/schedules?date={$periodEnd}");
        $publicRes->assertStatus(200);
        $times = collect($publicRes->json('data'))->pluck('time')->all();
        $this->assertContains('16:00', $times);
        $this->assertNotContains('10:30', $times);
        $this->assertEquals(12, $publicRes->json('data.0.capacity'));
        $this->assertNull($publicRes->json('data.0.daily_capacity'));

        // Single-slot edit with FUTURE_PERIOD updates matching time across upcoming dates in the period
        $slot1600Tomorrow = Schedule::where('date', $tomorrow)->where('time', '16:00')->firstOrFail();
        $this->putJson("/api/admin/schedules/{$slot1600Tomorrow->id}", [
            'capacity' => 15,
            'apply_scope' => 'FUTURE_PERIOD',
        ], $headers)->assertStatus(200);
        $this->assertEquals(15, Schedule::where('date', $periodEnd)->where('time', '16:00')->firstOrFail()->capacity);
    }

    public function test_custom_session_quota_works_without_daily_capacity_limit_and_keeps_grouping_7(): void
    {
        $headers = $this->actingAsAdminHeader();

        $date = now()->addDays(2)->toDateString();
        $this->postJson('/api/admin/schedules/config', [
            'start_date' => $date,
            'end_date' => $date,
            'operational_days' => [1, 2, 3, 4, 5, 6, 7],
            'custom_times' => ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00'],
            'session_capacity' => 25,
        ], $headers)->assertStatus(200);

        $schedules = Schedule::where('date', $date)->orderBy('time')->get();
        $this->assertCount(7, $schedules);

        // Booking 4 (< 7 ideal group size) -> MENUNGGU_PENGELOMPOKAN
        $resSmall = $this->postJson('/api/reservations', [
            'schedule_id' => $schedules[0]->id,
            'name' => 'Keluarga Kecil',
            'phone' => '081234500001',
            'participant_count' => 4,
            'payment_method' => 'ONSITE',
        ]);
        $resSmall->assertStatus(201);
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', $resSmall->json('data.grouping_status'));

        // Booking remaining 21 in session 08:00 succeeds cleanly; 26 rejected by session quota 25
        $this->postJson('/api/reservations', [
            'schedule_id' => $schedules[0]->id,
            'name' => 'Rombongan 21',
            'phone' => '081234500002',
            'participant_count' => 21,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)
            ->assertJsonPath('data.grouping_status', 'KELOMPOK_LENGKAP');

        $this->postJson('/api/reservations', [
            'schedule_id' => $schedules[1]->id,
            'name' => 'Over Session',
            'phone' => '081234500003',
            'participant_count' => 26,
            'payment_method' => 'ONSITE',
        ])->assertStatus(422);

        // Fill all remaining 6 sessions with 25 each -> 175 total in one day succeeds WITHOUT any 150 daily cap!
        for ($i = 1; $i < 7; $i++) {
            $this->postJson('/api/reservations', [
                'schedule_id' => $schedules[$i]->id,
                'name' => "Rombongan {$i}",
                'phone' => "08123450001{$i}",
                'participant_count' => 25,
                'payment_method' => 'ONSITE',
            ])->assertStatus(201);
        }

        // Protected schedule cannot be deleted while active reservations exist
        $this->deleteJson("/api/admin/schedules/{$schedules[0]->id}", [], $headers)->assertStatus(422);
    }

    public function test_expenses_guide_payroll_sync_and_financial_reports_with_exports(): void
    {
        $headers = $this->actingAsAdminHeader();
        $date = '2026-12-15';

        // Seed 1 schedule and 2 reservations (1 PAID Rp 100.000 - Rp 25.000 refund = Rp 75.000 net; 1 PENDING Rp 50.000 ignored!)
        $sched = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date,
            'time' => '09:00',
            'capacity' => 25,
            'status' => 'AKTIF',
        ]);

        $resPaid = Reservation::create([
            'id' => (string) Str::uuid(),
            'reservation_code' => 'SRT-261215-001',
            'schedule_id' => $sched->id,
            'name' => 'Pemesan Lunas',
            'phone' => '081200001111',
            'participant_count' => 4,
            'payment_participant_count' => 4,
            'grouping_option' => 'WAIT_GROUP',
            'reservation_status' => 'TERKONFIRMASI',
            'grouping_status' => 'MENUNGGU_PENGELOMPOKAN',
            'total_price' => 100000,
        ]);
        Payment::create([
            'id' => (string) Str::uuid(),
            'reservation_id' => $resPaid->id,
            'order_id' => 'ORD-PAID-001',
            'payment_method' => 'QRIS',
            'payment_type' => 'qris_manual',
            'total_amount' => 100000,
            'amount_paid' => 100000,
            'refund_amount' => 25000,
            'remaining_amount' => 0,
            'payment_status' => 'PAID',
            'paid_at' => "{$date} 10:00:00",
        ]);

        $resPending = Reservation::create([
            'id' => (string) Str::uuid(),
            'reservation_code' => 'SRT-261215-002',
            'schedule_id' => $sched->id,
            'name' => 'Pemesan Belum Lunas',
            'phone' => '081200002222',
            'participant_count' => 2,
            'payment_participant_count' => 2,
            'grouping_option' => 'WAIT_GROUP',
            'reservation_status' => 'MENUNGGU_PEMBAYARAN',
            'grouping_status' => 'MENUNGGU_PENGELOMPOKAN',
            'total_price' => 50000,
        ]);
        Payment::create([
            'id' => (string) Str::uuid(),
            'reservation_id' => $resPending->id,
            'order_id' => 'ORD-PEND-002',
            'payment_method' => 'BCA_TRANSFER',
            'payment_type' => 'bca_transfer',
            'total_amount' => 50000,
            'amount_paid' => 0,
            'remaining_amount' => 50000,
            'payment_status' => 'WAITING_VERIFICATION',
        ]);

        // Guide payroll confirm -> syncs ONCE to expenses (no double counting!)
        $guide = Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => 'G-900',
            'name' => 'Pemandu Uji',
            'phone' => '081900009000',
            'rate' => 0,
            'status' => 'TERSEDIA',
        ]);
        $period = GuidePayrollPeriod::create([
            'id' => (string) Str::uuid(),
            'period_code' => '2026-W51',
            'year' => 2026,
            'week_number' => 51,
            'start_date' => '2026-12-14',
            'end_date' => '2026-12-20',
            'label' => 'Minggu 51, 2026',
            'status' => 'AKTIF',
        ]);
        $payroll = GuidePayroll::create([
            'id' => (string) Str::uuid(),
            'period_id' => $period->id,
            'guide_id' => $guide->id,
            'period_code' => $period->period_code,
            'start_date' => $period->start_date,
            'end_date' => $period->end_date,
            'honor_amount' => 20000,
            'payment_status' => 'BELUM_DIBAYAR',
        ]);

        $this->postJson("/api/admin/payrolls/{$payroll->id}/pay", [
            'honor_amount' => 20000,
            'payment_date' => $date,
            'payment_method' => 'TUNAI',
            'notes' => 'Honor mingguan uji',
        ], $headers)->assertStatus(200);

        $this->assertEquals(1, Expense::where('guide_payroll_id', $payroll->id)->count());

        // Custom category + Expense CRUD (PAID + CANCELLED ignored in financial report)
        $catRes = $this->postJson('/api/admin/expense-categories', [
            'name' => 'Dokumentasi Kamera',
            'description' => 'Pembelian baterai kamera aksi',
        ], $headers)->assertStatus(201);
        $customCatId = $catRes->json('data.id');

        $exp1 = $this->postJson('/api/admin/expenses', [
            'expense_date' => $date,
            'category_id' => $customCatId,
            'title' => 'Beli Baterai Action Cam',
            'quantity' => 2,
            'unit_price' => 15000,
            'amount' => 30000,
            'payment_method' => 'TUNAI',
            'status' => 'PAID',
        ], $headers)->assertStatus(201);
        $exp1Id = $exp1->json('data.id');

        // Cancelled expense should NOT be included in financial totals
        $exp2 = $this->postJson('/api/admin/expenses', [
            'expense_date' => $date,
            'category_id' => $customCatId,
            'title' => 'Salah Input Pengeluaran',
            'amount' => 999999,
            'status' => 'PAID',
        ], $headers)->assertStatus(201);
        $exp2Id = $exp2->json('data.id');
        $this->postJson("/api/admin/expenses/{$exp2Id}/cancel", ['reason' => 'Transaksi duplikat'], $headers)
            ->assertStatus(200);

        // Edit exp1 amount to 25.000 -> audit history increments
        $this->putJson("/api/admin/expenses/{$exp1Id}", [
            'amount' => 25000,
            'change_note' => 'Diskon toko Rp 5.000',
        ], $headers)->assertStatus(200);

        $detailRes = $this->getJson("/api/admin/expenses/{$exp1Id}", $headers)->assertStatus(200);
        $this->assertGreaterThanOrEqual(2, count($detailRes->json('data.histories')));

        // Check Financial Report across period filters:
        // Total income = 100.000 - 25.000 refund = 75.000 (pending 50.000 excluded)
        // Total expense = 20.000 honor + 25.000 baterai = 45.000 (cancelled 999.999 excluded, zero double counting!)
        // Net profit = 75.000 - 45.000 = 30.000
        foreach ([
            ['period_type' => 'daily', 'date' => $date],
            ['period_type' => 'weekly', 'date' => $date],
            ['period_type' => 'monthly', 'month' => '2026-12'],
            ['period_type' => 'yearly', 'year' => '2026'],
            ['period_type' => 'custom', 'start_date' => '2026-12-01', 'end_date' => '2026-12-31'],
        ] as $query) {
            $repRes = $this->getJson('/api/admin/reports/financial?' . http_build_query($query), $headers);
            $repRes->assertStatus(200)
                ->assertJson([
                    'success' => true,
                    'data' => [
                        'summary' => [
                            'total_income' => 75000,
                            'total_refunds' => 25000,
                            'total_expense' => 45000,
                            'net_profit' => 30000,
                            'income_count' => 1,
                            'expense_count' => 2,
                        ],
                    ],
                ]);
        }

        // Export Excel (.xlsx) & PDF (.pdf)
        $xlsxRes = $this->get('/api/admin/reports/export/excel?period_type=monthly&month=2026-12', $headers);
        $xlsxRes->assertStatus(200);
        $xlsxBin = $xlsxRes->getContent();
        $this->assertEquals('PK', substr($xlsxBin, 0, 2));
        $this->assertStringContainsString('xl/workbook.xml', $xlsxBin);
        $this->assertStringContainsString('xl/worksheets/sheet4.xml', $xlsxBin);

        // Verify workbook.xml entry contents via local header inflate
        $pos = strpos($xlsxBin, 'xl/workbook.xml');
        $this->assertNotFalse($pos);
        // Also assert Content-Type is Excel OpenXML
        $this->assertEquals(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            $xlsxRes->headers->get('Content-Type')
        );

        $pdfRes = $this->get('/api/admin/reports/export/pdf?period_type=monthly&month=2026-12', $headers);
        $pdfRes->assertStatus(200);
        $pdfBin = $pdfRes->getContent();
        $this->assertEquals('%PDF', substr($pdfBin, 0, 4));
    }
}
