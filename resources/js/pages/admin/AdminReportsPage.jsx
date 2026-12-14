import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import { BarChart3, Printer, Download, TrendingUp, Users, DollarSign } from 'lucide-react';

export default function AdminReportsPage() {
  const [stats, setStats] = useState(null);
  const [honors, setHonors] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [statsRes, honorsRes] = await Promise.all([
        AdminService.getStats(),
        AdminService.getGuideHonors(),
      ]);
      if (statsRes.data?.success) setStats(statsRes.data.data);
      if (honorsRes.data?.success) setHonors(honorsRes.data.data);
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.cancelled', 'reservation.expired'],
    () => {
      loadData(true);
    }
  );

  const activeHonors = honors.filter(
    (h) => h.payment_status !== 'DIBATALKAN' && h.assignment_status !== 'DIBATALKAN'
  );
  const completedHonors = activeHonors.filter((h) => h.assignment_status === 'SELESAI');
  const totalHonorExpense = activeHonors.reduce((sum, h) => sum + (h.rate || 0), 0);
  const grossIncome = stats?.total_revenue || 0;
  const netIncome = Math.max(0, grossIncome - totalHonorExpense);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Laporan Rekapitulasi Operasional</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">Laporan performa kunjungan wisatawan, rekap omzet, dan pengeluaran honor guide</p>
        </div>
        <button
          onClick={handlePrint}
          className="inline-flex items-center gap-2 rounded-xl border border-[#dce4dd] bg-white px-4 py-2.5 text-sm font-semibold text-[#18251c] hover:bg-[#ecf2ed] shadow-xs cursor-pointer"
        >
          <Printer className="w-4 h-4 text-[#247844]" />
          <span>Cetak / Cetak PDF Laporan</span>
        </button>
      </div>

      {/* Financial Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-[#dce4dd] shadow-xs">
          <span className="text-sm font-medium text-[#5d6a61] block">Total Pendapatan Tiket (Gross)</span>
          <div className="text-2xl font-black text-[#247844] mt-1">
            Rp {Number(grossIncome).toLocaleString('id-ID')}
          </div>
          <span className="text-xs text-[#5d6a61] mt-1 block">Dari {stats?.total_participants || 0} peserta</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#dce4dd] shadow-xs">
          <span className="text-sm font-medium text-[#5d6a61] block">Total Beban Honor Pemandu</span>
          <div className="text-2xl font-black text-[#e40014] mt-1">
            Rp {Number(totalHonorExpense).toLocaleString('id-ID')}
          </div>
          <span className="text-xs text-[#5d6a61] mt-1 block">Dari {activeHonors.length} sesi penugasan</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-[#dce4dd] shadow-xs">
          <span className="text-sm font-medium text-[#5d6a61] block">Estimasi Saldo Bersih Operasional</span>
          <div className="text-2xl font-black text-[#18251c] mt-1">
            Rp {Number(netIncome).toLocaleString('id-ID')}
          </div>
          <span className="text-xs text-teal-600 mt-1 block font-semibold">Surplus Desa & Pemeliharaan</span>
        </div>
      </div>

      {/* Detail Breakdown */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-xs space-y-4">
        <h3 className="text-base font-bold text-[#18251c]">Ringkasan Metrik Pengunjung</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div className="p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
            <span className="text-xs text-[#5d6a61]">Total Reservasi Masuk</span>
            <p className="text-xl font-bold text-[#18251c] mt-1">{stats?.total_reservations || 0} Order</p>
          </div>
          <div className="p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
            <span className="text-xs text-[#5d6a61]">Wisatawan Terkonfirmasi</span>
            <p className="text-xl font-bold text-[#247844] mt-1">{stats?.confirmed_reservations || 0} Order</p>
          </div>
          <div className="p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
            <span className="text-xs text-[#5d6a61]">Total Peserta Terdaftar</span>
            <p className="text-xl font-bold text-[#18251c] mt-1">{stats?.total_participants || 0} Orang</p>
          </div>
          <div className="p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
            <span className="text-xs text-[#5d6a61]">Kloter Pengarungan Selesai</span>
            <p className="text-xl font-bold text-blue-600 mt-1">{completedHonors.length} Kloter</p>
          </div>
        </div>
      </div>
    </div>
  );
}
