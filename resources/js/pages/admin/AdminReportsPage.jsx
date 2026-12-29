import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  FileSpreadsheet,
  FileText,
  TrendingUp,
  TrendingDown,
  Scale,
  Calendar,
  RefreshCw,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

const PERIOD_TABS = [
  { id: 'daily', label: 'Harian' },
  { id: 'weekly', label: 'Mingguan' },
  { id: 'monthly', label: 'Bulanan' },
  { id: 'yearly', label: 'Tahunan' },
  { id: 'custom', label: 'Rentang Custom' },
];

function formatRp(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString('id-ID');
  return num < 0 ? `-Rp ${abs}` : `Rp ${abs}`;
}

function triggerBlobDownload(blobData, filename) {
  const url = URL.createObjectURL(blobData);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export default function AdminReportsPage() {
  const today = useMemo(() => new Date().toISOString().split('T')[0], []);
  const currentMonth = useMemo(() => today.slice(0, 7), [today]);
  const currentYear = useMemo(() => today.slice(0, 4), [today]);

  const [periodType, setPeriodType] = useState('monthly');
  const [dateInput, setDateInput] = useState(today);
  const [monthInput, setMonthInput] = useState(currentMonth);
  const [yearInput, setYearInput] = useState(currentYear);
  const [startDateInput, setStartDateInput] = useState(`${currentMonth}-01`);
  const [endDateInput, setEndDateInput] = useState(today);

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exportingType, setExportingType] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const buildQueryParams = useCallback(() => {
    const params = { period_type: periodType };
    if (periodType === 'daily' || periodType === 'weekly') {
      params.date = dateInput;
    } else if (periodType === 'monthly') {
      params.month = monthInput;
    } else if (periodType === 'yearly') {
      params.year = yearInput;
    } else if (periodType === 'custom') {
      params.start_date = startDateInput;
      params.end_date = endDateInput;
    }
    return params;
  }, [periodType, dateInput, monthInput, yearInput, startDateInput, endDateInput]);

  const loadReport = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setErrorMsg('');
      const res = await AdminService.getFinancialReport(buildQueryParams());
      if (res.data?.success) {
        setReport(res.data.data);
      } else {
        setErrorMsg('Gagal memuat laporan keuangan.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gagal memuat laporan rekapitulasi.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.cancelled', 'reservation.expired'],
    () => {
      loadReport(true);
    }
  );

  const handleExportExcel = async () => {
    try {
      setExportingType('excel');
      const res = await AdminService.exportFinancialExcel(buildQueryParams());
      const start = report?.period?.start_date || startDateInput;
      const end = report?.period?.end_date || endDateInput;
      triggerBlobDownload(res.data, `Laporan_Keuangan_Sukan_River_Tubing_${start}_sd_${end}.xlsx`);
    } catch {
      setErrorMsg('Gagal mengekspor laporan Excel (.xlsx).');
    } finally {
      setExportingType('');
    }
  };

  const handleExportPdf = async () => {
    try {
      setExportingType('pdf');
      const res = await AdminService.exportFinancialPdf(buildQueryParams());
      const start = report?.period?.start_date || startDateInput;
      const end = report?.period?.end_date || endDateInput;
      triggerBlobDownload(res.data, `Laporan_Keuangan_Sukan_River_Tubing_${start}_sd_${end}.pdf`);
    } catch {
      setErrorMsg('Gagal mengekspor laporan PDF (.pdf).');
    } finally {
      setExportingType('');
    }
  };

  const summary = report?.summary || {
    total_income: 0,
    total_refunds: 0,
    total_expense: 0,
    net_profit: 0,
    income_count: 0,
    expense_count: 0,
  };
  const operational = report?.operational || {};
  const incomeRows = report?.income_rows || [];
  const expenseRows = report?.expense_rows || [];
  const categorySummary = report?.category_summary || [];
  const chartSeries = (report?.chart_series || []).slice(-14);

  const maxChartVal = useMemo(() => {
    if (chartSeries.length === 0) return 1;
    return Math.max(...chartSeries.flatMap((c) => [c.income, c.expense]), 1);
  }, [chartSeries]);

  return (
    <div className="space-y-4">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xl font-bold text-[#18251c]">Laporan Keuangan</h2>
          {report?.period?.label && (
            <span className="rounded-lg bg-[#e5f2ea] px-2.5 py-1 text-[11px] font-semibold text-[#142c1f] whitespace-nowrap">
              {report.period.start_date} s.d. {report.period.end_date}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadReport(false)}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={Boolean(exportingType) || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#247844] bg-white px-3.5 text-xs font-semibold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>{exportingType === 'excel' ? 'Mengekspor...' : 'Export Excel'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={Boolean(exportingType) || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#142c1f] px-3.5 text-xs font-semibold text-white hover:bg-[#1e3f2d] shadow-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>{exportingType === 'pdf' ? 'Mengekspor...' : 'Export PDF'}</span>
          </button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {PERIOD_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPeriodType(t.id)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                periodType === t.id
                  ? 'bg-[#247844] text-white'
                  : 'bg-[#f4f7f4] text-[#5d6a61] hover:text-[#18251c]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(periodType === 'daily' || periodType === 'weekly') && (
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#247844]" />
              <input
                type="date"
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="rounded-lg border border-[#dce4dd] px-3 py-1.5 text-[#18251c]"
              />
            </div>
          )}

          {periodType === 'monthly' && (
            <input
              type="month"
              value={monthInput}
              onChange={(e) => setMonthInput(e.target.value)}
              className="rounded-lg border border-[#dce4dd] px-3 py-1.5 text-[#18251c]"
            />
          )}

          {periodType === 'yearly' && (
            <input
              type="number"
              min="2020"
              max="2099"
              value={yearInput}
              onChange={(e) => setYearInput(e.target.value)}
              className="w-28 rounded-lg border border-[#dce4dd] px-3 py-1.5 text-[#18251c]"
            />
          )}

          {periodType === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDateInput}
                onChange={(e) => setStartDateInput(e.target.value)}
                className="rounded-lg border border-[#dce4dd] px-2.5 py-1.5 text-[#18251c]"
              />
              <span className="text-[#5d6a61]">s.d.</span>
              <input
                type="date"
                value={endDateInput}
                onChange={(e) => setEndDateInput(e.target.value)}
                className="rounded-lg border border-[#dce4dd] px-2.5 py-1.5 text-[#18251c]"
              />
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 3 Primary Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="px-4 py-3.5 rounded-xl bg-white border border-[#dce4dd] flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-[#5d6a61] block">Total Pemasukan</span>
            <div className="text-xl font-black text-[#247844] mt-0.5 tabular-nums whitespace-nowrap">{formatRp(summary.total_income)}</div>
          </div>
          <span className="w-9 h-9 rounded-lg bg-[#e5f2ea] text-[#247844] flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </span>
        </div>

        <div className="px-4 py-3.5 rounded-xl bg-white border border-[#dce4dd] flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-[#5d6a61] block">Total Pengeluaran</span>
            <div className="text-xl font-black text-rose-700 mt-0.5 tabular-nums whitespace-nowrap">{formatRp(summary.total_expense)}</div>
          </div>
          <span className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
            <TrendingDown className="w-4 h-4" />
          </span>
        </div>

        <div className="px-4 py-3.5 rounded-xl bg-white border border-[#dce4dd] flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-[#5d6a61] block">Laba Bersih</span>
            <div className={`text-xl font-black mt-0.5 tabular-nums whitespace-nowrap ${summary.net_profit >= 0 ? 'text-[#142c1f]' : 'text-rose-700'}`}>
              {formatRp(summary.net_profit)}
            </div>
          </div>
          <span className="w-9 h-9 rounded-lg bg-[#f4f7f4] text-[#142c1f] flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4" />
          </span>
        </div>
      </div>

      {/* Supporting Operational Stats & Comparison Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-[#dce4dd] bg-white p-5 space-y-4 shadow-xs">
          <h3 className="text-sm font-bold text-[#18251c]">Informasi Pendukung Operasional</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#f7faf8] border border-[#dce4dd]">
              <span className="text-[#5d6a61] block">Reservasi Jadwal Periode</span>
              <strong className="text-lg text-[#18251c]">{operational.total_reservations ?? 0} Order</strong>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f7faf8] border border-[#dce4dd]">
              <span className="text-[#5d6a61] block">Order Terkonfirmasi</span>
              <strong className="text-lg text-[#247844]">{operational.confirmed_reservations ?? 0} Order</strong>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f7faf8] border border-[#dce4dd]">
              <span className="text-[#5d6a61] block">Total Peserta Jadwal</span>
              <strong className="text-lg text-[#18251c]">{operational.total_participants ?? 0} Org</strong>
            </div>
            <div className="p-3.5 rounded-xl bg-[#f7faf8] border border-[#dce4dd]">
              <span className="text-[#5d6a61] block">Kloter Selesai</span>
              <strong className="text-lg text-[#142c1f]">{operational.completed_groups ?? 0} Kloter</strong>
            </div>
          </div>

          {/* Financial Recapitulation Mini Table */}
          <div className="pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#5d6a61] mb-2">Rekapitulasi Keuangan</h4>
            <div className="rounded-xl border border-[#dce4dd] divide-y divide-[#eef2ee] text-xs">
              <div className="px-3.5 py-2 flex justify-between bg-[#fafcfa]">
                <span className="font-semibold text-[#18251c]">Pemasukan Tiket Terkonfirmasi</span>
                <strong className="text-[#247844] tabular-nums">{formatRp(summary.total_income)}</strong>
              </div>
              {categorySummary.map((cat) => (
                <div key={cat.category_id} className="px-3.5 py-2 flex justify-between">
                  <span className="text-[#5d6a61]">Pengeluaran — {cat.name}</span>
                  <span className="font-semibold text-[#18251c] tabular-nums">{formatRp(cat.total_amount)}</span>
                </div>
              ))}
              <div className="px-3.5 py-2 flex justify-between bg-rose-50/50">
                <span className="font-bold text-rose-800">Total Keseluruhan Pengeluaran</span>
                <strong className="text-rose-700 tabular-nums">{formatRp(summary.total_expense)}</strong>
              </div>
              <div className="px-3.5 py-2.5 flex justify-between bg-[#e5f2ea]">
                <span className="font-extrabold text-[#142c1f]">Laba Bersih Operasional</span>
                <strong className={`font-extrabold tabular-nums ${summary.net_profit >= 0 ? 'text-[#142c1f]' : 'text-rose-700'}`}>
                  {formatRp(summary.net_profit)}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Comparison Chart */}
        <div className="lg:col-span-7 rounded-2xl border border-[#dce4dd] bg-white p-5 flex flex-col justify-between shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[#18251c]">Perbandingan Pemasukan vs Pengeluaran</h3>
              <p className="text-xs text-[#5d6a61]">Tren arus kas operasional pada periode yang dipilih</p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#247844]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#247844]" /> Pemasukan
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Pengeluaran
              </span>
            </div>
          </div>

          {chartSeries.length === 0 ? (
            <div className="py-16 text-center text-xs text-[#5d6a61]">
              <BarChart3 className="w-8 h-8 text-[#a3b5a8] mx-auto mb-2" />
              Belum ada data grafik untuk periode ini.
            </div>
          ) : (
            <div className="h-64 flex items-end gap-2 pt-6 pb-2 overflow-x-auto">
              {chartSeries.map((pt) => {
                const incPct = pt.income > 0 ? Math.max(8, Math.round((pt.income / maxChartVal) * 100)) : 2;
                const expPct = pt.expense > 0 ? Math.max(8, Math.round((pt.expense / maxChartVal) * 100)) : 2;
                return (
                  <div
                    key={pt.key}
                    className="flex-1 min-w-[34px] h-full flex flex-col items-center justify-end gap-1"
                    title={`${pt.key}\nPemasukan: ${formatRp(pt.income)}\nPengeluaran: ${formatRp(pt.expense)}`}
                  >
                    <div className="w-full flex-1 flex items-end justify-center gap-1">
                      <div className="w-2.5 sm:w-3.5 rounded-t bg-[#247844]" style={{ height: `${incPct}%` }} />
                      <div className="w-2.5 sm:w-3.5 rounded-t bg-rose-500" style={{ height: `${expPct}%` }} />
                    </div>
                    <span className="text-[10px] text-[#5d6a61] whitespace-nowrap">{pt.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* I. Rincian Pemasukan */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#dce4dd] bg-[#fcfefc] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#18251c]">I. Rincian Pemasukan (Pembayaran Lunas &amp; Terkonfirmasi)</h3>
            <p className="text-xs text-[#5d6a61]">Hanya menghitung pembayaran yang benar-benar diterima dan telah dikonfirmasi.</p>
          </div>
          <span className="text-xs font-bold text-[#247844]">{incomeRows.length} Transaksi</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#142c1f] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">No</th>
                <th className="py-3 px-4">Tanggal Penerimaan</th>
                <th className="py-3 px-4">Kode Reservasi</th>
                <th className="py-3 px-4">Nama Pemesan</th>
                <th className="py-3 px-4 text-center">Peserta</th>
                <th className="py-3 px-4">Metode Pembayaran</th>
                <th className="py-3 px-4 text-right">Nominal Pemasukan</th>
                <th className="py-3 px-4">Status Pembayaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2ee]">
              {incomeRows.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-[#5d6a61]">
                    Tidak ada pemasukan yang telah dikonfirmasi pada periode ini.
                  </td>
                </tr>
              ) : (
                incomeRows.map((r) => (
                  <tr key={r.id} className="hover:bg-[#fcfefc]">
                    <td className="py-2.5 px-4">{r.no}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">{r.received_date}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#18251c]">{r.reservation_code}</td>
                    <td className="py-2.5 px-4 font-medium text-[#18251c]">{r.customer_name}</td>
                    <td className="py-2.5 px-4 text-center">{r.participant_count} org</td>
                    <td className="py-2.5 px-4">{r.payment_method}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-[#247844] tabular-nums">{formatRp(r.amount)}</td>
                    <td className="py-2.5 px-4">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e5f2ea] px-2 py-0.5 text-[10px] font-bold text-[#1e663a]">
                        <CheckCircle2 className="w-3 h-3" /> {r.payment_status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
              <tr className="bg-[#e5f2ea] font-extrabold text-[#142c1f]">
                <td colSpan="6" className="py-3 px-4 text-right">TOTAL PEMASUKAN</td>
                <td className="py-3 px-4 text-right tabular-nums">{formatRp(summary.total_income)}</td>
                <td className="py-3 px-4"></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* II. Rincian Pengeluaran */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[#dce4dd] bg-[#fcfefc] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#18251c]">II. Rincian Pengeluaran Operasional</h3>
            <p className="text-xs text-[#5d6a61]">Mencakup seluruh kategori pengeluaran aktual yang sudah dibayarkan dalam periode terpilih.</p>
          </div>
          <span className="text-xs font-bold text-rose-700">{expenseRows.length} Transaksi</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#142c1f] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">No</th>
                <th className="py-3 px-4">Tanggal Pengeluaran</th>
                <th className="py-3 px-4">Nomor Transaksi</th>
                <th className="py-3 px-4">Kategori Pengeluaran</th>
                <th className="py-3 px-4">Nama / Keperluan</th>
                <th className="py-3 px-4">Keterangan</th>
                <th className="py-3 px-4 text-right">Nominal Pengeluaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2ee]">
              {expenseRows.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-[#5d6a61]">
                    Tidak ada pengeluaran terealisasi pada periode ini.
                  </td>
                </tr>
              ) : (
                expenseRows.map((e) => (
                  <tr key={e.id} className="hover:bg-[#fcfefc]">
                    <td className="py-2.5 px-4">{e.no}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">{e.expense_date}</td>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#18251c]">{e.transaction_number}</td>
                    <td className="py-2.5 px-4">{e.category_name}</td>
                    <td className="py-2.5 px-4 font-medium text-[#18251c]">{e.title}</td>
                    <td className="py-2.5 px-4 text-[#5d6a61]">{e.description}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-rose-700 tabular-nums">{formatRp(e.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="bg-[#e5f2ea] font-extrabold text-[#142c1f]">
                <td colSpan="6" className="py-3 px-4 text-right">TOTAL PENGELUARAN</td>
                <td className="py-3 px-4 text-right tabular-nums text-rose-700">{formatRp(summary.total_expense)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
