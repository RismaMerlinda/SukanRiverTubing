<?php

namespace App\Services;

use App\Models\RealtimeEvent;
use App\Models\Schedule;
use Throwable;

class RealtimeEventService
{
    public function emit(string $eventName, array $payload, ?string $scheduleId = null, ?string $reservationId = null): ?RealtimeEvent
    {
        try {
            $event = RealtimeEvent::create([
                'event_name' => $eventName,
                'schedule_id' => $scheduleId,
                'reservation_id' => $reservationId,
                'payload' => $payload,
                'created_at' => now(),
            ]);

            // Keep realtime_events table compact by pruning entries older than 6 hours
            if ($event->id % 25 === 0) {
                RealtimeEvent::where('created_at', '<', now()->subHours(6))->delete();
            }

            return $event;
        } catch (Throwable) {
            return null;
        }
    }

    public function emitScheduleCapacity(Schedule $schedule, array $metrics): ?RealtimeEvent
    {
        return $this->emit('schedule.capacity.updated', [
            'schedule' => $metrics,
            'date' => $schedule->date,
            'time' => substr($schedule->time, 0, 5),
        ], $schedule->id);
    }

    public function getLatestEventId(): int
    {
        return (int) (RealtimeEvent::max('id') ?? 0);
    }

    public function getEventsSince(int $sinceId): array
    {
        return RealtimeEvent::where('id', '>', $sinceId)
            ->orderBy('id')
            ->limit(100)
            ->get()
            ->map(fn (RealtimeEvent $ev) => [
                'id' => $ev->id,
                'event' => $ev->event_name,
                'schedule_id' => $ev->schedule_id,
                'reservation_id' => $ev->reservation_id,
                'payload' => $ev->payload,
                'created_at' => $ev->created_at?->toIso8601String(),
            ])
            ->toArray();
    }
}
