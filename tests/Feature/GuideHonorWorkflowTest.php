<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Guide;
use App\Models\GuideAssignment;
use App\Models\GuideHonorHistory;
use App\Models\Payment;
use App\Models\Schedule;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class GuideHonorWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private function createAdminToken(): array
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin_honor_' . Str::random(4),
            'email' => 'honor_' . Str::random(4) . '@sukan.test',
            'password' => Hash::make('password123'),
            'name' => 'Admin Keuangan',
            'role' => 'admin',
        ]);

        return [$admin, (new JwtService())->generateToken($admin)['token']];
    }

    private function createSchedule(string $date = '2026-12-26', string $time = '09:00'): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date,
            'time' => $time,
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);
    }

    public function test_honor_requires_completed_task_records_immutable_history_and_preserves_historical_rate(): void
    {
        [$admin, $token] = $this->createAdminToken();
        $scheduleA = $this->createSchedule('2026-12-26', '09:00');
        $scheduleB = $this->createSchedule('2026-12-27', '11:00');

        // 1. Customer books with ONSITE payment (UNPAID) & joins group
        $res1 = $this->postJson('/api/reservations', [
            'schedule_id' => $scheduleA->id,
            'name' => 'Pelanggan Satu',
            'phone' => '081211112222',
            'participant_count' => 5,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data');

        $res2 = $this->postJson('/api/reservations', [
            'schedule_id' => $scheduleA->id,
            'name' => 'Pelanggan Dua',
            'phone' => '081211113333',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data');

        $groupAId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups', [
                'schedule_id' => $scheduleA->id,
                'reservation_ids' => [$res1['id']],
            ])
            ->assertStatus(201)
            ->json('data.id');

        // Create guide with rate 100000
        $guide = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/guides', [
                'name' => 'Pemandu Hendra',
                'phone' => '081355551111',
                'rate' => 100000,
            ])
            ->assertStatus(201)
            ->json('data');

        // Assign guide while group only has 5 participants
        $assignmentId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $guide['id'],
                'group_id' => $groupAId,
                'schedule_id' => $scheduleA->id,
                'assignment_date' => $scheduleA->date,
                'start_time' => $scheduleA->time,
                'participant_count' => 5,
            ])
            ->assertStatus(201)
            ->json('data.id');

        // Add second reservation -> assignment participant_count syncs to 7
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/member', [
                'group_id' => $groupAId,
                'reservation_id' => $res2['id'],
            ])
            ->assertStatus(201);

        $this->assertEquals(7, GuideAssignment::findOrFail($assignmentId)->participant_count);

        // Unauthorized attempt blocked
        $this->withHeader('Authorization', '')
            ->patchJson("/api/admin/assignments/{$assignmentId}/honor-payment", [
                'payment_status' => 'SUDAH_DIBAYAR',
                'payment_date' => '2026-12-26',
                'payment_method' => 'TUNAI',
            ])
            ->assertStatus(401);

        // Attempt to pay honor while task is still DITUGASKAN -> rejected 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/assignments/{$assignmentId}/honor-payment", [
                'payment_status' => 'SUDAH_DIBAYAR',
                'payment_date' => '2026-12-26',
                'payment_method' => 'TUNAI',
            ])
            ->assertStatus(422);

        // Complete the group -> assignment_status becomes SELESAI
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/groups/{$groupAId}/status", [
                'progress_status' => 'DONE',
            ])
            ->assertStatus(200);

        $this->assertEquals('SELESAI', GuideAssignment::findOrFail($assignmentId)->assignment_status);

        // Duplicate assignment of same guide on same completed group is rejected 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $guide['id'],
                'group_id' => $groupAId,
                'schedule_id' => $scheduleA->id,
                'assignment_date' => $scheduleA->date,
                'start_time' => $scheduleA->time,
                'participant_count' => 7,
            ])
            ->assertStatus(422);

        // Pay guide honor successfully
        $payRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/assignments/{$assignmentId}/honor-payment", [
                'payment_status' => 'SUDAH_DIBAYAR',
                'payment_date' => '2026-12-26',
                'payment_method' => 'TRANSFER_BCA',
                'payment_note' => 'Transfer ke rekening BCA pemandu',
            ])
            ->assertStatus(200);

        $payRes->assertJsonPath('data.payment_status', 'SUDAH_DIBAYAR');
        $payRes->assertJsonPath('data.paid_by_name', $admin->name);

        // History created & customer reservation payment remained UNPAID
        $this->assertEquals(1, GuideHonorHistory::where('guide_assignment_id', $assignmentId)->count());
        $this->assertDatabaseHas('guide_honor_histories', [
            'guide_assignment_id' => $assignmentId,
            'amount' => 100000,
            'payment_status' => 'SUDAH_DIBAYAR',
            'payment_method' => 'TRANSFER_BCA',
            'recorded_by_name' => $admin->name,
        ]);
        $this->assertEquals('UNPAID', Payment::where('reservation_id', $res1['id'])->firstOrFail()->payment_status);

        // Duplicate honor payment rejected 422
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/assignments/{$assignmentId}/honor-payment", [
                'payment_status' => 'SUDAH_DIBAYAR',
                'payment_date' => '2026-12-26',
                'payment_method' => 'TUNAI',
            ])
            ->assertStatus(422);

        // Configure system tariff rate to 135000 & SYSTEM mode
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/settings', [
                'settings' => [
                    'guideHonorRate' => '135000',
                    'guideHonorRateMode' => 'SYSTEM',
                ],
            ])
            ->assertStatus(200);

        // New group + assignment uses new tariff 135000 while old assignment stays 100000
        $res3 = $this->postJson('/api/reservations', [
            'schedule_id' => $scheduleB->id,
            'name' => 'Pelanggan Tiga',
            'phone' => '081211114444',
            'participant_count' => 7,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data');

        $groupBId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups', [
                'schedule_id' => $scheduleB->id,
                'reservation_ids' => [$res3['id']],
            ])
            ->assertStatus(201)
            ->json('data.id');

        $newAssignmentId = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $guide['id'],
                'group_id' => $groupBId,
                'schedule_id' => $scheduleB->id,
                'assignment_date' => $scheduleB->date,
                'start_time' => $scheduleB->time,
                'participant_count' => 7,
            ])
            ->assertStatus(201)
            ->json('data.id');

        $this->assertEquals(100000, GuideAssignment::findOrFail($assignmentId)->rate);
        $this->assertEquals(135000, GuideAssignment::findOrFail($newAssignmentId)->rate);

        // Check backend summary endpoint returns exact totals
        $honorRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/assignments/honors')
            ->assertStatus(200);

        $honorRes->assertJsonPath('summary.total_honor', 235000);
        $honorRes->assertJsonPath('summary.total_paid', 100000);
        $honorRes->assertJsonPath('summary.total_unpaid', 135000);
        $honorRes->assertJsonPath('rate_config.guideHonorRate', 135000);
        $honorRes->assertJsonPath('rate_config.guideHonorRateMode', 'SYSTEM');
    }
}
