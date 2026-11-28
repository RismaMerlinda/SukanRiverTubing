<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\Setting;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ReservationService
{
    public function createReservation(array $data): Reservation
    {
        return DB::transaction(function () use ($data) {
            // Lock schedule to prevent concurrent overbooking
            $schedule = Schedule::where('id', $data['schedule_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $maxCapacity = min(7, (int) ($schedule->capacity ?: 7));
            $requestedCount = (int) $data['participant_count'];

            if ($requestedCount < 1 || $requestedCount > 7) {
                throw new InvalidArgumentException('Jumlah peserta per sesi maksimal 7 orang.');
            }

            // Lock and calculate currently booked participants
            $bookedCount = (int) Reservation::where('schedule_id', $schedule->id)
                ->where('reservation_status', '!=', 'BATAL')
                ->lockForUpdate()
                ->sum('participant_count');

            if (($bookedCount + $requestedCount) > $maxCapacity) {
                $remaining = max(0, $maxCapacity - $bookedCount);
                if ($remaining <= 0) {
                    throw new InvalidArgumentException('Sesi keberangkatan ini sudah penuh (kapasitas 7 orang).');
                }
                throw new InvalidArgumentException("Sisa slot sesi ini hanya tersedia {$remaining} orang. Anda tidak dapat memesan {$requestedCount} orang.");
            }

            if (($bookedCount + $requestedCount) >= $maxCapacity) {
                $schedule->update(['status' => 'PENUH']);
            }

            $pricePerPerson = (int) Setting::get('pricePerPerson', 25000);
            $totalPrice = $requestedCount * $pricePerPerson;

            // Generate guaranteed unique reservation code: SRT-YYMMDD-XXX
            $todayCode = date('ymd');
            $latest = Reservation::where('reservation_code', 'LIKE', "SRT-{$todayCode}-%")
                ->orderByDesc('reservation_code')
                ->lockForUpdate()
                ->first();

            $nextNum = 1;
            if ($latest) {
                $parts = explode('-', $latest->reservation_code);
                $lastNum = (int) end($parts);
                $nextNum = $lastNum + 1;
            }

            do {
                $reservationCode = sprintf('SRT-%s-%03d', $todayCode, $nextNum);
                $exists = Reservation::where('reservation_code', $reservationCode)->exists();
                if ($exists) {
                    $nextNum++;
                }
            } while ($exists);

            // Determine grouping status
            $groupingOption = $data['grouping_option'] ?? 'WAIT_GROUP';
            $groupingStatus = 'MENUNGGU_PENGELOMPOKAN';
            if ($groupingOption === 'COMPLETE' || $requestedCount >= 7) {
                $groupingStatus = 'KELOMPOK_LENGKAP';
            } elseif ($groupingOption === 'DEPART_NOW') {
                $groupingStatus = 'SIAP_BERANGKAT';
            }

            $paymentMethod = $data['payment_method'] ?? 'FULL_PAYMENT';
            $amountPaid = 0;
            $paymentStatus = 'UNPAID';

            // If payment proof is provided or mock paid
            if ($paymentMethod === 'ONSITE') {
                $amountPaid = 0;
                $paymentStatus = 'UNPAID';
            }

            $reservation = Reservation::create([
                'id' => (string) Str::uuid(),
                'reservation_code' => $reservationCode,
                'schedule_id' => $schedule->id,
                'name' => $data['name'],
                'phone' => $data['phone'],
                'email' => $data['email'] ?? null,
                'participant_count' => $requestedCount,
                'payment_participant_count' => $requestedCount,
                'grouping_option' => $groupingOption,
                'reservation_status' => 'MENUNGGU_PEMBAYARAN',
                'grouping_status' => $groupingStatus,
                'total_price' => $totalPrice,
            ]);

            Payment::create([
                'id' => (string) Str::uuid(),
                'reservation_id' => $reservation->id,
                'payment_method' => $paymentMethod,
                'total_amount' => $totalPrice,
                'amount_paid' => $amountPaid,
                'remaining_amount' => $totalPrice - $amountPaid,
                'payment_status' => $paymentStatus,
                'transaction_code' => 'TRX-' . strtoupper(Str::random(8)),
            ]);

            return $reservation->load(['schedule', 'payment']);
        });
    }

    public function checkReservation(string $query): Collection
    {
        $cleanQuery = trim($query);

        return Reservation::with(['schedule', 'payment.histories', 'groupMember.group', 'changeRequests'])
            ->where(function ($q) use ($cleanQuery) {
                $q->where('reservation_code', 'LIKE', "%{$cleanQuery}%")
                  ->orWhere('phone', 'LIKE', "%{$cleanQuery}%")
                  ->orWhere('email', 'LIKE', "%{$cleanQuery}%");
            })
            ->orderBy('created_at', 'desc')
            ->get();
    }

    public function listReservations(array $filters = []): array
    {
        $query = Reservation::with(['schedule', 'payment', 'groupMember.group'])
            ->orderBy('created_at', 'desc');

        if (!empty($filters['status'])) {
            $query->where('reservation_status', $filters['status']);
        }

        if (!empty($filters['date'])) {
            $query->whereHas('schedule', function ($q) use ($filters) {
                $q->where('date', $filters['date']);
            });
        }

        if (!empty($filters['search'])) {
            $search = $filters['search'];
            $query->where(function ($q) use ($search) {
                $q->where('reservation_code', 'LIKE', "%{$search}%")
                  ->orWhere('name', 'LIKE', "%{$search}%")
                  ->orWhere('phone', 'LIKE', "%{$search}%");
            });
        }

        $perPage = (int) ($filters['per_page'] ?? 15);
        $paginated = $query->paginate($perPage);

        return [
            'data' => $paginated->items(),
            'current_page' => $paginated->currentPage(),
            'last_page' => $paginated->lastPage(),
            'total' => $paginated->total(),
        ];
    }

    public function updateStatus(string $id, string $status, ?int $actualParticipants = null): Reservation
    {
        $reservation = Reservation::findOrFail($id);
        $reservation->reservation_status = $status;
        if ($actualParticipants !== null) {
            $reservation->actual_participant_count = $actualParticipants;
        }
        $reservation->save();

        return $reservation->load(['schedule', 'payment']);
    }

    public function updateGroupingStatus(string $id, string $groupingStatus): Reservation
    {
        $reservation = Reservation::findOrFail($id);
        $reservation->grouping_status = $groupingStatus;
        $reservation->save();

        return $reservation;
    }
}
