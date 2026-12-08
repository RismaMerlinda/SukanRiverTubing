import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  CalendarCheck,
  Users,
  Coins,
  AlertCircle,
  Clock,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Banknote,
  MessageSquare,
} from 'lucide-react';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadStats = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await AdminService.getStats();
      if (res.data?.success) {
        setStats(res.data.data);
      } else if (!silent) {
        setErrorMsg('Gagal memuat ringkasan data.');
      }
    } catch {
      if (!silent) setErrorMsg('Terjadi kesalahan saat memuat data statistik.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const { status: realtimeStatus } = useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired', 'schedule.capacity.updated'],
    () => {
      loadStats(true);
    }
  );

  if (loading) {
    return (
      <div className="text-center py-24">
        <div className="inline-block w-8 h-8 border-4 border-[#247844] border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs text-[#5d6a61] mt-3">Memuat ringkasan operasional...</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="p-4 rounded-xl bg-red-50 text-xs text-[#e40014] border border-red-200">
        {errorMsg}
      </div>
    );
  }

  const statCards = [
    {
      title: 'Total Reservasi',
      value: stats?.total_reservations || 0,
      sub: `${stats?.today_reservations || 0} dibuat hari ini`,
      icon: CalendarCheck,
      color: 'text-[#247844]',
      bg: 'bg-[#e5f2ea]',
    },
    {
      title: 'Pendapatan Lunas',
      value: `Rp ${Number(stats?.total_revenue || 0).toLocaleString('id-ID')}`,
      sub: `Bulan ini: Rp ${Number(stats?.this_month_revenue || 0).toLocaleString('id-ID')}`,
      icon: Coins,
      color: 'text-emerald-700',
      bg: 'bg-emerald-50',
    },
    {
      title: 'Pembayaran Online Sukses',
      value: stats?.paid_online_count || 0,
      sub: `${stats?.pending_payments || 0} pending / menunggu`,
      icon: CheckCircle2,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      title: 'Pembayaran Gagal / Expired',
      value: stats?.failed_payments_count || 0,
      sub: `${stats?.late_conflict_count || 0} konflik bayar terlambat`,
      icon: XCircle,
      color: 'text-rose-600',
      bg: 'bg-rose-50',
    },
    {
      title: 'Reservasi COD (Onsite)',
      value: stats?.cod_reservations_count || 0,
      sub: `${stats?.confirmed_reservations || 0} total terkonfirmasi`,
      icon: Banknote,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
    },
    {
      title: 'Notifikasi WhatsApp',
      value: `${(stats?.whatsapp_sent_count || 0) + (stats?.whatsapp_mock_count || 0)} Terkirim`,
      sub: `Mode: ${stats?.whatsapp_mode === 'cloud' ? 'Cloud API Live' : 'Simulasi'} · ${stats?.whatsapp_failed_count || 0} gagal`,
      icon: MessageSquare,
      color: 'text-teal-600',
      bg: 'bg-teal-50',
    },
  ];

  const getWaBadge = (logs) => {
    if (!logs || logs.length === 0) {
      return <span className="px-2 py-0.5 rounded text-[10px] bg-gray-100 text-gray-600">Belum Ada</span>;
    }
    const latest = logs[logs.length - 1];
    if (latest.delivery_status === 'SENT') {
      return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">Terkirim (API)</span>;
    }
    if (latest.delivery_status === 'MOCK_SENT') {
      return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800">Simulasi (Mock)</span>;
    }
    if (latest.delivery_status === 'FAILED') {
      return <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">Gagal</span>;
    }
    return <span className="px-2 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800">{latest.delivery_status}</span>;
  };

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-extrabold text-[#18251c]">Dashboard Ringkasan Operasional</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e5f2ea] px-2.5 py-0.5 text-[10px] font-bold text-[#247844]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#247844] animate-pulse" />
              {realtimeStatus === 'connected' ? 'Realtime' : 'Auto-Sync'}
            </span>
          </div>
          <p className="text-sm text-[#5d6a61] mt-0.5">
            Statistik pembayaran Midtrans, COD, kapasitas sesi, dan notifikasi WhatsApp Sukan River Tubing
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/pembayaran"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#247844] bg-white px-3.5 py-2 text-xs font-semibold text-[#247844] hover:bg-[#e5f2ea] transition-all"
          >
            <span>Kelola Pembayaran &amp; COD</span>
          </Link>
          <Link
            to="/admin/reservasi"
            className="inline-flex items-center gap-2 rounded-xl bg-[#247844] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#1e663a] transition-all"
          >
            <span>Kelola Reservasi</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div key={idx} className="rounded-2xl border border-[#dce4dd] bg-white p-5 shadow-xs flex items-start gap-4">
              <div className={`p-3 rounded-xl ${card.bg} ${card.color} shrink-0`}>
                <Icon className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-sm font-medium text-[#5d6a61] block">{card.title}</span>
                <div className="text-2xl font-extrabold text-[#18251c] mt-0.5 truncate">{card.value}</div>
                <span className="text-xs text-[#5d6a61] mt-1 block truncate">{card.sub}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Late Payment Conflict Alert */}
      {(stats?.late_conflict_count || 0) > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <div className="text-xs text-rose-900">
              <strong>{stats.late_conflict_count} Pembayaran Terlambat (Setelah Hold Kedaluwarsa)</strong> memerlukan penyesuaian jadwal atau refund oleh admin.
            </div>
          </div>
          <Link
            to="/admin/reservasi"
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 shrink-0"
          >
            Tangani Konflik
          </Link>
        </div>
      )}

      {/* Pending Change Requests Alert Banner */}
      {(stats?.pending_change_requests || 0) > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="text-xs text-amber-900">
              <strong>{stats.pending_change_requests} Permohonan Perubahan</strong> jadwal/peserta dari pengunjung menunggu konfirmasi Anda.
            </div>
          </div>
          <Link
            to="/admin/konfirmasi"
            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors shrink-0"
          >
            Tinjau Sekarang
          </Link>
        </div>
      )}

      {/* Today's Schedule Sessions (Kapasitas 7 Orang) */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#18251c]">Sesi Keberangkatan Hari Ini (Realtime)</h3>
            <p className="text-xs text-[#5d6a61]">Kapasitas maksimal 7 orang per sesi (termasuk slot yang sedang ditahan pembayaran)</p>
          </div>
          <Link
            to="/admin/jadwal"
            className="text-xs font-semibold text-[#247844] hover:underline"
          >
            Kelola Jadwal →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {(stats?.today_schedules || []).length === 0 ? (
            <p className="text-xs text-[#5d6a61] py-4 col-span-3 text-center">Belum ada sesi dijadwalkan untuk hari ini.</p>
          ) : (
            stats.today_schedules.map((sess) => {
              const badgeStyle =
                sess.status === 'PENUH' || sess.availability === 'PENUH'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : sess.availability === 'HAMPIR_PENUH'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';
              const badgeLabel =
                sess.availability === 'PENUH' ? 'Penuh' : sess.availability === 'HAMPIR_PENUH' ? 'Hampir Penuh' : 'Tersedia';

              const percent = Math.min(100, Math.round((sess.booked / 7) * 100));

              return (
                <div key={sess.id} className="rounded-xl border border-[#dce4dd] p-4 bg-[#fcfefc] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#18251c] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#247844]" />
                      {sess.time} WIB
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badgeStyle}`}>
                      {badgeLabel}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-[#5d6a61]">
                      <span>Terdaftar: <strong>{sess.booked}</strong> / 7 orang</span>
                      <span>{percent}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          percent >= 100 ? 'bg-rose-500' : percent >= 70 ? 'bg-amber-400' : 'bg-[#247844]'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>

                  <div className="pt-1 flex justify-between text-[11px] text-[#5d6a61]">
                    <span>Ditahan sementara: {sess.held || 0} org</span>
                    <span className="font-semibold text-[#247844]">
                      {sess.remaining === 0 ? (
                        <span className="text-rose-600">Slot Habis</span>
                      ) : (
                        <span>Sisa {sess.remaining} Slot</span>
                      )}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Recent Payment Transactions Table */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#18251c]">Riwayat Transaksi &amp; Notifikasi WhatsApp</h3>
            <p className="text-sm text-[#5d6a61]">Data sinkronisasi Midtrans Order ID, COD, dan status pengiriman WhatsApp</p>
          </div>
          <Link
            to="/admin/pembayaran"
            className="text-sm font-semibold text-[#247844] hover:underline"
          >
            Semua Transaksi →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Kode / Order ID</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Pemesan &amp; WA</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Peserta</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Metode</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Total</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Pembayaran</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Status WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {(stats?.recent_transactions || []).length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-sm text-[#5d6a61]">
                    Belum ada transaksi tercatat.
                  </td>
                </tr>
              ) : (
                stats.recent_transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3 px-3">
                      <div className="font-mono font-bold text-[#247844]">{tx.reservation?.reservation_code || '-'}</div>
                      <div className="font-mono text-[10px] text-[#5d6a61]">{tx.order_id}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#18251c]">{tx.reservation?.name || '-'}</div>
                      <div className="text-[11px] text-[#5d6a61]">{tx.reservation?.phone || '-'}</div>
                    </td>
                    <td className="py-3 px-3 font-medium text-[#18251c]">
                      {tx.reservation?.participant_count || 0} org
                    </td>
                    <td className="py-3 px-3 text-[#5d6a61]">
                      {tx.payment_type ? `${tx.payment_type.toUpperCase()} (${tx.payment_method})` : tx.payment_method}
                    </td>
                    <td className="py-3 px-3 font-semibold text-[#18251c]">
                      Rp {Number(tx.gross_amount).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        tx.payment_status === 'PAID'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : ['PENDING', 'UNPAID'].includes(tx.payment_status)
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {tx.payment_status}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      {getWaBadge(tx.reservation?.notification_logs)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
