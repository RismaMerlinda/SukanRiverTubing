import React, { useEffect, useMemo, useState } from 'react';
import { AdminService } from '../../../services/api';
import {
  formatFullDate,
  formatShortDate,
  getPaymentBadgeStyle,
  getReservationPaymentCategory,
  getReservationStatusCategory,
  getStatusBadgeStyle,
} from './groupingUtils';
import { Users2, X, CheckCircle2, AlertCircle } from 'lucide-react';
import SelectDropdown from './SelectDropdown';

export default function CreateGroupModal({
  isOpen,
  schedules,
  reservations,
  defaultDate,
  defaultTime,
  onClose,
  onSuccess,
  onError,
}) {
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [selectedResIds, setSelectedResIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const unassignedBySchedule = useMemo(() => {
    const map = {};
    reservations.forEach((r) => {
      if (r.group_member) return;
      if (['BATAL', 'KADALUARSA', 'GAGAL', 'SELESAI'].includes(r.reservation_status)) return;
      if (!map[r.schedule_id]) map[r.schedule_id] = [];
      map[r.schedule_id].push(r);
    });
    return map;
  }, [reservations]);

  const sortedSchedules = useMemo(() => {
    return [...schedules]
      .filter((s) => s.status !== 'TIDAK_AKTIF')
      .sort((a, b) => {
        const aCount = unassignedBySchedule[a.id]?.length || 0;
        const bCount = unassignedBySchedule[b.id]?.length || 0;
        if ((aCount > 0) !== (bCount > 0)) return bCount > 0 ? 1 : -1;
        return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
      });
  }, [schedules, unassignedBySchedule]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedResIds([]);
    const match = sortedSchedules.find(
      (s) =>
        (!defaultDate || s.date === defaultDate) &&
        (!defaultTime || s.time === defaultTime) &&
        (defaultDate || defaultTime || (unassignedBySchedule[s.id]?.length || 0) > 0)
    );
    setSelectedScheduleId(match?.id || sortedSchedules[0]?.id || '');
  }, [isOpen, defaultDate, defaultTime, sortedSchedules, unassignedBySchedule]);

  if (!isOpen) return null;

  const scheduleReservations = selectedScheduleId ? unassignedBySchedule[selectedScheduleId] || [] : [];
  const selectedReservations = scheduleReservations.filter((r) => selectedResIds.includes(r.id));
  const totalSelectedParticipants = selectedReservations.reduce(
    (sum, r) => sum + (Number(r.participant_count) || 0),
    0
  );
  const remainingSlots = Math.max(0, 7 - totalSelectedParticipants);
  const fillPct = Math.min(100, Math.round((totalSelectedParticipants / 7) * 100));

  const toggleReservation = (res) => {
    if (selectedResIds.includes(res.id)) {
      setSelectedResIds((prev) => prev.filter((id) => id !== res.id));
      return;
    }
    if (selectedResIds.length >= 1 && totalSelectedParticipants + res.participant_count > 7) {
      return;
    }
    setSelectedResIds((prev) => [...prev, res.id]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedScheduleId || submitting) return;
    try {
      setSubmitting(true);
      const res = await AdminService.createGroup(selectedScheduleId, selectedResIds);
      const createdCode = res.data?.data?.group_code || 'Kelompok baru';
      onSuccess?.(`${createdCode} berhasil dibuat.`);
      onClose();
    } catch (err) {
      onError?.(err.response?.data?.message || 'Gagal membuat pengelompokan baru.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSchedule = schedules.find((s) => s.id === selectedScheduleId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]">
      <div className="w-full max-w-xl rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Sticky Header */}
        <div className="px-5 py-4 border-b border-[#e6ece7] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5">
            <span className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844] shrink-0">
              <Users2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#18251c]">Buat Pengelompokan Baru</h3>
              <p className="text-xs text-[#5d6a61] mt-0.5">
                Pilih jadwal dan gabungkan reservasi menunggu (kapasitas maksimal 7 peserta per kloter).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 rounded-lg text-[#5d6a61] hover:text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div>
              <label className="block text-xs font-semibold text-[#18251c] mb-1.5">
                Jadwal Keberangkatan
              </label>
              <SelectDropdown
                ariaLabel="Jadwal Keberangkatan"
                value={selectedScheduleId}
                onChange={(val) => {
                  setSelectedScheduleId(val);
                  setSelectedResIds([]);
                }}
                placeholder="-- Pilih Jadwal --"
                options={[
                  { value: '', label: '-- Pilih Jadwal --' },
                  ...sortedSchedules.map((s) => {
                    const waitingCount = unassignedBySchedule[s.id]?.length || 0;
                    const waitingPax = (unassignedBySchedule[s.id] || []).reduce(
                      (sum, r) => sum + (r.participant_count || 0),
                      0
                    );
                    return {
                      value: s.id,
                      label: `${formatShortDate(s.date)} (${s.date}) · ${s.time} WIB${
                        waitingCount > 0 ? ` — ${waitingCount} reservasi (${waitingPax} org)` : ''
                      }`,
                    };
                  }),
                ]}
              />
            </div>

            {selectedSchedule && (
              <div className="rounded-xl border border-[#dce4dd] bg-[#f7faf8] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-[#18251c] block">
                      {formatFullDate(selectedSchedule.date)} · {selectedSchedule.time} WIB
                    </span>
                    <span className="text-[11px] text-[#5d6a61]">
                      Sisa kapasitas kloter: <strong>{remainingSlots} dari 7 slot</strong>
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-bold ${
                        totalSelectedParticipants === 7
                          ? 'text-[#247844]'
                          : totalSelectedParticipants > 0
                          ? 'text-amber-600'
                          : 'text-[#5d6a61]'
                      }`}
                    >
                      {totalSelectedParticipants} / 7
                    </span>
                    <span className="block text-[10px] text-[#5d6a61]">
                      {totalSelectedParticipants === 7 ? 'Kapasitas Ideal' : 'Peserta terpilih'}
                    </span>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#e4ece6] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      totalSelectedParticipants >= 7 ? 'bg-[#247844]' : 'bg-amber-500'
                    }`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#18251c]">
                  Reservasi Tersedia ({scheduleReservations.length})
                </label>
                {selectedResIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedResIds([])}
                    className="text-[11px] font-medium text-[#5d6a61] hover:text-[#18251c] cursor-pointer"
                  >
                    Bersihkan pilihan
                  </button>
                )}
              </div>

              {scheduleReservations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#dce4dd] bg-[#fcfefc] p-5 text-center text-xs text-[#5d6a61]">
                  Tidak ada reservasi belum tergabung pada jadwal ini. Anda dapat membuat kloter kosong atau memilih jadwal lain.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {scheduleReservations.map((r) => {
                    const checked = selectedResIds.includes(r.id);
                    const wouldExceed =
                      !checked &&
                      selectedResIds.length >= 1 &&
                      totalSelectedParticipants + r.participant_count > 7;
                    const statusCat = getReservationStatusCategory(r);
                    const payCat = getReservationPaymentCategory(r);

                    return (
                      <label
                        key={r.id}
                        className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                          wouldExceed
                            ? 'bg-[#f8faf8] border-[#e6ece7] opacity-55 cursor-not-allowed'
                            : checked
                            ? 'bg-[#f4faf6] border-[#247844] ring-1 ring-[#247844] cursor-pointer'
                            : 'bg-white border-[#dce4dd] hover:border-[#b9dec5] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={wouldExceed}
                            onChange={() => toggleReservation(r)}
                            className="accent-[#247844] w-4 h-4 rounded shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-[#18251c] truncate">
                                {r.name}
                              </span>
                              <span className="font-mono text-[11px] text-[#5d6a61]">
                                {r.reservation_code}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${getStatusBadgeStyle(statusCat)}`}>
                                {statusCat}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${getPaymentBadgeStyle(payCat)}`}>
                                {payCat}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-[#247844]">
                            {r.participant_count} org
                          </span>
                          {wouldExceed && (
                            <span className="block text-[10px] text-rose-600">Melebihi 7</span>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {selectedReservations.some((r) => r.reservation_status === 'MENUNGGU_PEMBAYARAN') && (
              <div className="rounded-lg bg-amber-50/80 border border-amber-200 p-3 flex items-start gap-2 text-[11px] text-amber-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Sebagian reservasi terpilih masih berstatus <strong>Terbaru (Menunggu Pembayaran)</strong>. Pastikan konfirmasi atau pembayaran diselesaikan sebelum keberangkatan.
                </span>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 border-t border-[#e6ece7] bg-[#fcfefc] flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center px-4 rounded-lg border border-[#dce4dd] bg-white text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!selectedScheduleId || submitting}
              className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg bg-[#247844] text-white text-xs font-semibold hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Membuat...'
                  : selectedResIds.length > 0
                  ? `Buat Pengelompokan (${totalSelectedParticipants} Org)`
                  : 'Buat Kloter Kosong'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
