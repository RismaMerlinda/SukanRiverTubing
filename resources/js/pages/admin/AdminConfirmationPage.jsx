import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import { X } from 'lucide-react';

export default function AdminConfirmationPage() {
  const [requests, setRequests] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);

  const [reviewModal, setReviewModal] = useState(null); // { item, status }
  const [adminNote, setAdminNote] = useState('');
  const [newScheduleId, setNewScheduleId] = useState('');
  const [newParticipantCount, setNewParticipantCount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const loadRequests = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [reqRes, schRes] = await Promise.all([
        AdminService.getChangeRequests(),
        AdminService.getSchedules(),
      ]);
      if (reqRes.data?.success) {
        setRequests(reqRes.data.data);
      }
      if (schRes.data?.success) {
        setSchedules(schRes.data.data);
      }
    } catch {
      // ignore
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired', 'schedule.capacity.updated'],
    () => loadRequests(true)
  );

  const openReviewModal = (item, status) => {
    setModalError('');
    setAdminNote('');
    setNewScheduleId(item.reservation?.schedule_id || '');
    setNewParticipantCount(String(item.reservation?.participant_count || ''));
    setReviewModal({ item, status });
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewModal) return;

    const { item, status } = reviewModal;
    const extra = {};

    if (status === 'APPROVED') {
      if (item.type === 'RESCHEDULE' && newScheduleId) {
        extra.new_schedule_id = newScheduleId;
      }
      if (item.type === 'CHANGE_PARTICIPANTS' && newParticipantCount) {
        extra.new_participant_count = parseInt(newParticipantCount, 10);
      }
    }

    try {
      setSubmitting(true);
      setModalError('');
      await AdminService.updateChangeRequest(item.id, status, adminNote, extra);
      setReviewModal(null);
      loadRequests();
    } catch (err) {
      setModalError(err.response?.data?.message || 'Gagal memproses permohonan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-[#18251c]">Konfirmasi Permohonan Perubahan</h2>
        <p className="text-sm text-[#5d6a61] mt-0.5">
          Tinjau permintaan perubahan jadwal (reschedule), pengurangan/penambahan peserta, atau pembatalan
        </p>
      </div>

      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Tgl Pengajuan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode Reservasi & Nama</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jenis Permohonan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Rincian Perubahan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Alasan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat permohonan...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-sm text-[#5d6a61]">
                    Belum ada permohonan perubahan dari pengunjung.
                  </td>
                </tr>
              ) : (
                requests.map((r) => (
                  <tr key={r.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3.5 px-4 text-[#5d6a61] whitespace-nowrap">
                      {new Date(r.created_at).toLocaleDateString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-bold text-[#247844]">{r.reservation?.reservation_code}</div>
                      <div className="font-semibold text-[#18251c]">{r.reservation?.name}</div>
                      <div className="text-xs text-[#5d6a61]">{r.reservation?.phone}</div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">
                      {r.type === 'RESCHEDULE' ? 'Pindah Jadwal' : r.type === 'CHANGE_PARTICIPANTS' ? 'Ubah Peserta' : 'Pembatalan'}
                    </td>
                    <td className="py-3.5 px-4 text-[#18251c] font-medium max-w-xs">
                      <div>{r.requested_change}</div>
                      {r.admin_note && (
                        <div className="text-xs text-[#5d6a61] mt-1">Catatan: {r.admin_note}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-[#5d6a61]">{r.reason || '-'}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        r.status === 'APPROVED'
                          ? 'bg-[#e5f2ea] text-[#247844]'
                          : r.status === 'REJECTED'
                          ? 'bg-red-100 text-[#e40014]'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {r.status === 'PENDING' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openReviewModal(r, 'APPROVED')}
                            className="px-3 py-1.5 bg-[#247844] text-white rounded-lg text-xs font-semibold hover:bg-[#1e663a] cursor-pointer"
                          >
                            Setujui
                          </button>
                          <button
                            onClick={() => openReviewModal(r, 'REJECTED')}
                            className="px-3 py-1.5 bg-[#e40014] text-white rounded-lg text-xs font-semibold hover:bg-red-700 cursor-pointer"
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

      {/* Review Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden text-sm">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-base font-bold text-[#18251c]">
                {reviewModal.status === 'APPROVED' ? 'Setujui Permohonan Perubahan' : 'Tolak Permohonan Perubahan'}
              </h3>
              <button type="button" onClick={() => setReviewModal(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 text-xs text-[#e40014] bg-red-50 border border-red-200 rounded-xl">
                  {modalError}
                </div>
              )}

              <div className="p-3 bg-[#fcfefc] rounded-xl border border-[#dce4dd] text-xs space-y-1">
                <div className="font-mono font-bold text-[#247844]">{reviewModal.item.reservation?.reservation_code}</div>
                <div className="font-semibold text-[#18251c]">{reviewModal.item.reservation?.name}</div>
                <div className="text-[#5d6a61]">{reviewModal.item.requested_change}</div>
              </div>

              {reviewModal.status === 'APPROVED' && reviewModal.item.type === 'RESCHEDULE' && (
                <div>
                  <label className="block text-xs font-semibold text-[#18251c] mb-1">Pilih Jadwal Baru</label>
                  <select
                    value={newScheduleId}
                    onChange={(e) => setNewScheduleId(e.target.value)}
                    className="w-full text-sm rounded-xl border border-[#dce4dd] px-3 py-2 bg-white text-[#18251c]"
                  >
                    {schedules
                      .filter((s) => s.status !== 'TIDAK_AKTIF')
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.date} · {s.time} WIB (Sisa {s.available} slot)
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {reviewModal.status === 'APPROVED' && reviewModal.item.type === 'CHANGE_PARTICIPANTS' && (
                <div>
                  <label className="block text-xs font-semibold text-[#18251c] mb-1">Jumlah Peserta Baru (1–7 Orang)</label>
                  <input
                    type="number"
                    min="1"
                    max="7"
                    value={newParticipantCount}
                    onChange={(e) => setNewParticipantCount(e.target.value)}
                    required
                    className="w-full text-sm rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                  />
                </div>
              )}

              {reviewModal.status === 'APPROVED' && reviewModal.item.type === 'CANCEL' && (
                <div className="p-3 text-xs bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                  Menyetujui pembatalan akan mengubah status reservasi menjadi <strong>BATAL</strong> dan melepaskan slot ke jadwal.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1">Catatan Admin (Opsional)</label>
                <textarea
                  rows="2"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="Tuliskan catatan untuk pengunjung..."
                  className="w-full text-sm rounded-xl border border-[#dce4dd] p-2.5 text-[#18251c]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  className="px-4 py-2 text-xs font-semibold border border-[#dce4dd] rounded-xl text-[#5d6a61] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-xl cursor-pointer disabled:opacity-50 ${
                    reviewModal.status === 'APPROVED' ? 'bg-[#247844] hover:bg-[#1e663a]' : 'bg-[#e40014] hover:bg-red-700'
                  }`}
                >
                  {submitting ? 'Memproses...' : reviewModal.status === 'APPROVED' ? 'Konfirmasi Setujui' : 'Konfirmasi Tolak'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
