import React, { useState, useEffect } from 'react';
import { AdminService } from '../../services/api';
import { Coins, CheckCircle, Clock, Calendar } from 'lucide-react';

export default function AdminGuideHonorPage() {
  const [honors, setHonors] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadHonors();
  }, []);

  const loadHonors = async () => {
    try {
      setLoading(true);
      const res = await AdminService.getGuideHonors();
      if (res.data?.success) {
        setHonors(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handlePay = async (id) => {
    if (!window.confirm('Tandai honor pemandu ini telah dibayarkan lunas?')) return;
    try {
      await AdminService.updateHonorPayment(id, 'DIBAYAR');
      loadHonors();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memperbarui status honor');
    }
  };

  const totalHonorPending = honors
    .filter(h => h.payment_status === 'BELUM_DIPROSES')
    .reduce((sum, h) => sum + (h.rate || 0), 0);

  const totalHonorPaid = honors
    .filter(h => h.payment_status === 'DIBAYAR')
    .reduce((sum, h) => sum + (h.rate || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-[#18251c]">Rekapitulasi Honor Pemandu</h2>
          <p className="text-xs text-[#5d6a61]">Pencatatan penugasan river guide dan verifikasi pembayaran honorarium</p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
            <span className="text-[#5d6a61] block text-[10px]">Belum Dibayar:</span>
            <span className="font-bold text-amber-800">Rp {totalHonorPending.toLocaleString('id-ID')}</span>
          </div>
          <div className="p-2 rounded-xl bg-[#e5f2ea] border border-[#247844]/20">
            <span className="text-[#5d6a61] block text-[10px]">Telah Dibayar:</span>
            <span className="font-bold text-[#247844]">Rp {totalHonorPaid.toLocaleString('id-ID')}</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#fcfefc] text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3 px-4 font-semibold">Tanggal & Jam</th>
                <th className="py-3 px-4 font-semibold">Nama Pemandu</th>
                <th className="py-3 px-4 font-semibold">Kode Kloter</th>
                <th className="py-3 px-4 font-semibold">Peserta</th>
                <th className="py-3 px-4 font-semibold">Honor (Tarif)</th>
                <th className="py-3 px-4 font-semibold">Status Tugas</th>
                <th className="py-3 px-4 font-semibold">Status Honor</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-xs text-[#5d6a61]">
                    Memuat data honorarium...
                  </td>
                </tr>
              ) : honors.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-8 text-center text-xs text-[#5d6a61]">
                    Belum ada riwayat penugasan pemandu.
                  </td>
                </tr>
              ) : (
                honors.map((h) => (
                  <tr key={h.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#18251c] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#247844]" />
                        {h.assignment_date}
                      </div>
                      <div className="text-[11px] text-[#5d6a61] flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-3 h-3 text-[#5d6a61]" />
                        {h.start_time} WIB
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#18251c]">{h.guide?.name}</div>
                      <div className="text-[10px] text-[#5d6a61]">{h.guide?.phone}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#247844]">
                      {h.group?.group_code || '-'}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#18251c]">
                      {h.participant_count} Peserta
                    </td>
                    <td className="py-3 px-4 font-bold text-[#18251c]">
                      Rp {Number(h.rate).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        h.assignment_status === 'SELESAI'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {h.assignment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        h.payment_status === 'DIBAYAR'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : 'bg-red-100 text-[#e40014]'
                      }`}>
                        {h.payment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {h.payment_status !== 'DIBAYAR' && (
                        <button
                          onClick={() => handlePay(h.id)}
                          className="px-3 py-1 bg-[#247844] text-white rounded-lg text-[11px] font-semibold hover:bg-[#1e663a] transition-all cursor-pointer"
                        >
                          Bayar Honor
                        </button>
                      )}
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
