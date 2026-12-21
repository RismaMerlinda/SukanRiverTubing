<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Guide;
use App\Models\GuidePayroll;
use App\Models\GuidePayrollHistory;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class GuidePayrollWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private function createAdminToken(): array
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin_payroll_' . Str::random(4),
            'email' => 'payroll_' . Str::random(4) . '@sukan.test',
            'password' => Hash::make('password123'),
            'name' => 'Admin Payroll',
            'role' => 'admin',
        ]);

        return [$admin, (new JwtService())->generateToken($admin)['token']];
    }

    public function test_weekly_payroll_period_input_payment_history_and_period_isolation(): void
    {
        [$admin, $token] = $this->createAdminToken();

        // Create 2 guides (1 active, 1 inactive)
        $g1 = Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => 'G-101',
            'name' => 'Budi Pemandu',
            'phone' => '081200001001',
            'rate' => 100000,
            'status' => 'TERSEDIA',
        ]);
        Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => 'G-102',
            'name' => 'Deni Cuti',
            'phone' => '081200001002',
            'rate' => 100000,
            'status' => 'TIDAK_AKTIF',
        ]);

        // Unauthorized blocked
        $this->getJson('/api/admin/payrolls')->assertStatus(401);

        // Create week 50 period
        $p1Res = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/payrolls/periods', [
                'year' => 2026,
                'week_number' => 50,
            ])
            ->assertStatus(201);

        $period50Id = $p1Res->json('data.id');
        $this->assertEquals('2026-W50', $p1Res->json('data.period_code'));

        // Duplicate period rejected
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/payrolls/periods', [
                'year' => 2026,
                'week_number' => 50,
            ])
            ->assertStatus(422);

        // Only 1 active guide row created with honor_amount 0 (never auto-calculated per trip or fabricated)
        $listRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson("/api/admin/payrolls?period_id={$period50Id}")
            ->assertStatus(200);

        $this->assertCount(1, $listRes->json('data'));
        $payrollId = $listRes->json('data.0.id');
        $this->assertEquals(0, $listRes->json('data.0.honor_amount'));
        $this->assertEquals('BELUM_DIBAYAR', $listRes->json('data.0.payment_status'));

        // Input weekly honor nominal
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/payrolls/{$payrollId}/amount", [
                'honor_amount' => 350000,
                'notes' => 'Honor mingguan periode W50',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.honor_amount', 350000);

        // Confirm payment
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payrolls/{$payrollId}/pay", [
                'payment_date' => '2026-12-13',
                'payment_method' => 'TRANSFER_BCA',
                'notes' => 'Transfer mingguan selesai',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.payment_status', 'SUDAH_DIBAYAR')
            ->assertJsonPath('data.confirmed_by', $admin->id);

        // Cannot pay twice
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payrolls/{$payrollId}/pay", [
                'payment_date' => '2026-12-13',
                'payment_method' => 'TUNAI',
            ])
            ->assertStatus(422);

        // Direct amount edit on paid row blocked without correction mechanism
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/payrolls/{$payrollId}/amount", [
                'honor_amount' => 400000,
            ])
            ->assertStatus(422);

        // Recorded correction works and logs history
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/payrolls/{$payrollId}/amount", [
                'honor_amount' => 375000,
                'is_correction' => true,
                'correction_reason' => 'Tambahan tunjangan piket',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.honor_amount', 375000);

        $this->assertEquals(4, GuidePayrollHistory::where('guide_payroll_id', $payrollId)->count());

        // Create new week 51 period -> prior period 50 history & amount remain unchanged
        $p2Res = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/payrolls/periods', [
                'year' => 2026,
                'week_number' => 51,
            ])
            ->assertStatus(201);

        $period51Id = $p2Res->json('data.id');

        $w51Data = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson("/api/admin/payrolls?period_id={$period51Id}")
            ->assertStatus(200);
        $this->assertEquals(0, $w51Data->json('summary.total_honor'));

        // Re-check W50 remains untouched
        $w50Recheck = GuidePayroll::findOrFail($payrollId);
        $this->assertEquals(375000, $w50Recheck->honor_amount);
        $this->assertEquals('SUDAH_DIBAYAR', $w50Recheck->payment_status);

        // Check guide history endpoint spans both periods
        $histRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson("/api/admin/payrolls/guide/{$g1->id}/history")
            ->assertStatus(200);
        $this->assertEquals(2, $histRes->json('data.summary.periods_count'));
        $this->assertEquals(375000, $histRes->json('data.summary.total_paid'));

        // Admin can adjust period start_date & end_date freely without altering prior period
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/payrolls/periods/{$period51Id}", [
                'start_date' => '2026-12-19',
                'end_date' => '2026-12-25',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.start_date', '2026-12-19')
            ->assertJsonPath('data.end_date', '2026-12-25');

        $this->assertDatabaseHas('guide_payrolls', [
            'period_id' => $period51Id,
            'start_date' => '2026-12-19',
            'end_date' => '2026-12-25',
        ]);

        // Create custom date-range period inside same week as another period
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/payrolls/periods', [
                'start_date' => '2026-12-26',
                'end_date' => '2026-12-30',
                'label' => 'Periode Khusus Akhir Tahun',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.start_date', '2026-12-26')
            ->assertJsonPath('data.end_date', '2026-12-30');
    }
}
