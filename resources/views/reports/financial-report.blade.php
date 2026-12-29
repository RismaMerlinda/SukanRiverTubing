<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Laporan Rekapitulasi Keuangan — Sukan River Tubing</title>
    <style>
        @page {
            size: A4 portrait;
            margin: 18mm 16mm 20mm 16mm;
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: 'DejaVu Sans', Arial, sans-serif;
            font-size: 10px;
            line-height: 1.45;
            color: #18251c;
            background: #ffffff;
        }
        .header-box {
            border-bottom: 2.5px solid #142c1f;
            padding-bottom: 10px;
            margin-bottom: 14px;
        }
        .header-table {
            width: 100%;
            border-collapse: collapse;
        }
        .logo-cell {
            width: 58px;
            vertical-align: middle;
        }
        .logo-img {
            width: 48px;
            height: 48px;
            object-fit: contain;
        }
        .title-cell {
            vertical-align: middle;
            padding-left: 8px;
        }
        .org-name {
            font-size: 14px;
            font-weight: bold;
            color: #142c1f;
            letter-spacing: 0.5px;
        }
        .doc-title {
            font-size: 11.5px;
            font-weight: bold;
            color: #247844;
            margin-top: 2px;
        }
        .org-meta {
            font-size: 9px;
            color: #5d6a61;
            margin-top: 2px;
        }
        .meta-box {
            width: 100%;
            background: #f4f8f5;
            border: 1px solid #d5e2da;
            border-radius: 4px;
            padding: 8px 10px;
            margin-bottom: 14px;
        }
        .meta-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9.5px;
        }
        .meta-table td {
            padding: 2px 4px;
        }
        .section-heading {
            font-size: 10.5px;
            font-weight: bold;
            color: #142c1f;
            background: #e5f2ea;
            border-left: 4px solid #247844;
            padding: 5px 8px;
            margin: 14px 0 6px 0;
        }
        table.data-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 10px;
            font-size: 9px;
        }
        table.data-table thead {
            display: table-header-group;
        }
        table.data-table tr {
            page-break-inside: avoid;
        }
        table.data-table th {
            background: #142c1f;
            color: #ffffff;
            font-weight: bold;
            padding: 6px 6px;
            border: 1px solid #142c1f;
            text-align: left;
        }
        table.data-table td {
            padding: 5px 6px;
            border: 1px solid #d5e2da;
            vertical-align: top;
        }
        table.data-table tr.zebra td {
            background: #fafcfa;
        }
        table.data-table tr.total-row td {
            background: #e5f2ea;
            font-weight: bold;
            color: #142c1f;
            border-top: 1.5px solid #247844;
        }
        .text-right { text-align: right; }
        .text-center { text-align: center; }
        .profit-positive { color: #1e663a; font-weight: bold; }
        .profit-negative { color: #b91c1c; font-weight: bold; }
        .signature-wrap {
            margin-top: 22px;
            page-break-inside: avoid;
        }
        .sig-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 9.5px;
        }
        .sig-table td {
            width: 50%;
            text-align: center;
            vertical-align: top;
            padding: 4px 12px;
        }
        .sig-space {
            height: 54px;
        }
        .sig-line {
            display: inline-block;
            border-top: 1px solid #18251c;
            padding-top: 3px;
            min-width: 170px;
            font-weight: bold;
        }
        .footer-note {
            position: fixed;
            bottom: -12mm;
            left: 0;
            right: 0;
            font-size: 8px;
            color: #6b7280;
            border-top: 1px solid #e5e7eb;
            padding-top: 3px;
        }
        .footer-table { width: 100%; border-collapse: collapse; }
        .page-num:after { content: counter(page); }
    </style>
</head>
<body>
    @php
        $fmtRp = fn ($val) => ($val < 0 ? '-Rp ' : 'Rp ') . number_format(abs((int) $val), 0, ',', '.');
        $period = $report['period'];
        $summary = $report['summary'];
        $incomeRows = $report['income_rows'];
        $expenseRows = $report['expense_rows'];
        $catSummary = $report['category_summary'];
        $biz = $report['business'];
    @endphp

    <div class="footer-note">
        <table class="footer-table">
            <tr>
                <td>Sukan River Tubing — Laporan Rekapitulasi Keuangan Operasional</td>
                <td class="text-right">Halaman <span class="page-num"></span></td>
            </tr>
        </table>
    </div>

    <div class="header-box">
        <table class="header-table">
            <tr>
                @if ($logoBase64)
                    <td class="logo-cell">
                        <img src="{{ $logoBase64 }}" class="logo-img" alt="Logo Sukan River Tubing">
                    </td>
                @endif
                <td class="title-cell">
                    <div class="org-name">{{ $biz['name'] }}</div>
                    <div class="doc-title">LAPORAN REKAPITULASI KEUANGAN OPERASIONAL</div>
                    <div class="org-meta">{{ $biz['location'] }} | WhatsApp: {{ $biz['whatsapp'] }}</div>
                </td>
            </tr>
        </table>
    </div>

    <div class="meta-box">
        <table class="meta-table">
            <tr>
                <td style="width: 18%;"><strong>Periode Laporan</strong></td>
                <td style="width: 38%;">: {{ $period['label'] }}</td>
                <td style="width: 18%;"><strong>Tanggal Cetak</strong></td>
                <td style="width: 26%;">: {{ $report['generated_at'] }}</td>
            </tr>
            <tr>
                <td><strong>Rentang Tanggal</strong></td>
                <td>: {{ $period['start_date'] }} s.d. {{ $period['end_date'] }}</td>
                <td><strong>Dicetak Oleh</strong></td>
                <td>: {{ $printedBy }}</td>
            </tr>
        </table>
    </div>

    {{-- I. RINCIAN PEMASUKAN --}}
    <div class="section-heading">I. Rincian Pemasukan (Pembayaran Terkonfirmasi &amp; Lunas)</div>
    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 5%;" class="text-center">No</th>
                <th style="width: 12%;" class="text-center">Tgl Terima</th>
                <th style="width: 15%;">Kode Reservasi</th>
                <th style="width: 22%;">Nama Pemesan</th>
                <th style="width: 8%;" class="text-center">Peserta</th>
                <th style="width: 15%;">Metode Bayar</th>
                <th style="width: 13%;" class="text-right">Nominal</th>
                <th style="width: 10%;" class="text-center">Status</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($incomeRows as $idx => $row)
                <tr class="{{ $idx % 2 === 1 ? 'zebra' : '' }}">
                    <td class="text-center">{{ $row['no'] }}</td>
                    <td class="text-center">{{ $row['received_date'] }}</td>
                    <td>{{ $row['reservation_code'] }}</td>
                    <td>{{ $row['customer_name'] }}</td>
                    <td class="text-center">{{ $row['participant_count'] }} org</td>
                    <td>{{ $row['payment_method'] }}</td>
                    <td class="text-right">{{ $fmtRp($row['amount']) }}</td>
                    <td class="text-center">LUNAS</td>
                </tr>
            @empty
                <tr>
                    <td colspan="8" class="text-center">Tidak ada pemasukan yang telah dikonfirmasi pada periode ini.</td>
                </tr>
            @endforelse
            <tr class="total-row">
                <td colspan="6" class="text-right">Total Pemasukan ({{ count($incomeRows) }} transaksi)</td>
                <td class="text-right">{{ $fmtRp($summary['total_income']) }}</td>
                <td></td>
            </tr>
        </tbody>
    </table>

    {{-- II. RINCIAN PENGELUARAN --}}
    <div class="section-heading">II. Rincian Pengeluaran Operasional</div>
    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 5%;" class="text-center">No</th>
                <th style="width: 12%;" class="text-center">Tgl Keluar</th>
                <th style="width: 15%;">No. Transaksi</th>
                <th style="width: 18%;">Kategori</th>
                <th style="width: 20%;">Nama / Keperluan</th>
                <th style="width: 17%;">Keterangan</th>
                <th style="width: 13%;" class="text-right">Nominal</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($expenseRows as $idx => $exp)
                <tr class="{{ $idx % 2 === 1 ? 'zebra' : '' }}">
                    <td class="text-center">{{ $exp['no'] }}</td>
                    <td class="text-center">{{ $exp['expense_date'] }}</td>
                    <td>{{ $exp['transaction_number'] }}</td>
                    <td>{{ $exp['category_name'] }}</td>
                    <td>{{ $exp['title'] }}</td>
                    <td>{{ $exp['description'] }}</td>
                    <td class="text-right">{{ $fmtRp($exp['amount']) }}</td>
                </tr>
            @empty
                <tr>
                    <td colspan="7" class="text-center">Tidak ada transaksi pengeluaran terealisasi pada periode ini.</td>
                </tr>
            @endforelse
            <tr class="total-row">
                <td colspan="6" class="text-right">Total Pengeluaran ({{ count($expenseRows) }} transaksi)</td>
                <td class="text-right">{{ $fmtRp($summary['total_expense']) }}</td>
            </tr>
        </tbody>
    </table>

    {{-- III. REKAPITULASI KEUANGAN --}}
    <div class="section-heading">III. Rekapitulasi Keuangan &amp; Laba Bersih Operasional</div>
    <table class="data-table">
        <thead>
            <tr>
                <th style="width: 8%;" class="text-center">No</th>
                <th style="width: 52%;">Uraian Pos Keuangan</th>
                <th style="width: 18%;" class="text-center">Jml Transaksi</th>
                <th style="width: 22%;" class="text-right">Jumlah (Rp)</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td class="text-center">1</td>
                <td><strong>Total Pemasukan Tiket (Terkonfirmasi)</strong></td>
                <td class="text-center">{{ $summary['income_count'] }}</td>
                <td class="text-right"><strong>{{ $fmtRp($summary['total_income']) }}</strong></td>
            </tr>
            @foreach ($catSummary as $idx => $cat)
                <tr class="{{ $idx % 2 === 1 ? 'zebra' : '' }}">
                    <td class="text-center">{{ $idx + 2 }}</td>
                    <td>Pengeluaran — {{ $cat['name'] }}</td>
                    <td class="text-center">{{ $cat['transaction_count'] }}</td>
                    <td class="text-right">{{ $fmtRp($cat['total_amount']) }}</td>
                </tr>
            @endforeach
            <tr class="total-row">
                <td colspan="3" class="text-right">Total Keseluruhan Pengeluaran</td>
                <td class="text-right">{{ $fmtRp($summary['total_expense']) }}</td>
            </tr>
            <tr class="total-row">
                <td colspan="3" class="text-right">LABA BERSIH OPERASIONAL (Total Pemasukan − Total Pengeluaran)</td>
                <td class="text-right {{ $summary['net_profit'] >= 0 ? 'profit-positive' : 'profit-negative' }}">
                    {{ $fmtRp($summary['net_profit']) }}
                </td>
            </tr>
        </tbody>
    </table>

    {{-- IV. PENGESAHAN LAPORAN --}}
    <div class="section-heading">IV. Pengesahan Laporan</div>
    <div class="signature-wrap">
        <table class="sig-table">
            <tr>
                <td>
                    <div>Dibuat dan Diperiksa Oleh,</div>
                    <div><strong>Admin Operasional</strong></div>
                    <div class="sig-space"></div>
                    <div class="sig-line">{{ $printedBy }}</div>
                </td>
                <td>
                    <div>Banyumas, {{ \Carbon\Carbon::now('Asia/Jakarta')->locale('id')->translatedFormat('d F Y') }}</div>
                    <div><strong>Pengelola / Bendahara Sukan River Tubing</strong></div>
                    <div class="sig-space"></div>
                    <div class="sig-line">( ........................................ )</div>
                </td>
            </tr>
        </table>
    </div>
</body>
</html>
