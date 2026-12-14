<?php

namespace App\Http\Controllers;

use App\Exceptions\MidtransGatewayException;
use App\Models\ChangeRequest;
use App\Models\Reservation;
use App\Services\ReservationService;
use App\Services\TicketPdfService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class ReservationController extends Controller
{
    public function __construct(
        protected ReservationService $reservationService,
        protected TicketPdfService $ticketPdfService
    ) {}

    public function create(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'schedule_id' => 'required|uuid|exists:schedules,id',
            'name' => 'required|string|max:255',
            'phone' => 'required|string|max:20',
            'whatsapp_opt_in' => 'nullable|boolean',
            'email' => 'nullable|email|max:255',
            'participant_count' => 'required|integer|min:1|max:7',
            'grouping_option' => 'nullable|string|in:COMPLETE,WAIT_GROUP,DEPART_NOW',
            'payment_method' => 'nullable|string|in:MIDTRANS,FULL_PAYMENT,ONSITE,COD',
            'checkout_mode' => 'nullable|string|in:snap,core_api',
        ]);

        try {
            $result = $this->reservationService->createReservation($validated);
            $reservationData = $result['reservation']->toArray();
            $reservationData['snap_token'] = $result['snap_token'];
            $reservationData['snap_redirect_url'] = $result['snap_redirect_url'];
            $reservationData['order_id'] = $result['order_id'];

            return response()->json([
                'success' => true,
                'message' => 'Reservasi berhasil dibuat.',
                'data' => $reservationData,
                'snap_token' => $result['snap_token'],
                'snap_redirect_url' => $result['snap_redirect_url'],
                'order_id' => $result['order_id'],
            ], 201);
        } catch (MidtransGatewayException $e) {
            return response()->json([
                'success' => false,
                'error_code' => $e->getErrorType(),
                'retryable' => $e->isRetryable(),
                'message' => $e->getMessage(),
            ], $e->getHttpStatus());
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function check(Request $request): JsonResponse
    {
        $query = $request->query('query');
        if (!$query) {
            return response()->json([
                'success' => false,
                'message' => 'Masukkan kode reservasi atau nomor telepon.',
            ], 400);
        }

        $results = $this->reservationService->checkReservation($query);

        return response()->json([
            'success' => true,
            'data' => $results,
        ]);
    }

    public function downloadTicket(string $code): Response
    {
        $reservation = Reservation::where('reservation_code', $code)->first();
        if (!$reservation) {
            return response()->json([
                'success' => false,
                'message' => 'Reservasi tidak ditemukan.',
            ], 404);
        }

        try {
            return $this->ticketPdfService->generatePdf($reservation);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function changeRequest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reservation_id' => 'required|uuid|exists:reservations,id',
            'type' => 'required|string|in:RESCHEDULE,CHANGE_PARTICIPANTS,CANCEL',
            'requested_change' => 'required|string',
            'reason' => 'nullable|string',
        ]);

        $changeRequest = ChangeRequest::create([
            'id' => (string) Str::uuid(),
            'reservation_id' => $validated['reservation_id'],
            'type' => $validated['type'],
            'requested_change' => $validated['requested_change'],
            'reason' => $validated['reason'] ?? null,
            'status' => 'PENDING',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Permintaan perubahan berhasil diajukan dan sedang ditinjau admin.',
            'data' => $changeRequest,
        ], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->only(['status', 'date', 'search', 'per_page']);
        $result = $this->reservationService->listReservations($filters);

        return response()->json([
            'success' => true,
            'data' => $result['data'],
            'meta' => [
                'current_page' => $result['current_page'],
                'last_page' => $result['last_page'],
                'total' => $result['total'],
            ],
        ]);
    }

    public function updateStatus(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'reservation_status' => 'required|string|in:MENUNGGU_PEMBAYARAN,TERKONFIRMASI,SELESAI,BATAL',
            'actual_participant_count' => 'nullable|integer|min:0|max:7',
        ]);

        $reservation = $this->reservationService->updateStatus(
            $id,
            $validated['reservation_status'],
            $validated['actual_participant_count'] ?? null
        );

        return response()->json([
            'success' => true,
            'message' => 'Status reservasi berhasil diperbarui.',
            'data' => $reservation,
        ]);
    }

    public function updateGroupingStatus(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'grouping_status' => 'required|string|max:40',
        ]);

        $reservation = $this->reservationService->updateGroupingStatus($id, $validated['grouping_status']);

        return response()->json([
            'success' => true,
            'message' => 'Status pengelompokan reservasi berhasil diperbarui.',
            'data' => $reservation,
        ]);
    }
}
