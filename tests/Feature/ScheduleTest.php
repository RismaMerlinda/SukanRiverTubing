<?php

namespace Tests\Feature;

use App\Models\Reservation;
use App\Models\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ScheduleTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_can_get_active_schedules_list(): void
    {
        $today = now()->toDateString();
        Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $today,
            'time' => '08:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        $response = $this->getJson('/api/schedules');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ])
            ->assertJsonStructure([
                'success',
                'today',
                'data' => [
                    '*' => [
                        'id',
                        'date',
                        'time',
                        'capacity',
                        'currentParticipants',
                        'remaining',
                        'availability',
                        'is_full',
                    ],
                ],
            ]);
    }

    public function test_can_filter_schedules_by_date(): void
    {
        $date1 = now()->toDateString();
        $date2 = now()->addDays(2)->toDateString();

        Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date1,
            'time' => '09:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $date2,
            'time' => '11:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        $response = $this->getJson("/api/schedules?date={$date1}");

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals($date1, $data[0]['date']);
        $this->assertEquals('09:00', $data[0]['time']);
    }

    public function test_can_get_single_schedule_detail(): void
    {
        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => '13:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        $response = $this->getJson("/api/schedules/{$schedule->id}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'id' => $schedule->id,
                    'time' => '13:00',
                    'capacity' => 7,
                    'remaining' => 7,
                    'availability' => 'TERSEDIA',
                ],
            ]);
    }

    public function test_schedule_capacity_updates_dynamically_after_reservation(): void
    {
        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => '08:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        // Place reservation for 4 participants
        $reservationData = [
            'schedule_id' => $schedule->id,
            'name' => 'Ferry Santoso',
            'phone' => '081234567890',
            'email' => 'ferry@example.com',
            'participant_count' => 4,
            'grouping_option' => 'WAIT_GROUP',
            'payment_method' => 'FULL_PAYMENT',
        ];

        $resResponse = $this->postJson('/api/reservations', $reservationData);
        $resResponse->assertStatus(201);

        // Check schedule detail
        $schedResponse = $this->getJson("/api/schedules/{$schedule->id}");
        $schedResponse->assertStatus(200);

        $this->assertEquals(4, $schedResponse->json('data.currentParticipants'));
        $this->assertEquals(3, $schedResponse->json('data.remaining'));
    }

    public function test_can_get_calendar_month_summary(): void
    {
        $today = now()->format('Y-m-d');
        $month = now()->format('Y-m');

        Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => $today,
            'time' => '08:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        $response = $this->getJson("/api/schedules/calendar-summary?month={$month}");

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'month' => $month,
            ]);

        $data = $response->json('data');
        $this->assertArrayHasKey($today, $data);
        $this->assertEquals(7, $data[$today]['total_capacity']);
        $this->assertEquals('TERSEDIA', $data[$today]['status']);
    }

    public function test_cannot_overbook_schedule_capacity(): void
    {
        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => '08:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        // Try booking 8 participants
        $reservationData = [
            'schedule_id' => $schedule->id,
            'name' => 'Overbooked Group',
            'phone' => '081234567890',
            'participant_count' => 8,
            'grouping_option' => 'WAIT_GROUP',
            'payment_method' => 'FULL_PAYMENT',
        ];

        $response = $this->postJson('/api/reservations', $reservationData);
        $response->assertStatus(422)
            ->assertJsonValidationErrors(['participant_count']);
    }
}
