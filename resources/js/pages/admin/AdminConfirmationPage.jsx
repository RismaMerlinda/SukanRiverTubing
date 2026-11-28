import React, { useState, useEffect } from 'react';
import { AdminService } from '../../services/api';
import { CheckSquare, CheckCircle, XCircle, Clock, AlertCircle } from 'lucide-react';

export default function AdminConfirmationPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadRequests();
  }, []);

  const loadRequests = async () => {
    try {
      setLoading(true);
      const res = await AdminService.getChangeRequests();
      if (res.data?.success) {
        setRequests(res.data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async (id, status) => {
    const note = window.prompt(`Masukkan catatan admin untuk status ${status} (opsional):`, '');
    if (note === null) return;

    try {
      await AdminService.updateChangeRequest(id, status, note);
      loadRequests();
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memproses permohonan');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-[#18251c]">Konfirmasi Permohonan Perubahan</h2>
        <p className="text-xs text-[#5d6a61]">
          Tinjau permintaan perubahan jadwal (reschedule), pengurangan/penambahan peserta, atau pembatalan
        </p>
      </div>

      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#fcfefc] text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3 px-4 font-semibold">Tgl Pengajuan</th>
                <th className="py-3 px-4 font-semibold">Kode Reservasi & Nama</th>
                <th className="py-3 px-4 font-semibold">Jenis Permohonan</th>
                <th className="py-3 px-4 font-semibold">Rincian Perubahan yang Diminta</th>
                <th className="py-3 px-4 font-semibold">Alasan</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-xs text-[#5d6a61]">
                    Memuat permohonan...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-xs text-[#5d6a61]">
                    Belum ada permohonan perubahan dari pengunjung.
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3 px-4 text-[#5d6a61]">
                      {new Date(r.created_at).toLocaleDateString('id-ID')}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#247844]">{r.reservation?.reservation_code}</div>
                      <div className="font-semibold text-[#18251c]">{r.reservation?.name}</div>
                      <div className="text-[10px] text-[#5d6a61]">{r.reservation?.phone}</div>
                    </td>
                    <td className="py-3 px-4 font-bold text-[#18251c]">
                      {r.type === 'RESCHEDULE' ? 'Pindah Jadwal' : r.type === 'CHANGE_PARTICIPANTS' ? 'Ubah Peserta' : 'Pembatalan'}
                    </td>
                    <td className="py-3 px-4 text-[#18251c] font-medium max-w-xs">{r.requested_change}</td>
                    <td className="py-3 px-4 text-[#5d6a61]">{r.reason || '-'}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        r.status === 'APPROVED'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : r.status === 'REJECTED'
                          ? 'bg-red-100 text-[#e40014]'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.status === 'PENDING' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleUpdate(r.id, 'APPROVED')}
                            className="px-2.5 py-1 bg-[#247844] text-white rounded-lg text-[10px] font-semibold hover:bg-[#1e663a]"
                          >
                            Setujui
                          </button>
                          <button
                            onClick={() => handleUpdate(r.id, 'REJECTED')}
                            className="px-2.5 py-1 bg-[#e40014] text-white rounded-lg text-[10px] font-semibold hover:bg-red-700"
                          >
                            Tolak
                          </button>
                        </div>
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
