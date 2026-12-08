<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>E-Tiket {{ $reservation->reservation_code }} — Sukan River Tubing</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: 'DejaVu Sans', Arial, sans-serif;
            background: #ffffff;
            color: #18251c;
            font-size: 12px;
            line-height: 1.5;
            padding: 28px;
        }
        .ticket-wrapper {
            border: 2px solid #247844;
            border-radius: 14px;
            overflow: hidden;
        }
        .header {
            background: #247844;
            color: #ffffff;
            padding: 22px 26px;
        }
        .header-table {
            width: 100%;
            border-collapse: collapse;
        }
        .brand-title {
            font-size: 20px;
            font-weight: bold;
            letter-spacing: 0.4px;
        }
        .brand-sub {
            font-size: 11px;
            color: #d9efe1;
            margin-top: 2px;
        }
        .badge-lunas {
            display: inline-block;
            background: #ffffff;
            color: #1e663a;
            font-weight: bold;
            font-size: 11px;
            padding: 5px 14px;
            border-radius: 20px;
            letter-spacing: 0.8px;
        }
        .body {
            padding: 24px 26px;
        }
        .code-banner {
            background: #f2f8f4;
            border: 1px dashed #247844;
            border-radius: 10px;
            padding: 14px 18px;
            margin-bottom: 20px;
        }
        .code-table {
            width: 100%;
            border-collapse: collapse;
        }
        .code-label {
            font-size: 10px;
            text-transform: uppercase;
            color: #5d6a61;
            letter-spacing: 0.8px;
        }
        .code-value {
            font-size: 22px;
            font-weight: bold;
            color: #247844;
            letter-spacing: 1px;
        }
        .status-text {
            font-size: 12px;
            font-weight: bold;
            color: #1e663a;
            text-align: right;
        }
        .section-title {
            font-size: 11px;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            color: #247844;
            border-bottom: 1px solid #dce4dd;
            padding-bottom: 6px;
            margin-bottom: 12px;
        }
        .info-grid {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
        }
        .info-grid td {
            padding: 7px 6px;
            vertical-align: top;
            border-bottom: 1px solid #f0f4f1;
        }
        .info-label {
            color: #5d6a61;
            width: 36%;
            font-size: 11px;
        }
        .info-value {
            color: #18251c;
            font-weight: bold;
            font-size: 12px;
        }
        .qr-section {
            background: #fcfefc;
            border: 1px solid #dce4dd;
            border-radius: 10px;
            padding: 16px;
            margin-bottom: 20px;
        }
        .qr-table {
            width: 100%;
            border-collapse: collapse;
        }
        .qr-box {
            width: 145px;
            text-align: center;
            vertical-align: middle;
        }
        .qr-box img {
            width: 130px;
            height: 130px;
            border: 1px solid #dce4dd;
            padding: 4px;
            background: #ffffff;
            border-radius: 8px;
        }
        .notes-box {
            background: #f9fbf9;
            border-left: 4px solid #247844;
            padding: 12px 16px;
            font-size: 11px;
            color: #3f4b43;
        }
        .notes-box ul {
            margin-left: 16px;
            margin-top: 6px;
        }
        .notes-box li {
            margin-bottom: 4px;
        }
        .footer {
            background: #f2f8f4;
            border-top: 1px solid #dce4dd;
            padding: 14px 26px;
            font-size: 10px;
            color: #5d6a61;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="ticket-wrapper">
        <div class="header">
            <table class="header-table">
                <tr>
                    <td>
                        <div class="brand-title">SUKAN RIVER TUBING</div>
                        <div class="brand-sub">E-Tiket Resmi Petualangan Sungai · Desa Panembangan, Kec. Cilongok, Banyumas</div>
                    </td>
                    <td style="text-align: right; vertical-align: middle;">
                        <span class="badge-lunas">LUNAS · TERKONFIRMASI</span>
                    </td>
                </tr>
            </table>
        </div>

        <div class="body">
            <div class="code-banner">
                <table class="code-table">
                    <tr>
                        <td>
                            <div class="code-label">Kode Reservasi</div>
                            <div class="code-value">{{ $reservation->reservation_code }}</div>
                        </td>
                        <td style="vertical-align: middle; text-align: right;">
                            <div class="code-label">Status Tiket</div>
                            <div class="status-text">{{ $reservation->reservation_status }}</div>
                        </td>
                    </tr>
                </table>
            </div>

            <div class="section-title">Detail Keberangkatan &amp; Pemesan</div>
            <table class="info-grid">
                <tr>
                    <td class="info-label">Nama Pemesan</td>
                    <td class="info-value">{{ $reservation->name }}</td>
                </tr>
                <tr>
                    <td class="info-label">Nomor WhatsApp</td>
                    <td class="info-value">{{ $reservation->phone }}</td>
                </tr>
                <tr>
                    <td class="info-label">Tanggal Keberangkatan</td>
                    <td class="info-value">{{ $schedule?->date ?? '-' }}</td>
                </tr>
                <tr>
                    <td class="info-label">Jam Keberangkatan</td>
                    <td class="info-value">{{ substr((string) ($schedule?->time ?? '00:00'), 0, 5) }} WIB</td>
                </tr>
                <tr>
                    <td class="info-label">Jumlah Peserta</td>
                    <td class="info-value">{{ $reservation->participant_count }} Orang</td>
                </tr>
                <tr>
                    <td class="info-label">Total Pembayaran</td>
                    <td class="info-value">Rp {{ number_format((int) $reservation->total_price, 0, ',', '.') }} (LUNAS)</td>
                </tr>
                <tr>
                    <td class="info-label">Metode Pembayaran</td>
                    <td class="info-value">
                        {{ strtoupper((string) ($transaction?->payment_type ?: $payment?->payment_type ?: 'PEMBAYARAN DIGITAL')) }}
                        @if($transaction?->order_id)
                            — Order ID: {{ $transaction->order_id }}
                        @endif
                    </td>
                </tr>
                <tr>
                    <td class="info-label">Waktu Pelunasan</td>
                    <td class="info-value">
                        {{ ($transaction?->paid_at ?? $payment?->paid_at)?->timezone('Asia/Jakarta')->format('d M Y, H:i') ?? now()->timezone('Asia/Jakarta')->format('d M Y, H:i') }} WIB
                    </td>
                </tr>
            </table>

            <div class="qr-section">
                <table class="qr-table">
                    <tr>
                        <td class="qr-box">
                            <img src="{{ $qrDataUri }}" alt="QR Code Verifikasi {{ $reservation->reservation_code }}">
                        </td>
                        <td style="padding-left: 16px; vertical-align: middle;">
                            <div style="font-size: 13px; font-weight: bold; color: #18251c; margin-bottom: 6px;">
                                Verifikasi Tiket Otomatis
                            </div>
                            <p style="font-size: 11px; color: #5d6a61; margin-bottom: 6px;">
                                Tunjukkan QR Code atau Kode Reservasi ini kepada petugas registrasi saat tiba di basecamp Sukan River Tubing.
                            </p>
                            <p style="font-size: 10px; color: #247844; word-break: break-all;">
                                URL Verifikasi: {{ $verifyUrl }}
                            </p>
                        </td>
                    </tr>
                </table>
            </div>

            <div class="notes-box">
                <strong>Ketentuan Kedatangan &amp; Lokasi Basecamp:</strong>
                <ul>
                    <li>Lokasi: Basecamp Sukan River Tubing, Desa Panembangan, Kec. Cilongok, Kab. Banyumas, Jawa Tengah.</li>
                    <li>Peserta diharapkan hadir <strong>30 menit sebelum jam keberangkatan</strong> untuk registrasi ulang dan pembagian perlengkapan (helm, pelampung, ban tubing).</li>
                    <li>E-tiket ini sah dan diterbitkan otomatis setelah pembayaran terverifikasi di sistem Sukan River Tubing.</li>
                </ul>
            </div>
        </div>

        <div class="footer">
            Sukan River Tubing · Panembangan, Banyumas · Layanan Informasi WhatsApp: 0812-3456-7890
        </div>
    </div>
</body>
</html>
