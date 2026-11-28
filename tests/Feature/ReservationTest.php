<?php

namespace Tests\Feature;

use App\Models\Reservation;
use App\Models\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReservationTest extends TestCase
{
    use RefreshDatabase;

    public function test_can_fetch_schedules(): void
    {
        Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => '08:30',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        $response = $this->getJson('/api/schedules');
        $response->assertStatus(200)
            ->assertJsonStructure(['success', 'data']);
    }

    public function test_can_create_reservation_and_check_it(): void
    {
        $schedule = Schedule::create([
            'id' => (string) Str::uuid(),
            'date' => now()->toDateString(),
            'time' => '10:00',
            'capacity' => 7,
            'status' => 'AKTIF',
        ]);

        $createResponse = $this->postJson('/api/reservations', [
            'schedule_id' => $schedule->id,
            'name' => 'Budi Santoso',
            'phone' => '081234567890',
            'email' => 'budi@example.com',
            'participant_count' => 5,
            'grouping_option' => 'WAIT_GROUP',
            'payment_method' => 'FULL_PAYMENT',
        ]);

        $createResponse->assertStatus(201)
            ->assertJson([
                'success' => true,
                'data' => [
                    'name' => 'Budi Santoso',
                    'participant_count' => 5,
                    'total_price' => 125000,
                ],
            ]);

        $reservationCode = $createResponse->json('data.reservation_code');

        // Check reservation by code
        $checkResponse = $this->getJson('/api/reservations/check?query=' . $reservationCode);
        $checkResponse->assertStatus(200)
            ->assertJsonFragment([
                'reservation_code' => $reservationCode,
            ]);
    }
}
