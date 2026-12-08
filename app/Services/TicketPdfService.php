<?php

namespace App\Services;

use App\Models\Reservation;
use Barryvdh\DomPDF\Facade\Pdf;
use chillerlan\QRCode\Common\EccLevel;
use chillerlan\QRCode\Output\QRMarkupSVG;
use chillerlan\QRCode\QRCode;
use chillerlan\QRCode\QROptions;
use Illuminate\Http\Response;
use RuntimeException;

class TicketPdfService
{
    public function generatePdf(Reservation $reservation): Response
    {
        $reservation->loadMissing(['schedule', 'payment', 'latestTransaction']);

        $paymentStatus = $reservation->latestTransaction?->payment_status
            ?? $reservation->payment?->payment_status
            ?? 'UNPAID';

        if ($paymentStatus !== 'PAID') {
            throw new RuntimeException('E-Tiket hanya dapat diunduh setelah pembayaran berstatus LUNAS.');
        }

        $appUrl = rtrim((string) config('app.url', 'http://localhost:8088'), '/');
        // Expose only non-sensitive reservation code in QR verification URL
        $verifyUrl = "{$appUrl}/#/cek-reservasi?code={$reservation->reservation_code}";

        $qrOptions = new QROptions([
            'outputInterface' => QRMarkupSVG::class,
            'outputBase64' => true,
            'eccLevel' => EccLevel::M,
            'scale' => 6,
            'addQuietzone' => true,
            'quietzoneSize' => 2,
        ]);

        $qrDataUri = (new QRCode($qrOptions))->render($verifyUrl);

        $tx = $reservation->latestTransaction;
        $payment = $reservation->payment;

        $pdf = Pdf::loadView('tickets.e-ticket', [
            'reservation' => $reservation,
            'schedule' => $reservation->schedule,
            'payment' => $payment,
            'transaction' => $tx,
            'qrDataUri' => $qrDataUri,
            'verifyUrl' => $verifyUrl,
        ])->setPaper('a4', 'portrait');

        return $pdf->download("E-Tiket-{$reservation->reservation_code}.pdf");
    }
}
