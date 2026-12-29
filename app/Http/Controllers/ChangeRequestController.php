<?php

namespace App\Http\Controllers;

use App\Models\ChangeRequest;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\Setting;
use App\Models\SlotHold;
use App\Services\RealtimeEventService;
use App\Services\SlotCapacityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ChangeRequestController extends Controller
{
    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected RealtimeEventService $realtime
    ) {}

    public function index(): JsonResponse
    {
        $requests = ChangeRequest::with('reservation.schedule')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $requests,
        ]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $validated = $request->validate([
            'status' => 'required|string|in:PENDING,APPROVED,REJECTED',
            'admin_note' => 'nullable|string',
            'new_schedule_id' => 'nullable|uuid|exists:schedules,id',
            'new_participant_count' => 'nullable|integer|min:1|max:500',
        ]);

        try {
            $outcome = DB::transaction(function () use ($id, $validated) {
                $changeRequest = ChangeRequest::where('id', $id)->lockForUpdate()->firstOrFail();
                $previousStatus = $changeRequest->status;

                $reservation = Reservation::where('id', $changeRequest->reservation_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $affectedScheduleIds = [$reservation->schedule_id];
                $emitPaymentUpdated = false;

                if ($validated['status'] === 'APPROVED' && $previousStatus !== 'APPROVED') {
                    if ($changeRequest->type === 'CANCEL') {
                        $reservation->reservation_status = 'BATAL';
                        $reservation->save();

                        $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                        if ($hold) {
                            $hold->status = 'RELEASED';
                            $hold->released_at = now();
                            $hold->save();
                        }

                        $payment = Payment::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                        if ($payment && in_array($payment->payment_status, ['UNPAID', 'PENDING', 'PARTIAL'], true)) {
                            $payment->payment_status = 'CANCELLED';
                            $payment->save();
                        }

                        PaymentTransaction::where('reservation_id', $reservation->id)
                            ->whereIn('payment_status', ['UNPAID', 'PENDING', 'PARTIAL'])
                            ->update([
                                'payment_status' => 'CANCELLED',
                                'transaction_status' => 'cancel',
                            ]);

                        $emitPaymentUpdated = true;
                    } elseif ($changeRequest->type === 'RESCHEDULE' && !empty($validated['new_schedule_id'])) {
                        $newScheduleId = $validated['new_schedule_id'];
                        if ($newScheduleId !== $reservation->schedule_id) {
                            $oldScheduleId = $reservation->schedule_id;
                            $targetSchedule = Schedule::where('id', $newScheduleId)->lockForUpdate()->firstOrFail();

                            if ($targetSchedule->status === 'TIDAK_AKTIF') {
                                throw new InvalidArgumentException('Jadwal tujuan sedang tidak aktif.');
                            }

                            $targetBooked = (int) Reservation::where('schedule_id', $targetSchedule->id)
                                ->where('id', '!=', $reservation->id)
                                ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                                ->where('late_payment_conflict', false)
                                ->lockForUpdate()
                                ->sum('participant_count');

                            $maxCapacity = max(1, (int) ($targetSchedule->capacity ?? 7));
                            if (($targetBooked + $reservation->participant_count) > $maxCapacity) {
                                $remaining = max(0, $maxCapacity - $targetBooked);
                                throw new InvalidArgumentException("Kuota jadwal tujuan tidak mencukupi (tersisa {$remaining} slot).");
                            }

                            $reservation->schedule_id = $targetSchedule->id;
                            $reservation->save();

                            $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                            if ($hold) {
                                $hold->schedule_id = $targetSchedule->id;
                                $hold->save();
                            }

                            $affectedScheduleIds[] = $targetSchedule->id;
                            $affectedScheduleIds[] = $oldScheduleId;
                        }
                    } elseif ($changeRequest->type === 'CHANGE_PARTICIPANTS' && isset($validated['new_participant_count'])) {
                        $newCount = (int) $validated['new_participant_count'];
                        if ($newCount < 1) {
                            throw new InvalidArgumentException('Jumlah peserta minimal 1 orang.');
                        }
                        $schedule = Schedule::where('id', $reservation->schedule_id)->lockForUpdate()->firstOrFail();

                        $otherBooked = (int) Reservation::where('schedule_id', $schedule->id)
                            ->where('id', '!=', $reservation->id)
                            ->whereNotIn('reservation_status', SlotCapacityService::INACTIVE_RESERVATION_STATUSES)
                            ->where('late_payment_conflict', false)
                            ->lockForUpdate()
                            ->sum('participant_count');

                        $maxCapacity = max(1, (int) ($schedule->capacity ?? 7));
                        if (($otherBooked + $newCount) > $maxCapacity) {
                            $remaining = max(0, $maxCapacity - $otherBooked);
                            throw new InvalidArgumentException("Kuota sesi ini hanya dapat menampung maksimal {$remaining} peserta untuk reservasi ini.");
                        }

                        $pricePerPerson = (int) Setting::get('pricePerPerson', 25000);
                        $newTotalPrice = $newCount * $pricePerPerson;

                        $reservation->participant_count = $newCount;
                        $reservation->payment_participant_count = $newCount;
                        $reservation->total_price = $newTotalPrice;
                        $reservation->save();

                        $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                        if ($hold) {
                            $hold->participant_count = $newCount;
                            $hold->save();
                        }

                        $payment = Payment::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                        if ($payment && in_array($payment->payment_status, ['UNPAID', 'PENDING', 'PARTIAL'], true)) {
                            $payment->total_amount = $newTotalPrice;
                            $payment->remaining_amount = max(0, $newTotalPrice - (int) $payment->amount_paid);
                            $payment->save();
                        }

                        PaymentTransaction::where('reservation_id', $reservation->id)
                            ->whereIn('payment_status', ['UNPAID', 'PENDING', 'PARTIAL'])
                            ->update(['gross_amount' => $newTotalPrice]);

                        $emitPaymentUpdated = true;
                    }
                }

                $changeRequest->status = $validated['status'];
                if (array_key_exists('admin_note', $validated)) {
                    $changeRequest->admin_note = $validated['admin_note'];
                }
                $changeRequest->save();

                if ($validated['status'] === 'APPROVED' && $previousStatus !== 'APPROVED') {
                    app(\App\Services\GroupingService::class)->recalculateForReservation($reservation, 'Admin');
                }

                foreach (array_unique($affectedScheduleIds) as $sid) {
                    $sch = Schedule::where('id', $sid)->lockForUpdate()->first();
                    if ($sch) {
                        $this->slotCapacity->syncScheduleStatus($sch);
                    }
                }

                return [
                    'change_request' => $changeRequest,
                    'reservation' => $reservation,
                    'schedule_ids' => array_unique($affectedScheduleIds),
                    'emit_payment_updated' => $emitPaymentUpdated,
                ];
            });
        } catch (InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }

        /** @var ChangeRequest $changeRequest */
        $changeRequest = $outcome['change_request'];
        /** @var Reservation $reservation */
        $reservation = $outcome['reservation'];

        if ($outcome['emit_payment_updated']) {
            $this->realtime->emit('payment.updated', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'reservation_status' => $reservation->reservation_status,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);
        }

        foreach ($outcome['schedule_ids'] as $sid) {
            $sch = Schedule::find($sid);
            if ($sch) {
                $this->realtime->emitScheduleCapacity($sch, $this->slotCapacity->getScheduleMetrics($sch));
            }
        }

        return response()->json([
            'success' => true,
            'message' => 'Permintaan perubahan berhasil diproses.',
            'data' => $changeRequest->load('reservation.schedule'),
        ]);
    }
}
