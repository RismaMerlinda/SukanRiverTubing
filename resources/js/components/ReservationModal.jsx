import React, { useState, useEffect } from 'react';
import { X, Calendar, Users, Phone, Mail, User, ShieldCheck, CheckCircle2, ArrowRight } from 'lucide-react';
import { PublicService } from '../services/api';
import { formatDateID } from '../utils/dateHelper';

export default function ReservationModal({ isOpen, onClose, preselectedScheduleId, settings, onReservationSuccess }) {
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successData, setSuccessData] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({
    schedule_id: preselectedScheduleId || '',
    name: '',
    phone: '',
    email: '',
    participant_count: 2,
    grouping_option: 'WAIT_GROUP',
    payment_method: 'FULL_PAYMENT',
  });

  const pricePerPerson = Number(settings?.pricePerPerson ?? 25000);
  const maxCapacity = Number(settings?.idealGroupSize ?? 7);
  const bankName = settings?.bankName || 'BCA';
  const bankAccount = settings?.bankAccount || '0123456789';
  const bankHolder = settings?.bankHolder || 'Sukan River Tubing';
  const rawWa = String(settings?.whatsapp || '081234567890').replace(/[^0-9]/g, '');
  const waNumber = rawWa.startsWith('0') ? `62${rawWa.slice(1)}` : rawWa;
  const totalPrice = formData.participant_count * pricePerPerson;

  useEffect(() => {
    if (isOpen) {
      setSuccessData(null);
      setErrorMsg('');
      loadSchedules(preselectedScheduleId);
    }
  }, [isOpen, preselectedScheduleId]);

  const loadSchedules = async (targetScheduleId) => {
    try {
      setLoadingSchedules(true);
      const res = await PublicService.getSchedules();
      if (res.data?.success) {
        const activeList = res.data.data.filter(s => !s.is_full);
        setSchedules(activeList);
        setFormData(prev => {
          if (targetScheduleId) {
            return { ...prev, schedule_id: targetScheduleId };
          }
          if (prev.schedule_id && activeList.some(s => s.id === prev.schedule_id)) {
            return prev;
          }
          return { ...prev, schedule_id: activeList[0]?.id || '' };
        });
      }
    } catch {
      setErrorMsg('Gagal memuat daftar jadwal.');
    } finally {
      setLoadingSchedules(false);
    }
  };

  const selectedSchedule = schedules.find(s => s.id === formData.schedule_id);
  const maxAvailableForSelected = selectedSchedule
    ? Math.max(0, Math.min(maxCapacity, selectedSchedule.remaining ?? selectedSchedule.available ?? maxCapacity))
    : maxCapacity;

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'participant_count') {
      const parsed = parseInt(value, 10) || 1;
      const clamped = Math.min(maxAvailableForSelected > 0 ? maxAvailableForSelected : 1, Math.max(1, parsed));
      setFormData(prev => ({ ...prev, participant_count: clamped }));
      return;
    }
    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.schedule_id) {
      setErrorMsg('Silakan pilih jadwal keberangkatan.');
      return;
    }
    if (maxAvailableForSelected <= 0) {
      setErrorMsg('Jadwal keberangkatan yang dipilih sudah penuh (maksimal 7 orang).');
      return;
    }
    if (formData.participant_count > maxAvailableForSelected) {
      setErrorMsg(`Sisa slot jadwal ini hanya ${maxAvailableForSelected} orang.`);
      return;
    }
    if (!formData.name.trim() || !formData.phone.trim()) {
      setErrorMsg('Nama pemesan dan nomor WhatsApp wajib diisi.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await PublicService.createReservation(formData);
      if (res.data?.success) {
        setSuccessData(res.data.data);
        if (onReservationSuccess) {
          onReservationSuccess();
        }
      } else {
        setErrorMsg(res.data?.message || 'Reservasi gagal diproses.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Terjadi kesalahan saat memproses reservasi.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#dce4dd] my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
          <div>
            <h2 className="text-lg font-bold text-[#18251c]">Formulir Reservasi Tubing</h2>
            <p className="text-xs text-[#5d6a61]">Pilih jadwal dan lengkapi data kontak rombongan</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5d6a61] hover:text-[#18251c] hover:bg-[#ecf2ed] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {successData ? (
            <div className="text-center py-4 space-y-4">
              <div className="inline-flex p-3 rounded-full bg-[#e5f2ea] text-[#247844]">
                <CheckCircle2 className="w-12 h-12" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#18251c]">Reservasi Berhasil Dibuat!</h3>
                <p className="text-sm text-[#5d6a61] mt-1">
                  Simpan kode reservasi berikut untuk verifikasi saat kedatangan di lokasi.
                </p>
              </div>

              {/* Receipt Box */}
              <div className="rounded-xl border border-[#dce4dd] bg-[#fcfefc] p-4 text-left space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-[#dce4dd]">
                  <span className="text-xs text-[#5d6a61]">Kode Reservasi</span>
                  <span className="text-base font-mono font-bold text-[#247844]">{successData.reservation_code}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[#5d6a61]">Nama Pemesan:</span>
                    <p className="font-semibold text-[#18251c]">{successData.name}</p>
                  </div>
                  <div>
                    <span className="text-[#5d6a61]">Jumlah Peserta:</span>
                    <p className="font-semibold text-[#18251c]">{successData.participant_count} Orang</p>
                  </div>
                  <div>
                    <span className="text-[#5d6a61]">Jadwal:</span>
                    <p className="font-semibold text-[#18251c]">
                      {successData.schedule?.date} ({successData.schedule?.time} WIB)
                    </p>
                  </div>
                  <div>
                    <span className="text-[#5d6a61]">Total Biaya:</span>
                    <p className="font-bold text-[#247844]">Rp {Number(successData.total_price).toLocaleString('id-ID')}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-[#dce4dd] text-xs text-[#5d6a61] space-y-1">
                  <p className="font-medium text-[#18251c]">Instruksi Pembayaran Transfer:</p>
                  <p>Bank {bankName}: <strong className="text-[#18251c]">{bankAccount}</strong> a/n {bankHolder}</p>
                  <p>Atau dapat dibayar tunai langsung di kasir registrasi pada saat kedatangan.</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <a
                  href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Halo Admin Sukan River Tubing, saya telah membuat reservasi dengan kode: ${successData.reservation_code} atas nama ${successData.name}. Mohon konfirmasi.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-2.5 px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#1e663a] transition-all"
                >
                  <Phone className="w-4 h-4" />
                  <span>Konfirmasi via WhatsApp</span>
                </a>
                <button
                  onClick={onClose}
                  className="rounded-xl border border-[#dce4dd] py-2.5 px-4 text-sm font-medium text-[#18251c] hover:bg-[#ecf2ed] transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="p-3 text-xs text-[#e40014] bg-red-50 border border-red-200 rounded-lg">
                  {errorMsg}
                </div>
              )}

              {/* Jadwal Selection */}
              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#247844]" />
                  <span>Pilih Tanggal & Jam Keberangkatan *</span>
                </label>
                {loadingSchedules ? (
                  <div className="text-xs text-[#5d6a61] p-2 bg-[#ecf2ed] rounded-lg animate-pulse">
                    Memuat daftar jadwal aktif...
                  </div>
                ) : (
                  <select
                    name="schedule_id"
                    value={formData.schedule_id}
                    onChange={handleChange}
                    className="w-full text-sm rounded-xl border border-[#dce4dd] bg-white px-3.5 py-2.5 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                    required
                  >
                    <option value="">-- Pilih Jadwal & Jam --</option>
                    {schedules.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatDateID(s.date)} — Pukul {s.time} WIB (Sisa kuota: {s.available} org)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Data Pemesan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#18251c] mb-1">Nama Pemesan / Penanggung Jawab *</label>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 w-4 h-4 text-[#5d6a61]" />
                    <input
                      type="text"
                      name="name"
                      placeholder="Contoh: Budi Santoso"
                      value={formData.name}
                      onChange={handleChange}
                      required
                      className="w-full text-sm rounded-xl border border-[#dce4dd] pl-9 pr-3.5 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18251c] mb-1">Nomor WhatsApp Aktif *</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 w-4 h-4 text-[#5d6a61]" />
                    <input
                      type="tel"
                      name="phone"
                      placeholder="Contoh: 081234567890"
                      value={formData.phone}
                      onChange={handleChange}
                      required
                      className="w-full text-sm rounded-xl border border-[#dce4dd] pl-9 pr-3.5 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1">Email (Opsional, untuk e-tiket)</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 w-4 h-4 text-[#5d6a61]" />
                  <input
                    type="email"
                    name="email"
                    placeholder="nama@email.com"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full text-sm rounded-xl border border-[#dce4dd] pl-9 pr-3.5 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                  />
                </div>
              </div>

              {/* Jumlah Peserta & Opsi Kloter */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#18251c] mb-1">Jumlah Peserta (1 - {maxAvailableForSelected} Orang) *</label>
                  <div className="relative">
                    <Users className="absolute left-3 top-2.5 w-4 h-4 text-[#5d6a61]" />
                    <input
                      type="number"
                      name="participant_count"
                      min="1"
                      max={maxAvailableForSelected}
                      value={formData.participant_count}
                      onChange={handleChange}
                      required
                      className="w-full text-sm rounded-xl border border-[#dce4dd] pl-9 pr-3.5 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                    />
                  </div>
                  <span className="text-[11px] text-[#5d6a61]">
                    Rp {pricePerPerson.toLocaleString('id-ID')} / orang · Maksimal {maxCapacity} orang per sesi
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18251c] mb-1">Opsi Pengelompokan</label>
                  <select
                    name="grouping_option"
                    value={formData.grouping_option}
                    onChange={handleChange}
                    className="w-full text-sm rounded-xl border border-[#dce4dd] px-3.5 py-2 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                  >
                    <option value="WAIT_GROUP">Bisa digabung grup lain (~{maxCapacity} org)</option>
                    <option value="COMPLETE">Kelompok Mandiri / Lengkap ({maxCapacity} org)</option>
                    <option value="DEPART_NOW">Langsung Berangkat</option>
                  </select>
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-xs font-semibold text-[#18251c] mb-1">Metode Pembayaran</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'FULL_PAYMENT', label: `Transfer Lunas (${bankName})` },
                    { id: 'ONSITE', label: 'Bayar di Lokasi (Cash / COD)' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, payment_method: m.id }))}
                      className={`py-2 px-3 text-xs font-medium rounded-xl border transition-all text-center cursor-pointer ${
                        formData.payment_method === m.id
                          ? 'border-[#247844] bg-[#e5f2ea] text-[#21432e] font-semibold ring-1 ring-[#247844]'
                          : 'border-[#dce4dd] text-[#5d6a61] hover:bg-[#ecf2ed]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Total Summary */}
              <div className="p-3.5 bg-[#fcfefc] border border-[#dce4dd] rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-[#5d6a61]">Total Biaya Reservasi:</span>
                  <div className="text-lg font-bold text-[#247844]">
                    Rp {totalPrice.toLocaleString('id-ID')}
                  </div>
                </div>
                <div className="text-right text-[11px] text-[#5d6a61]">
                  <span>{formData.participant_count} x Rp {pricePerPerson.toLocaleString('id-ID')}</span>
                  <p className="text-[#247844] font-medium">Termasuk Guide & Pelampung</p>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-[#5d6a61] hover:text-[#18251c] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#247844] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#1e663a] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Konfirmasi & Reservasi'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
