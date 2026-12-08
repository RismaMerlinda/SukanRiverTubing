<?php

namespace App\Http\Controllers;

use App\Services\RealtimeEventService;
use App\Services\SlotCapacityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RealtimeController extends Controller
{
    public function __construct(
        protected RealtimeEventService $realtime,
        protected SlotCapacityService $slotCapacity
    ) {}

    /**
     * Server-Sent Events (SSE) endpoint for real-time capacity & payment updates.
     * On single-worker cli-server (php -S), responds immediately with retry directive
     * so concurrent HTTP requests are never blocked.
     */
    public function stream(Request $request): StreamedResponse
    {
        $sinceId = (int) ($request->header('Last-Event-ID') ?: $request->query('since', 0));
        $this->slotCapacity->releaseExpiredHolds();

        return response()->stream(function () use ($sinceId) {
            $cursor = $sinceId;
            if ($cursor <= 0) {
                $cursor = $this->realtime->getLatestEventId();
                echo "id: {$cursor}\n";
                echo "event: connected\n";
                echo 'data: ' . json_encode(['latest_id' => $cursor, 'mode' => 'sse']) . "\n\n";
            }

            $isSingleWorker = PHP_SAPI === 'cli-server';
            $iterations = $isSingleWorker ? 1 : 12;

            for ($i = 0; $i < $iterations; $i++) {
                $events = $this->realtime->getEventsSince($cursor);
                foreach ($events as $ev) {
                    $cursor = $ev['id'];
                    echo "id: {$cursor}\n";
                    echo "event: {$ev['event']}\n";
                    echo 'data: ' . json_encode($ev) . "\n\n";
                }

                if ($i === 0 && empty($events)) {
                    echo ": heartbeat\n\n";
                }

                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                @flush();

                if ($isSingleWorker || connection_aborted()) {
                    break;
                }

                sleep(1);
                $this->slotCapacity->releaseExpiredHolds();
            }

            echo "retry: 3500\n\n";
            if (ob_get_level() > 0) {
                @ob_flush();
            }
            @flush();
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /**
     * JSON polling fallback & reconnect sync endpoint.
     */
    public function events(Request $request): JsonResponse
    {
        $sinceId = (int) $request->query('since', 0);
        $this->slotCapacity->releaseExpiredHolds();

        $latestId = $this->realtime->getLatestEventId();
        $events = $sinceId > 0 ? $this->realtime->getEventsSince($sinceId) : [];

        return response()->json([
            'success' => true,
            'data' => [
                'latest_id' => $latestId,
                'events' => $events,
            ],
        ]);
    }
}
