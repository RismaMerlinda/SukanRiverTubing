<?php

namespace Tests\Feature;

use App\Models\Admin;
use App\Models\Group;
use App\Models\Guide;
use App\Models\GuideAssignment;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;

class GroupingWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private function createAdminToken(): string
    {
        $admin = Admin::create([
            'id' => (string) Str::uuid(),
            'username' => 'admin_test',
            'email' => 'admin_grouping@sukan.test',
            'password' => Hash::make('password123'),
            'name' => 'Admin Sukan',
            'role' => 'admin',
        ]);

        return (new JwtService())->generateToken($admin)['token'];
    }

    private function createSchedule(string $date, string $time): Schedule
    {
        return Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date,
            'time' => $time,
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);
    }

    public function test_recommendations_create_with_members_overdue_guide_replace_and_dissolve(): void
    {
        $token = $this->createAdminToken();
        // Past schedule triggers automatic OVERDUE evaluation when group is active
        $pastSchedule = $this->createSchedule('2026-11-20', '09:00');
        $futureSchedule = $this->createSchedule('2026-12-28', '10:00');

        $r1 = $this->postJson('/api/reservations', [
            'schedule_id' => $pastSchedule->id,
            'name' => 'Andi Satu',
            'phone' => '081200001111',
            'participant_count' => 4,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data.id');

        $r2 = $this->postJson('/api/reservations', [
            'schedule_id' => $pastSchedule->id,
            'name' => 'Budi Dua',
            'phone' => '081200002222',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data.id');

        // Confirm both reservations so they qualify for recommendations
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/reservations/{$r1}/status", ['reservation_status' => 'TERKONFIRMASI'])
            ->assertStatus(200);
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/reservations/{$r2}/status", ['reservation_status' => 'TERKONFIRMASI'])
            ->assertStatus(200);

        // Recommendation engine detects 4 + 3 = 7 ideal match
        $recRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/groups/recommendations')
            ->assertStatus(200);
        $recs = $recRes->json('data');
        $this->assertNotEmpty($recs);
        $this->assertEquals(7, $recs[0]['total_participants']);

        // Apply recommendation -> creates group with both members
        $applyRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/apply-recommendation', [
                'schedule_id' => $pastSchedule->id,
                'reservation_ids' => $recs[0]['reservation_ids'],
            ])
            ->assertStatus(201);

        $groupId = $applyRes->json('data.id');
        $this->assertEquals('KELOMPOK_LENGKAP', $applyRes->json('data.status'));
        $this->assertEquals('KELOMPOK_LENGKAP', Reservation::findOrFail($r1)->grouping_status);
        $this->assertEquals('KELOMPOK_LENGKAP', Reservation::findOrFail($r2)->grouping_status);

        // Fetch groups triggers OVERDUE auto-detection for past schedule
        $groupsList = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/admin/groups')
            ->assertStatus(200)
            ->json('data');
        $this->assertEquals('OVERDUE', $groupsList[0]['condition_status']);

        // strict_flow prevents jumping NEW -> DONE directly
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/groups/{$groupId}/status", [
                'progress_status' => 'DONE',
                'strict_flow' => true,
            ])
            ->assertStatus(422);

        // Transition NEW -> IN_PROGRESS
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/groups/{$groupId}/status", [
                'progress_status' => 'IN_PROGRESS',
                'strict_flow' => true,
                'note' => 'Diproses oleh admin',
            ])
            ->assertStatus(200);

        // Assign guide 1 then replace with guide 2
        $g1 = Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => 'G-901',
            'name' => 'Guide Satu',
            'phone' => '081900001111',
            'rate' => 100000,
            'status' => 'TERSEDIA',
        ]);
        $g2 = Guide::create([
            'id' => (string) Str::uuid(),
            'guide_code' => 'G-902',
            'name' => 'Guide Dua',
            'phone' => '081900002222',
            'rate' => 120000,
            'status' => 'TERSEDIA',
        ]);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $g1->id,
                'group_id' => $groupId,
                'schedule_id' => $pastSchedule->id,
                'assignment_date' => $pastSchedule->date,
                'start_time' => $pastSchedule->time,
                'participant_count' => 7,
            ])
            ->assertStatus(201);

        $this->assertEquals('DITUGASKAN', Guide::findOrFail($g1->id)->status);

        // Replace with Guide 2
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/assignments', [
                'guide_id' => $g2->id,
                'group_id' => $groupId,
                'schedule_id' => $pastSchedule->id,
                'assignment_date' => $pastSchedule->date,
                'start_time' => $pastSchedule->time,
                'participant_count' => 7,
                'replace' => true,
            ])
            ->assertStatus(201);

        $this->assertEquals('TERSEDIA', Guide::findOrFail($g1->id)->status);
        $this->assertEquals('DITUGASKAN', Guide::findOrFail($g2->id)->status);

        // Confirm group -> DONE & resets OVERDUE to NORMAL & releases guide
        $confirmRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/groups/{$groupId}/confirm")
            ->assertStatus(200);
        $this->assertEquals('DONE', $confirmRes->json('data.progress_status'));
        $this->assertEquals('NORMAL', $confirmRes->json('data.condition_status'));
        $this->assertEquals('TERSEDIA', Guide::findOrFail($g2->id)->status);

        // Reopen -> IN_PROGRESS, remove a member, and dissolve group
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/groups/{$groupId}/status", [
                'progress_status' => 'IN_PROGRESS',
            ])
            ->assertStatus(200);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson("/api/admin/groups/{$groupId}/member/{$r2}")
            ->assertStatus(200);
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($r2)->grouping_status);

        // Create a future group, set PENDING condition, and dissolve it
        $r3 = $this->postJson('/api/reservations', [
            'schedule_id' => $futureSchedule->id,
            'name' => 'Citra Tiga',
            'phone' => '081200003333',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data.id');

        $futureGrp = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups', [
                'schedule_id' => $futureSchedule->id,
                'reservation_ids' => [$r3],
            ])
            ->assertStatus(201)
            ->json('data.id');

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/groups/{$futureGrp}/status", [
                'condition_status' => 'PENDING',
            ])
            ->assertStatus(200);

        $this->assertEquals('PENDING', Group::findOrFail($futureGrp)->condition_status);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->deleteJson("/api/admin/groups/{$futureGrp}")
            ->assertStatus(200);

        $this->assertNull(Group::find($futureGrp));
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($r3)->grouping_status);
        $this->assertEquals(1, GuideAssignment::where('group_id', $groupId)->where('assignment_status', 'DIBATALKAN')->count());
    }

    public function test_grouping_status_auto_recalculates_on_join_cancel_and_separates_payment_status(): void
    {
        $token = $this->createAdminToken();

        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => '2026-12-28',
            'time' => '09:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        // Booking A (3 pax, ONSITE) & Booking B (2 pax, QRIS)
        $resAId = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Andi Tiga',
            'phone' => '081277770001',
            'participant_count' => 3,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data.id');

        $resB = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Bela Dua',
            'phone' => '081277770002',
            'participant_count' => 2,
            'payment_method' => 'QRIS',
        ])->assertStatus(201)->json('data');

        $resCId = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Candra Dua',
            'phone' => '081277770003',
            'participant_count' => 2,
            'payment_method' => 'ONSITE',
        ])->assertStatus(201)->json('data.id');

        // Upload proof & approve QRIS payment as PAID (LUNAS) — grouping must stay MENUNGGU_PENGELOMPOKAN since pax < 7
        \Illuminate\Support\Facades\Storage::fake('local');
        $pngBinary = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        );
        $this->post('/api/payments/upload-proof', [
            'reservation_code' => $resB['reservation_code'],
            'payment_method' => 'QRIS',
            'proof_image' => \Illuminate\Http\UploadedFile::fake()->createWithContent('qris-proof.png', $pngBinary),
        ])->assertStatus(200);

        $paymentId = \App\Models\Payment::where('reservation_id', $resB['id'])->firstOrFail()->id;
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson("/api/admin/payments/{$paymentId}/approve")
            ->assertStatus(200);

        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($resB['id'])->grouping_status);

        // Combine A (3) + B (2) -> total 5 < 7 => status stays MENUNGGU_PENGELOMPOKAN even with PAID payment
        $groupRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups', [
                'schedule_id' => $schedule->id,
                'reservation_ids' => [$resAId, $resB['id']],
            ])
            ->assertStatus(201);

        $groupId = $groupRes->json('data.id');
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', $groupRes->json('data.status'));
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($resAId)->grouping_status);
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($resB['id'])->grouping_status);

        // Add C (2) -> total 7 >= 7 => auto transitions group & ALL members to KELOMPOK_LENGKAP
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/admin/groups/member', [
                'group_id' => $groupId,
                'reservation_id' => $resCId,
            ])
            ->assertStatus(201);

        $this->assertEquals('KELOMPOK_LENGKAP', Group::findOrFail($groupId)->status);
        $this->assertEquals('KELOMPOK_LENGKAP', Reservation::findOrFail($resAId)->grouping_status);
        $this->assertEquals('KELOMPOK_LENGKAP', Reservation::findOrFail($resB['id'])->grouping_status);
        $this->assertEquals('KELOMPOK_LENGKAP', Reservation::findOrFail($resCId)->grouping_status);

        // Cancel C -> C gets BATAL & is detached; group & remaining members drop to 5 < 7 -> MENUNGGU_PENGELOMPOKAN
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/admin/reservations/{$resCId}/status", [
                'reservation_status' => 'BATAL',
            ])
            ->assertStatus(200);

        $this->assertEquals('BATAL', Reservation::findOrFail($resCId)->grouping_status);
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Group::findOrFail($groupId)->status);
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($resAId)->grouping_status);
        $this->assertEquals('MENUNGGU_PENGELOMPOKAN', Reservation::findOrFail($resB['id'])->grouping_status);
    }
}
