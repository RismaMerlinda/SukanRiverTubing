<?php

namespace App\Services;

use App\Models\Payment;
use App\Models\PaymentHistory;
use App\Models\PaymentTransaction;
use App\Models\Reservation;
use App\Models\Schedule;
use App\Models\SlotHold;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use InvalidArgumentException;

class PaymentService
{
    public const MANUAL_METHODS = ['QRIS', 'BCA_TRANSFER'];

    public function __construct(
        protected SlotCapacityService $slotCapacity,
        protected WhatsAppService $whatsApp,
        protected RealtimeEventService $realtime
    ) {}

    public function getPaymentConfig(): array
    {
        $qrisImage = ltrim((string) config('payment.qris.image', 'qris-placeholder.png'), '/');
        $qrisDir = rtrim((string) config('payment.qris.image_dir', '/images/payment'), '/');
        $qrisUrl = str_starts_with($qrisImage, 'http') || str_starts_with($qrisImage, '/')
            ? $qrisImage
            : "{$qrisDir}/{$qrisImage}";

        return [
            'methods' => [
                [
                    'id' => 'QRIS',
                    'name' => 'QRIS',
                    'subtitle' => 'Scan QRIS Sukan River Tubing lalu unggah bukti pembayaran',
                    'image_url' => $qrisUrl,
                    'merchant_name' => (string) config('payment.qris.merchant_name', 'SUKAN RIVER TUBING'),
                    'is_placeholder' => (bool) config('payment.qris.is_placeholder', true),
                ],
                [
                    'id' => 'BCA_TRANSFER',
                    'name' => 'Transfer Bank BCA',
                    'subtitle' => 'Transfer ke rekening Bank BCA lalu unggah bukti transfer',
                    'bank_name' => (string) config('payment.bca.bank_name', 'Bank Central Asia'),
                    'account_number' => (string) config('payment.bca.account_number', '1234567890'),
                    'account_holder' => (string) config('payment.bca.account_holder', 'SUKAN RIVER TUBING'),
                    'is_placeholder' => (bool) config('payment.bca.is_placeholder', true),
                ],
            ],
            'hold_minutes' => (int) config('payment.hold_minutes', 60),
            'proof_max_mb' => 5,
            'allowed_extensions' => ['jpg', 'jpeg', 'png', 'webp'],
        ];
    }

    public function getSummaryCounts(): array
    {
        return [
            'total_payments' => Payment::count(),
            'waiting_verification' => Payment::where('payment_status', 'WAITING_VERIFICATION')->count(),
            'verified_paid' => Payment::where('payment_status', 'PAID')->count(),
            'rejected_payments' => Payment::where('payment_status', 'REJECTED')->count(),
        ];
    }

    public function listPayments(array $filters = []): array
    {
        $this->slotCapacity->releaseExpiredHolds();

        $query = Payment::with([
            'reservation.schedule',
            'reservation.groupMember.group',
            'reservation.latestTransaction',
            'reservation.notificationLogs',
            'histories.actor',
            'verifier',
        ])->orderBy('created_at', 'desc');

        if (!empty($filters['search'])) {
            $search = trim((string) $filters['search']);
            $query->where(function ($q) use ($search) {
                $q->where('order_id', 'LIKE', "%{$search}%")
                    ->orWhere('transaction_code', 'LIKE', "%{$search}%")
                    ->orWhereHas('reservation', function ($rq) use ($search) {
                        $rq->where('reservation_code', 'LIKE', "%{$search}%")
                            ->orWhere('name', 'LIKE', "%{$search}%")
                            ->orWhere('phone', 'LIKE', "%{$search}%");
                    });
            });
        }

        if (!empty($filters['status'])) {
            $status = strtoupper((string) $filters['status']);
            if ($status === 'UNPAID_ALL') {
                $query->whereIn('payment_status', ['PENDING', 'UNPAID']);
            } else {
                $query->where('payment_status', $status);
            }
        }

        if (!empty($filters['method'])) {
            $method = strtoupper((string) $filters['method']);
            if ($method === 'ONSITE' || $method === 'COD') {
                $query->whereIn('payment_method', ['ONSITE', 'COD']);
            } elseif ($method === 'MANUAL') {
                $query->whereIn('payment_method', ['QRIS', 'BCA_TRANSFER', 'FULL_PAYMENT']);
            } else {
                $query->where('payment_method', $method);
            }
        }

        if (!empty($filters['date'])) {
            $date = (string) $filters['date'];
            $query->where(function ($q) use ($date) {
                $q->whereDate('created_at', $date)
                    ->orWhereHas('reservation', function ($rq) use ($date) {
                        $rq->whereDate('created_at', $date)
                            ->orWhereHas('schedule', fn ($sq) => $sq->where('date', $date));
                    });
            });
        }

        $perPage = max(1, min(100, (int) ($filters['per_page'] ?? 15)));
        $paginated = $query->paginate($perPage);

        return [
            'data' => $paginated->items(),
            'summary' => $this->getSummaryCounts(),
            'current_page' => $paginated->currentPage(),
            'last_page' => $paginated->lastPage(),
            'total' => $paginated->total(),
        ];
    }

    public function getPaymentDetail(string $paymentId): Payment
    {
        $this->slotCapacity->releaseExpiredHolds();

        return Payment::with([
            'reservation.schedule',
            'reservation.groupMember.group',
            'reservation.latestTransaction',
            'reservation.notificationLogs',
            'histories.actor',
            'verifier',
        ])->findOrFail($paymentId);
    }

    public function selectManualMethod(string $reservationCode, string $method): Reservation
    {
        $cleanMethod = strtoupper(trim($method));
        if (!in_array($cleanMethod, self::MANUAL_METHODS, true)) {
            throw new InvalidArgumentException('Metode pembayaran yang dipilih tidak valid.');
        }

        $this->slotCapacity->releaseExpiredHolds();

        $reservation = DB::transaction(function () use ($reservationCode, $cleanMethod) {
            $res = Reservation::with(['schedule', 'payment'])
                ->where('reservation_code', trim($reservationCode))
                ->lockForUpdate()
                ->first();

            if (!$res) {
                throw new InvalidArgumentException('Reservasi tidak ditemukan.');
            }

            if (in_array($res->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                throw new InvalidArgumentException('Reservasi ini sudah dibatalkan atau kedaluwarsa.');
            }

            $payment = Payment::where('reservation_id', $res->id)->lockForUpdate()->firstOrFail();

            if (in_array(strtoupper((string) $payment->payment_status), ['PAID'], true)) {
                throw new InvalidArgumentException('Pembayaran untuk reservasi ini sudah berstatus LUNAS.');
            }

            if (in_array(strtoupper((string) $payment->payment_method), ['ONSITE', 'COD'], true)) {
                throw new InvalidArgumentException('Reservasi Bayar di Lokasi tidak menggunakan transfer manual.');
            }

            $paymentType = $cleanMethod === 'QRIS' ? 'qris_manual' : 'bca_transfer';
            $payment->payment_method = $cleanMethod;
            $payment->payment_type = $paymentType;
            $payment->save();

            PaymentTransaction::where('reservation_id', $res->id)
                ->whereIn('payment_status', ['PENDING', 'UNPAID', 'REJECTED'])
                ->update([
                    'payment_method' => $cleanMethod,
                    'payment_type' => $paymentType,
                ]);

            return $res;
        });

        return $reservation->fresh([
            'schedule',
            'payment.histories.actor',
            'payment.verifier',
            'latestTransaction',
            'slotHold',
            'notificationLogs',
        ]);
    }

    public function uploadProof(string $reservationCode, string $method, UploadedFile $file): Reservation
    {
        $cleanMethod = strtoupper(trim($method));
        if (!in_array($cleanMethod, self::MANUAL_METHODS, true)) {
            throw new InvalidArgumentException('Pilih metode pembayaran QRIS atau Transfer Bank BCA.');
        }

        $this->slotCapacity->releaseExpiredHolds();

        $resPrecheck = Reservation::with('payment')
            ->where('reservation_code', trim($reservationCode))
            ->first();

        if (!$resPrecheck) {
            throw new InvalidArgumentException('Reservasi tidak ditemukan.');
        }
        if (in_array($resPrecheck->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
            throw new InvalidArgumentException('Reservasi sudah dibatalkan atau kedaluwarsa. Silakan buat reservasi baru.');
        }
        if ($resPrecheck->payment && in_array(strtoupper((string) $resPrecheck->payment->payment_method), ['ONSITE', 'COD'], true)) {
            throw new InvalidArgumentException('Reservasi Bayar di Lokasi tidak memerlukan upload bukti pembayaran.');
        }
        if ($resPrecheck->payment && $resPrecheck->payment->payment_status === 'PAID') {
            throw new InvalidArgumentException('Pembayaran untuk reservasi ini sudah berstatus LUNAS.');
        }

        $extension = strtolower($file->getClientOriginalExtension() ?: ($file->extension() ?: 'jpg'));
        if (!in_array($extension, ['jpg', 'jpeg', 'png', 'webp'], true)) {
            $extension = 'jpg';
        }

        $originalName = Str::limit(preg_replace('/[^A-Za-z0-9._-]/', '_', (string) $file->getClientOriginalName()), 180, '');
        if ($originalName === '' || $originalName === '_') {
            $originalName = "bukti-{$resPrecheck->reservation_code}.{$extension}";
        }

        $storedFileName = now()->format('YmdHis') . '-' . Str::lower(Str::random(8)) . '.' . $extension;
        $storedPath = $file->storeAs("payment-proofs/{$resPrecheck->reservation_code}", $storedFileName, 'local');

        if (!$storedPath) {
            throw new InvalidArgumentException('Gagal menyimpan file bukti pembayaran.');
        }

        try {
            $updated = DB::transaction(function () use ($resPrecheck, $cleanMethod, $originalName, $storedPath) {
                $reservation = Reservation::where('id', $resPrecheck->id)->lockForUpdate()->firstOrFail();
                if (in_array($reservation->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                    throw new InvalidArgumentException('Reservasi sudah tidak aktif.');
                }

                $payment = Payment::where('reservation_id', $reservation->id)->lockForUpdate()->firstOrFail();
                if ($payment->payment_status === 'PAID') {
                    throw new InvalidArgumentException('Pembayaran sudah berstatus LUNAS.');
                }

                $paymentType = $cleanMethod === 'QRIS' ? 'qris_manual' : 'bca_transfer';
                $now = now();

                // Bill amount ALWAYS stays anchored to backend reservation/payment calculation
                $payment->payment_method = $cleanMethod;
                $payment->payment_type = $paymentType;
                $payment->payment_status = 'WAITING_VERIFICATION';
                $payment->proof_file = $originalName;
                $payment->proof_path = $storedPath;
                $payment->uploaded_at = $now;
                $payment->rejection_reason = null;
                $payment->save();

                PaymentHistory::create([
                    'id' => (string) Str::uuid(),
                    'payment_id' => $payment->id,
                    'amount' => (int) $payment->total_amount,
                    'type' => 'PROOF_UPLOADED',
                    'payment_method' => $cleanMethod,
                    'transaction_code' => $payment->order_id ?: $reservation->reservation_code,
                    'proof_file' => $originalName,
                    'proof_path' => $storedPath,
                    'uploaded_at' => $now,
                    'note' => "Pelanggan mengunggah bukti pembayaran via {$cleanMethod}.",
                ]);

                PaymentTransaction::where('reservation_id', $reservation->id)
                    ->whereIn('payment_status', ['PENDING', 'UNPAID', 'WAITING_VERIFICATION', 'REJECTED'])
                    ->update([
                        'payment_method' => $cleanMethod,
                        'payment_type' => $paymentType,
                        'payment_status' => 'WAITING_VERIFICATION',
                        'transaction_status' => 'waiting_verification',
                    ]);

                // Pause hold expiry while admin reviews uploaded proof
                $reservation->hold_expires_at = null;
                $reservation->save();

                $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                if ($hold && $hold->status === 'HELD') {
                    $hold->expires_at = null;
                    $hold->save();
                }

                return $reservation;
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($storedPath);
            throw $e;
        }

        $this->realtime->emit('payment.updated', [
            'reservation_id' => $updated->id,
            'reservation_code' => $updated->reservation_code,
            'payment_status' => 'WAITING_VERIFICATION',
            'schedule_id' => $updated->schedule_id,
        ], $updated->schedule_id, $updated->id);

        return $updated->fresh([
            'schedule',
            'payment.histories.actor',
            'payment.verifier',
            'latestTransaction',
            'slotHold',
            'notificationLogs',
        ]);
    }

    public function approvePayment(string $paymentId, ?string $adminId = null, ?string $note = null): Payment
    {
        $result = DB::transaction(function () use ($paymentId, $adminId, $note) {
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->firstOrFail();

            if ($payment->payment_status === 'PAID') {
                throw new InvalidArgumentException('Pembayaran ini sudah berstatus LUNAS.');
            }

            $reservation = Reservation::where('id', $payment->reservation_id)->lockForUpdate()->firstOrFail();
            if (in_array($reservation->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                throw new InvalidArgumentException('Tidak dapat menyetujui pembayaran untuk reservasi yang sudah dibatalkan atau kedaluwarsa.');
            }

            $now = now();
            $paidDelta = max(0, (int) $payment->total_amount - (int) $payment->amount_paid);
            $noteText = trim((string) $note) !== ''
                ? trim((string) $note)
                : 'Pembayaran diverifikasi dan disetujui oleh admin.';

            PaymentHistory::create([
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'amount' => $paidDelta > 0 ? $paidDelta : (int) $payment->total_amount,
                'type' => 'VERIFIED_APPROVED',
                'payment_method' => $payment->payment_method,
                'transaction_code' => $payment->order_id ?: $reservation->reservation_code,
                'proof_file' => $payment->proof_file,
                'proof_path' => $payment->proof_path,
                'uploaded_at' => $payment->uploaded_at,
                'acted_by' => $adminId,
                'note' => $noteText,
            ]);

            $payment->amount_paid = (int) $payment->total_amount;
            $payment->remaining_amount = 0;
            $payment->payment_status = 'PAID';
            $payment->paid_at = $payment->paid_at ?? $now;
            $payment->verified_at = $now;
            $payment->verified_by = $adminId;
            $payment->rejection_reason = null;
            $payment->admin_note = $noteText;
            $payment->payment_type = $payment->payment_type
                ?: ($payment->payment_method === 'QRIS' ? 'qris_manual' : ($payment->payment_method === 'ONSITE' ? 'cash_onsite' : 'bca_transfer'));
            $payment->save();

            $txUpdate = [
                'payment_status' => 'PAID',
                'transaction_status' => 'settlement',
                'payment_method' => $payment->payment_method,
                'payment_type' => $payment->payment_type,
                'paid_at' => $payment->paid_at,
            ];
            if ($payment->order_id) {
                PaymentTransaction::where('order_id', $payment->order_id)->update($txUpdate);
            } else {
                PaymentTransaction::where('reservation_id', $payment->reservation_id)->update($txUpdate);
            }

            if (in_array($reservation->reservation_status, ['MENUNGGU_PEMBAYARAN', 'TERKONFIRMASI'], true)) {
                $reservation->reservation_status = 'TERKONFIRMASI';
                $reservation->confirmed_at = $reservation->confirmed_at ?? $now;
                $reservation->hold_expires_at = null;
                $reservation->save();
            }

            $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
            if ($hold) {
                $hold->status = 'CONFIRMED';
                $hold->expires_at = null;
                $hold->save();
            }

            $schedule = Schedule::where('id', $reservation->schedule_id)->lockForUpdate()->first();
            if ($schedule) {
                $this->slotCapacity->syncScheduleStatus($schedule);
            }

            return [
                'payment' => $payment,
                'reservation' => $reservation,
            ];
        });

        /** @var Payment $payment */
        $payment = $result['payment'];
        /** @var Reservation $reservation */
        $reservation = $result['reservation'];

        $this->whatsApp->sendPaidConfirmation($reservation);

        $this->realtime->emit('payment.updated', [
            'reservation_id' => $reservation->id,
            'reservation_code' => $reservation->reservation_code,
            'payment_status' => 'PAID',
            'schedule_id' => $reservation->schedule_id,
        ], $reservation->schedule_id, $reservation->id);

        $this->realtime->emit('reservation.confirmed', [
            'reservation_id' => $reservation->id,
            'reservation_code' => $reservation->reservation_code,
            'schedule_id' => $reservation->schedule_id,
        ], $reservation->schedule_id, $reservation->id);

        $schedule = Schedule::find($reservation->schedule_id);
        if ($schedule) {
            $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));
        }

        return $this->getPaymentDetail($payment->id);
    }

    public function rejectPayment(string $paymentId, string $reason, ?string $adminId = null): Payment
    {
        $cleanReason = trim($reason);
        if ($cleanReason === '') {
            throw new InvalidArgumentException('Alasan penolakan wajib diisi.');
        }

        $reservation = DB::transaction(function () use ($paymentId, $cleanReason, $adminId) {
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->firstOrFail();

            if ($payment->payment_status === 'PAID') {
                throw new InvalidArgumentException('Pembayaran yang sudah LUNAS tidak dapat ditolak.');
            }

            $reservation = Reservation::where('id', $payment->reservation_id)->lockForUpdate()->firstOrFail();
            if (in_array($reservation->reservation_status, ['BATAL', 'KADALUARSA', 'GAGAL'], true)) {
                throw new InvalidArgumentException('Reservasi sudah tidak aktif.');
            }

            $now = now();
            $holdMinutes = (int) config('payment.hold_minutes', 60);
            $newExpiry = $now->copy()->addMinutes($holdMinutes);

            PaymentHistory::create([
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'amount' => (int) $payment->total_amount,
                'type' => 'VERIFIED_REJECTED',
                'payment_method' => $payment->payment_method,
                'transaction_code' => $payment->order_id ?: $reservation->reservation_code,
                'proof_file' => $payment->proof_file,
                'proof_path' => $payment->proof_path,
                'uploaded_at' => $payment->uploaded_at,
                'acted_by' => $adminId,
                'rejection_reason' => $cleanReason,
                'note' => "Pembayaran ditolak admin: {$cleanReason}",
            ]);

            $payment->payment_status = 'REJECTED';
            $payment->verified_at = $now;
            $payment->verified_by = $adminId;
            $payment->rejection_reason = $cleanReason;
            $payment->admin_note = $cleanReason;
            $payment->expired_at = $newExpiry;
            $payment->save();

            PaymentTransaction::where('reservation_id', $reservation->id)
                ->whereIn('payment_status', ['PENDING', 'UNPAID', 'WAITING_VERIFICATION', 'REJECTED'])
                ->update([
                    'payment_status' => 'REJECTED',
                    'transaction_status' => 'rejected',
                    'expired_at' => $newExpiry,
                ]);

            if ($reservation->reservation_status !== 'TERKONFIRMASI') {
                $reservation->reservation_status = 'MENUNGGU_PEMBAYARAN';
            }
            $reservation->hold_expires_at = $newExpiry;
            $reservation->save();

            $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
            if ($hold) {
                $hold->status = 'HELD';
                $hold->expires_at = $newExpiry;
                $hold->released_at = null;
                $hold->save();
            }

            return $reservation;
        });

        $this->realtime->emit('payment.updated', [
            'reservation_id' => $reservation->id,
            'reservation_code' => $reservation->reservation_code,
            'payment_status' => 'REJECTED',
            'schedule_id' => $reservation->schedule_id,
        ], $reservation->schedule_id, $reservation->id);

        return $this->getPaymentDetail($paymentId);
    }

    public function recordPayment(string $paymentId, array $data, ?string $adminId = null): Payment
    {
        $result = DB::transaction(function () use ($paymentId, $data, $adminId) {
            $payment = Payment::where('id', $paymentId)->lockForUpdate()->firstOrFail();

            if ($payment->payment_status === 'PAID' || (int) $payment->remaining_amount <= 0) {
                throw new InvalidArgumentException('Pembayaran ini sudah berstatus LUNAS.');
            }

            $amount = (int) $data['amount'];
            if ($amount <= 0) {
                throw new InvalidArgumentException('Nominal pembayaran harus lebih dari 0.');
            }
            if ($amount > (int) $payment->remaining_amount) {
                throw new InvalidArgumentException('Nominal pembayaran melebihi sisa tagihan (Rp ' . number_format((int) $payment->remaining_amount, 0, ',', '.') . ').');
            }

            $type = $data['type'] ?? 'PELUNASAN';
            $trxCode = $data['transaction_code'] ?? ($payment->order_id ?: ('COD-' . strtoupper(Str::random(8))));
            $now = now();

            PaymentHistory::create([
                'id' => (string) Str::uuid(),
                'payment_id' => $payment->id,
                'amount' => $amount,
                'type' => $type,
                'payment_method' => $payment->payment_method,
                'transaction_code' => $trxCode,
                'acted_by' => $adminId,
                'note' => $data['note'] ?? 'Pembayaran diverifikasi langsung oleh admin.',
            ]);

            $payment->amount_paid += $amount;
            $payment->remaining_amount = max(0, $payment->total_amount - $payment->amount_paid);
            $payment->payment_type = $payment->payment_type ?: ($payment->payment_method === 'ONSITE' ? 'cash_onsite' : 'manual_transfer');

            if ($payment->remaining_amount <= 0) {
                $payment->payment_status = 'PAID';
                $payment->paid_at = $now;
                $payment->verified_at = $now;
                $payment->verified_by = $adminId;
                $payment->rejection_reason = null;
                $payment->admin_note = $data['note'] ?? 'Pembayaran diverifikasi langsung oleh admin.';
            } else {
                $payment->payment_status = 'PARTIAL';
            }

            $payment->save();

            // Sync payment_transactions if present (or match by reservation_id)
            $txUpdate = [
                'payment_status' => $payment->payment_status,
                'transaction_status' => $payment->payment_status === 'PAID' ? 'settlement' : 'partial',
                'payment_type' => $payment->payment_type,
                'paid_at' => $payment->paid_at,
            ];
            if ($payment->order_id) {
                PaymentTransaction::where('order_id', $payment->order_id)->update($txUpdate);
            } else {
                PaymentTransaction::where('reservation_id', $payment->reservation_id)->update($txUpdate);
            }

            $reservation = Reservation::where('id', $payment->reservation_id)->lockForUpdate()->first();
            $becamePaid = false;

            if ($reservation && $payment->payment_status === 'PAID') {
                if (in_array($reservation->reservation_status, ['MENUNGGU_PEMBAYARAN', 'TERKONFIRMASI'], true)) {
                    $reservation->reservation_status = 'TERKONFIRMASI';
                    $reservation->confirmed_at = $reservation->confirmed_at ?? $now;
                    $reservation->hold_expires_at = null;
                    $reservation->save();
                }

                $hold = SlotHold::where('reservation_id', $reservation->id)->lockForUpdate()->first();
                if ($hold) {
                    $hold->status = 'CONFIRMED';
                    $hold->expires_at = null;
                    $hold->save();
                }

                $schedule = Schedule::where('id', $reservation->schedule_id)->lockForUpdate()->first();
                if ($schedule) {
                    $this->slotCapacity->syncScheduleStatus($schedule);
                }

                $becamePaid = true;
            }

            return [
                'payment' => $payment,
                'reservation' => $reservation,
                'became_paid' => $becamePaid,
            ];
        });

        /** @var Payment $payment */
        $payment = $result['payment'];
        /** @var Reservation|null $reservation */
        $reservation = $result['reservation'];

        if ($result['became_paid'] && $reservation) {
            $this->whatsApp->sendPaidConfirmation($reservation);

            $this->realtime->emit('payment.updated', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'payment_status' => $payment->payment_status,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);

            $this->realtime->emit('reservation.confirmed', [
                'reservation_id' => $reservation->id,
                'reservation_code' => $reservation->reservation_code,
                'schedule_id' => $reservation->schedule_id,
            ], $reservation->schedule_id, $reservation->id);

            $schedule = Schedule::find($reservation->schedule_id);
            if ($schedule) {
                $this->realtime->emitScheduleCapacity($schedule, $this->slotCapacity->getScheduleMetrics($schedule));
            }
        }

        return $this->getPaymentDetail($payment->id);
    }
}
