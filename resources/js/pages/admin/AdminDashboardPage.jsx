import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AdminService } from '../../services/api';
import {
  CalendarCheck,
  Users,
  CreditCard,
  Coins,
  Compass,
  AlertCircle,
  Clock,
  ArrowRight,
  CheckCircle2,
  Users2
} from 'lucide-react';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      setLoading(true);
      const res = await AdminService.getStats();
      if (res.data?.success) {
        setStats(res.data.data);
      } else {
        setErrorMsg('Gagal memuat ringkasan data.');
      }
    } catch {
      setErrorMsg('Terjadi kesalahan saat memuat data statistik.');
    } finally {
      setLoading(false);
    }
  };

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
      title: 'Total Peserta',
      value: `${stats?.total_participants || 0} org`,
      sub: `${stats?.today_participants || 0} peserta hari ini`,
      icon: Users,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      title: 'Terkonfirmasi',
      value: stats?.confirmed_reservations || 0,
      sub: `${stats?.pending_payments || 0} menunggu bayar`,
      icon: CheckCircle2,
      color: 'text-emerald-600',
      bg: 'bg-emerald-50',
    },
    {
      title: 'Pendapatan Diterima',
      value: `Rp ${Number(stats?.total_revenue || 0).toLocaleString('id-ID')}`,
      sub: `Bulan ini: Rp ${Number(stats?.this_month_revenue || 0).toLocaleString('id-ID')}`,
      icon: Coins,
      color: 'text-amber-600',
      bg: 'bg-amber-50',
    },
    {
      title: 'Kloter / Grup Aktif',
      value: stats?.active_groups || 0,
      sub: 'Sedang berjalan di sungai',
      icon: Users2,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50',
    },
    {
      title: 'Pemandu Tersedia',
      value: `${stats?.available_guides || 0} / ${stats?.total_guides || 0}`,
      sub: 'Siap mendampingi kloter',
      icon: Compass,
      color: 'text-teal-600',
      bg: 'bg-teal-50',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Dashboard Ringkasan Operasional</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">
            Statistik terkini reservasi, peserta, grup, dan pemandu Sukan River Tubing
          </p>
        </div>
        <div className="flex items-center gap-2">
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
            <h3 className="text-sm font-bold text-[#18251c]">Sesi Keberangkatan Hari Ini</h3>
            <p className="text-xs text-[#5d6a61]">Kapasitas tetap 7 orang per sesi sesuai standar river tubing</p>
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
                sess.status === 'PENUH'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : sess.status === 'HAMPIR_PENUH'
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';
              const badgeLabel =
                sess.status === 'PENUH' ? 'Penuh' : sess.status === 'HAMPIR_PENUH' ? 'Hampir Penuh' : 'Tersedia';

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

                  <div className="pt-1 text-right text-[11px] font-medium text-[#247844]">
                    {sess.remaining === 0 ? (
                      <span className="text-rose-600 font-semibold">Slot Habis</span>
                    ) : (
                      <span>Sisa {sess.remaining} Slot Tersedia</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Recent Reservations Table */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-[#18251c]">5 Reservasi Terbaru</h3>
            <p className="text-sm text-[#5d6a61]">Daftar pemesanan tiket yang baru masuk</p>
          </div>
          <Link
            to="/admin/reservasi"
            className="text-sm font-semibold text-[#247844] hover:underline"
          >
            Lihat Semua Reservasi →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Kode</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Pemesan</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Peserta</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Jadwal</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Total Biaya</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {stats?.recent_reservations?.map((res) => (
                <tr key={res.id} className="hover:bg-[#fcfefc]">
                  <td className="py-3.5 px-4 font-mono font-bold text-[#247844] whitespace-nowrap">{res.reservation_code}</td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="font-semibold text-[#18251c]">{res.name}</div>
                    <div className="text-xs text-[#5d6a61]">{res.phone}</div>
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#18251c] whitespace-nowrap">{res.participant_count} Orang</td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div>{res.schedule?.date || '-'}</div>
                    <div className="text-xs text-[#5d6a61]">{res.schedule?.time} WIB</div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                    Rp {Number(res.total_price).toLocaleString('id-ID')}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                      res.reservation_status === 'TERKONFIRMASI'
                        ? 'bg-[#e5f2ea] text-[#247844]'
                        : res.reservation_status === 'MENUNGGU_PEMBAYARAN'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-gray-100 text-gray-800'
                    }`}>
                      {res.reservation_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
