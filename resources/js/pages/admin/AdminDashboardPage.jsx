import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  CalendarCheck,
  Coins,
  Clock,
  Users,
  RefreshCw,
  AlertCircle,
  Calendar,
  BarChart3,
  ArrowRight,
} from 'lucide-react';

const PAYMENT_STATUS_STYLES = {
  PAID: 'bg-[#e5f2ea] text-[#1e663a]',
  WAITING_VERIFICATION: 'bg-sky-50 text-sky-800',
  PENDING: 'bg-amber-50 text-amber-800',
  UNPAID: 'bg-amber-50 text-amber-800',
  PARTIAL: 'bg-sky-50 text-sky-800',
  REJECTED: 'bg-rose-50 text-rose-700',
  EXPIRED: 'bg-rose-50 text-rose-700',
  CANCELLED: 'bg-slate-100 text-slate-600',
  FAILED: 'bg-rose-50 text-rose-700',
};

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}

function formatShortDate(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const monthIdx = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  return `${parseInt(parts[2], 10)} ${months[monthIdx]}`;
}

function OperationalTrendChart({ reservations, transactions }) {
  const [metric, setMetric] = useState('revenue');
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const series = useMemo(() => {
    const byDate = new Map();

    (reservations || []).forEach((r) => {
      const dateKey = r.schedule?.date || (r.created_at ? String(r.created_at).slice(0, 10) : null);
      if (!dateKey) return;
      if (!byDate.has(dateKey)) {
        byDate.set(dateKey, { date: dateKey, reservations: 0, revenue: 0 });
      }
      byDate.get(dateKey).reservations += 1;
    });

    (transactions || []).forEach((tx) => {
      const dateKey = tx.reservation?.schedule?.date || (tx.created_at ? String(tx.created_at).slice(0, 10) : null);
      if (!dateKey) return;
      if (!byDate.has(dateKey)) {
        byDate.set(dateKey, { date: dateKey, reservations: 0, revenue: 0 });
      }
      if (tx.payment_status === 'PAID') {
        byDate.get(dateKey).revenue += Number(tx.gross_amount || 0);
      }
    });

    return Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-8);
  }, [reservations, transactions]);

  const maxValue = useMemo(() => {
    if (series.length === 0) return 1;
    return Math.max(...series.map((d) => (metric === 'revenue' ? d.revenue : d.reservations)), 1);
  }, [series, metric]);

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : series[series.length - 1] || null;

  return (
    <div className="rounded-2xl border border-[#dce4dd] bg-white p-5 shadow-xs flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#18251c]">Tren Operasional</h3>
          <p className="text-xs text-[#5d6a61] mt-0.5">
            {activePoint
              ? `${activePoint.date}: ${formatRupiah(activePoint.revenue)} · ${activePoint.reservations} reservasi`
              : 'Pendapatan dan reservasi berdasarkan tanggal jadwal'}
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-[#f4f7f4] p-0.5 border border-[#dce4dd]">
          <button
            type="button"
            onClick={() => setMetric('revenue')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              metric === 'revenue' ? 'bg-[#247844] text-white' : 'text-[#5d6a61] hover:text-[#18251c]'
            }`}
          >
            Pendapatan
          </button>
          <button
            type="button"
            onClick={() => setMetric('reservations')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              metric === 'reservations' ? 'bg-[#247844] text-white' : 'text-[#5d6a61] hover:text-[#18251c]'
            }`}
          >
            Reservasi
          </button>
        </div>
      </div>

      {series.length === 0 ? (
        <div className="py-12 text-center space-y-1.5">
          <BarChart3 className="w-7 h-7 text-[#a3b5a8] mx-auto" />
          <p className="text-xs font-semibold text-[#18251c]">Belum ada data historis yang cukup</p>
          <p className="text-xs text-[#5d6a61]">Grafik akan tampil otomatis setelah ada reservasi masuk.</p>
        </div>
      ) : (
        <div className="relative h-48 flex items-end gap-2 sm:gap-3 pt-6 pb-1">
          <div className="pointer-events-none absolute inset-x-0 top-6 bottom-6 flex flex-col justify-between">
            <div className="border-t border-dashed border-[#ecf1ed]" />
            <div className="border-t border-dashed border-[#ecf1ed]" />
            <div className="border-t border-[#e2e9e3]" />
          </div>

          {series.map((item, idx) => {
            const val = metric === 'revenue' ? item.revenue : item.reservations;
            const heightPct = val > 0 ? Math.max(10, Math.round((val / maxValue) * 100)) : 4;
            const active = hoveredIdx === idx || (hoveredIdx === null && idx === series.length - 1);

            return (
              <button
                key={item.date}
                type="button"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                className="relative z-10 flex-1 h-full flex flex-col justify-end items-center cursor-pointer focus:outline-none"
                title={`${item.date}: ${formatRupiah(item.revenue)} (${item.reservations} reservasi)`}
              >
                <span className="text-[10px] font-semibold text-[#5d6a61] mb-1">
                  {metric === 'revenue' ? (val >= 1000 ? `${Math.round(val / 1000)}k` : val) : val}
                </span>
                <div className="w-full flex-1 flex items-end justify-center max-w-[36px]">
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      val === 0 ? 'bg-[#e8eee9]' : active ? 'bg-[#1e663a]' : 'bg-[#247844]/80 hover:bg-[#1e663a]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="mt-1.5 text-[10px] font-medium text-[#5d6a61] whitespace-nowrap">
                  {formatShortDate(item.date)}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [reservations, setReservations] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadDashboard = useCallback(async ({ silent = false, manual = false } = {}) => {
    try {
      if (!silent && !manual) setLoading(true);
      if (manual) setRefreshing(true);

      const [statsRes, txRes, resRes] = await Promise.all([
        AdminService.getStats(),
        AdminService.getTransactions({ per_page: 100 }),
        AdminService.getReservations({ per_page: 100 }),
      ]);

      if (statsRes.data?.success) {
        setStats(statsRes.data.data);
        setErrorMsg('');
      } else if (!silent) {
        setErrorMsg('Gagal memuat data dashboard.');
      }

      if (txRes.data?.success) setTransactions(txRes.data.data || []);
      if (resRes.data?.success) setReservations(resRes.data.data || []);
    } catch {
      if (!silent) setErrorMsg('Terjadi kesalahan saat mengambil data dari server.');
    } finally {
      if (!silent) setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const { status: realtimeStatus } = useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired', 'reservation.cancelled', 'schedule.capacity.updated'],
    () => {
      loadDashboard({ silent: true });
    }
  );

  const formattedToday = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-16 rounded-2xl bg-white border border-[#dce4dd] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#dce4dd] animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-white border border-[#dce4dd] animate-pulse" />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-rose-900">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span className="text-sm font-medium">{errorMsg}</span>
        </div>
        <button
          type="button"
          onClick={() => loadDashboard()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Coba Lagi</span>
        </button>
      </div>
    );
  }

  const todaySchedules = stats?.today_schedules || [];
  const todayCapacityTotal = todaySchedules.reduce((sum, s) => sum + Number(s.capacity || 7), 0);
  const todayBookedTotal = todaySchedules.reduce((sum, s) => sum + Number(s.booked || 0), 0);
  const todayRemainingTotal = Math.max(0, todayCapacityTotal - todayBookedTotal);

  const statCards = [
    {
      title: 'Total Reservasi',
      value: stats?.total_reservations ?? 0,
      sub: `${stats?.confirmed_reservations ?? 0} terkonfirmasi · ${stats?.today_reservations ?? 0} hari ini`,
      icon: CalendarCheck,
      iconStyle: 'bg-[#e5f2ea] text-[#247844]',
    },
    {
      title: 'Pendapatan Lunas',
      value: formatRupiah(stats?.total_revenue ?? 0),
      sub: `Bulan ini: ${formatRupiah(stats?.this_month_revenue ?? 0)}`,
      icon: Coins,
      iconStyle: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: 'Menunggu Pembayaran',
      value: stats?.pending_payments ?? 0,
      sub: `${stats?.pending_online_count ?? 0} online · ${stats?.pending_cod_count ?? 0} COD`,
      icon: Clock,
      iconStyle: 'bg-amber-50 text-amber-700',
    },
    {
      title: 'Peserta Hari Ini',
      value: todaySchedules.length > 0 ? `${todayBookedTotal} / ${todayCapacityTotal}` : `${stats?.today_participants ?? 0} Org`,
      sub:
        todaySchedules.length > 0
          ? `${todayRemainingTotal} slot tersisa dari ${todaySchedules.length} sesi`
          : 'Belum ada sesi hari ini',
      icon: Users,
      iconStyle: 'bg-sky-50 text-sky-700',
    },
  ];

  const latestTransactions = (stats?.recent_transactions || []).slice(0, 5);

  return (
    <div className="space-y-5">
      {/* A. Header Dashboard (Compact) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white rounded-2xl border border-[#dce4dd] px-5 py-4 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-[#132a1c]">Dashboard Operasional</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e5f2ea] px-2.5 py-0.5 text-[11px] font-semibold text-[#1e663a]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#247844] animate-pulse" />
              {realtimeStatus === 'connected' ? 'Realtime' : 'Auto-Sync'}
            </span>
          </div>
          <p className="text-xs text-[#5d6a61] mt-0.5">
            Ringkasan cepat reservasi, pendapatan, kapasitas sesi, dan transaksi terbaru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#f4f7f4] px-3 py-2 text-xs font-medium text-[#18251c]">
            <Calendar className="w-3.5 h-3.5 text-[#247844]" />
            <span>{formattedToday}</span>
          </span>

          <button
            type="button"
            onClick={() => loadDashboard({ manual: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#247844] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e663a] transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Memuat...' : 'Refresh Data'}</span>
          </button>
        </div>
      </div>

      {/* Peringatan Penting (Hanya tampil jika ada item butuh tindakan) */}
      {((stats?.late_conflict_count || 0) > 0 || (stats?.pending_change_requests || 0) > 0) && (
        <div className="flex flex-wrap gap-3">
          {(stats?.late_conflict_count || 0) > 0 && (
            <Link
              to="/admin/reservasi"
              className="flex-1 min-w-[260px] rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-900 flex items-center justify-between gap-2 hover:bg-rose-100/70"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <strong>{stats.late_conflict_count} konflik pembayaran terlambat</strong> perlu dicek
              </span>
              <span className="font-semibold text-rose-700 shrink-0">Buka →</span>
            </Link>
          )}
          {(stats?.pending_change_requests || 0) > 0 && (
            <Link
              to="/admin/konfirmasi"
              className="flex-1 min-w-[260px] rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2 hover:bg-amber-100/70"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <strong>{stats.pending_change_requests} permohonan perubahan</strong> menunggu konfirmasi
              </span>
              <span className="font-semibold text-amber-700 shrink-0">Tinjau →</span>
            </Link>
          )}
        </div>
      )}

      {/* B. Statistik Utama (4 KPI Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-[#dce4dd] bg-white p-5 shadow-xs flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-[#5d6a61] block">{card.title}</span>
                  <div className="text-xl xl:text-[22px] font-extrabold text-[#132a1c] mt-1 tabular-nums whitespace-nowrap">
                    {card.value}
                  </div>
                </div>
                <div className={`p-2 rounded-xl shrink-0 ${card.iconStyle}`}>
                  <Icon className="w-4.5 h-4.5" />
                </div>
              </div>
              <p className="text-xs text-[#5d6a61] leading-relaxed">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* C & D. Grafik Operasional + Jadwal Keberangkatan Hari Ini */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <OperationalTrendChart reservations={reservations} transactions={transactions} />
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#dce4dd] bg-white p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#18251c]">Jadwal Hari Ini</h3>
              <p className="text-xs text-[#5d6a61] mt-0.5">Kapasitas aktual sesi keberangkatan</p>
            </div>
            <Link to="/admin/jadwal" className="text-xs font-semibold text-[#247844] hover:underline shrink-0">
              Kelola Jadwal
            </Link>
          </div>

          {todaySchedules.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-xs font-medium text-[#5d6a61]">Belum ada sesi dijadwalkan untuk hari ini.</p>
              <Link
                to="/admin/jadwal"
                className="inline-block text-xs font-semibold text-[#247844] hover:underline"
              >
                + Tambah Slot Hari Ini
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#eff3ef] my-auto">
              {todaySchedules.map((sess) => {
                const capacity = sess.capacity || 7;
                const booked = Number(sess.booked || 0);
                const remaining = Number(sess.remaining ?? Math.max(0, capacity - booked));
                const percent = Math.min(100, Math.round((booked / capacity) * 100));
                const isInactive = sess.schedule_status === 'TIDAK_AKTIF';
                const isFull = !isInactive && (sess.status === 'PENUH' || sess.availability === 'PENUH' || remaining === 0);

                const statusText = isInactive ? 'Nonaktif' : isFull ? 'Penuh' : 'Tersedia';
                const statusColor = isInactive
                  ? 'text-slate-500'
                  : isFull
                  ? 'text-rose-600'
                  : 'text-[#247844]';
                const barColor = isFull ? 'bg-rose-500' : percent >= 70 ? 'bg-amber-500' : 'bg-[#247844]';

                return (
                  <div key={sess.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-bold text-[#18251c]">{sess.time} WIB</span>
                      <div className="flex items-center gap-3">
                        <span className="text-[#5d6a61]">
                          <strong className="text-[#18251c]">{booked}</strong> / {capacity} peserta · Sisa {remaining}
                        </span>
                        <span className={`font-bold ${statusColor}`}>{statusText}</span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#ecf1ed] overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* E. Reservasi Terbaru (5 Transaksi Terbaru) */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#eff3ef]">
          <div>
            <h3 className="text-sm font-bold text-[#18251c]">Reservasi Terbaru</h3>
            <p className="text-xs text-[#5d6a61] mt-0.5">5 transaksi terbaru dari sistem reservasi</p>
          </div>

          <Link
            to="/admin/reservasi"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#247844] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e663a] transition-colors"
          >
            <span>Lihat Semua Reservasi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#f8faf8] text-[11px] uppercase tracking-wider text-[#5d6a61]">
              <tr>
                <th className="py-3 px-5 font-semibold whitespace-nowrap">Order ID</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Nama Pemesan</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Jumlah Peserta</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Jadwal</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Metode Pembayaran</th>
                <th className="py-3 px-5 font-semibold whitespace-nowrap">Status Pembayaran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eff3ef]">
              {latestTransactions.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-10 px-5 text-center text-xs text-[#5d6a61]">
                    Belum ada transaksi reservasi yang tercatat.
                  </td>
                </tr>
              ) : (
                latestTransactions.map((tx) => {
                  const res = tx.reservation;
                  const payBadge = PAYMENT_STATUS_STYLES[tx.payment_status] || 'bg-slate-100 text-slate-700';

                  return (
                    <tr key={tx.id} className="hover:bg-[#fafcfa]">
                      <td className="py-3.5 px-5 font-mono text-xs font-bold text-[#18251c] whitespace-nowrap">
                        {tx.order_id}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                        {res?.name || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-[#18251c] whitespace-nowrap">
                        {res?.participant_count ?? 0} Orang
                      </td>
                      <td className="py-3.5 px-4 text-[#5d6a61] whitespace-nowrap">
                        {res?.schedule?.date ? `${res.schedule.date} · ${res.schedule.time} WIB` : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-[#18251c] whitespace-nowrap">
                        {tx.payment_method}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${payBadge}`}>
                          {tx.payment_status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
