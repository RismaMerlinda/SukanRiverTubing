import React, { useState } from 'react';
import { X, Send, AlertCircle, CheckCircle2 } from 'lucide-react';
import { PublicService } from '../services/api';

export default function ChangeRequestModal({ isOpen, onClose, reservation, onSubmitted }) {
  const [type, setType] = useState('RESCHEDULE');
  const [requestedChange, setRequestedChange] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !reservation) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!requestedChange.trim()) {
      setErrorMsg('Tuliskan rincian perubahan yang Anda inginkan.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await PublicService.submitChangeRequest({
        reservation_id: reservation.id,
        type,
        requested_change: requestedChange,
        reason,
      });

      if (res.data?.success) {
        setSuccess(true);
        if (onSubmitted) {
          onSubmitted();
        }
      } else {
        setErrorMsg(res.data?.message || 'Gagal mengirim permohonan.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Terjadi kesalahan sistem.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#dce4dd] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
          <div>
            <h3 className="text-base font-bold text-[#18251c]">Ajukan Perubahan Reservasi</h3>
            <p className="text-xs text-[#5d6a61]">Kode: {reservation.reservation_code}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-[#5d6a61] hover:bg-[#ecf2ed]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {success ? (
            <div className="text-center py-4 space-y-3">
              <div className="inline-flex p-3 rounded-full bg-[#e5f2ea] text-[#247844]">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h4 className="text-base font-bold text-[#18251c]">Permohonan Berhasil Dikirim</h4>
              <p className="text-xs text-[#5d6a61]">
                Admin kami akan meninjau permohonan Anda dan menghubungi melalui WhatsApp {reservation.phone}.
              </p>
              <button
                onClick={onClose}
                className="mt-2 rounded-xl bg-[#247844] px-5 py-2 text-xs font-semibold text-white"
              >
                Tutup
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-2.5 text-xs text-[#e40014] bg-red-50 border border-red-200 rounded-lg">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1">Jenis Perubahan</label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full text-sm rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                >
                  <option value="RESCHEDULE">Pindah Jadwal / Jam (Reschedule)</option>
                  <option value="CHANGE_PARTICIPANTS">Ubah Jumlah Peserta</option>
                  <option value="CANCEL">Pembatalan Reservasi</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1">Rincian Perubahan yang Diinginkan *</label>
                <textarea
                  rows="3"
                  value={requestedChange}
                  onChange={(e) => setRequestedChange(e.target.value)}
                  placeholder="Contoh: Ingin pindah ke tanggal 30 November 2026 jam 10.00 WIB..."
                  className="w-full text-sm rounded-xl border border-[#dce4dd] p-3 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1">Alasan Perubahan (Opsional)</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Anggota keluarga berhalangan hadir"
                  className="w-full text-sm rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-[#5d6a61] hover:text-[#18251c]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#247844] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1e663a] disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Mengirim...' : 'Kirim Permohonan'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
