import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  SlidersHorizontal,
  Clock,
  Edit2,
  Power,
  X,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Calendar,
} from 'lucide-react';

const DAYS_OF_WEEK = [
  { id: 1, label: 'Sen' },
  { id: 2, label: 'Sel' },
  { id: 3, label: 'Rab' },
  { id: 4, label: 'Kam' },
  { id: 5, label: 'Jum' },
  { id: 6, label: 'Sab' },
  { id: 7, label: 'Min' },
];

function addMonthsToDateStr(dateStr, months) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return '';
  const target = new Date(base.getFullYear(), base.getMonth() + months, base.getDate() - 1);
  const y = target.getFullYear();
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(target.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function AdminSchedulesPage() {
  const [todayStr, setTodayStr] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);

  const [schedules, setSchedules] = useState([]);
  const [config, setConfig] = useState({
    is_configured: false,
    start_date: '',
    end_date: '',
    operational_days: [],
    custom_times: [],
    session_capacity: 7,
    excluded_dates: [],
  });

  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  // Modal: Pengaturan Jadwal (Periode, Hari Operasional, Jam Keberangkatan, Kuota per Sesi)
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configForm, setConfigForm] = useState({
    start_date: '',
    end_date: '',
    operational_days: [],
    custom_times: [],
    session_capacity: 7,
    excluded_dates: [],
  });
  const [newTimeInput, setNewTimeInput] = useState('');
  const [newExcludedInput, setNewExcludedInput] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Modal: Edit Sesi (Jam, Kuota, Status)
  const [editingSchedule, setEditingSchedule] = useState(null);
  const [editForm, setEditForm] = useState({
    time: '',
    capacity: 7,
    status: 'AKTIF',
    apply_scope: 'SINGLE',
  });
  const [savingSlot, setSavingSlot] = useState(false);

  // Modal: Konfirmasi Toggle Aktif / Tutup Sesi
  const [confirmToggleSlot, setConfirmToggleSlot] = useState(null);
  const [toggleScope, setToggleScope] = useState('SINGLE');

  const showToast = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  const loadData = useCallback(async (targetDate = selectedDate, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await AdminService.getManagedSchedules({ date: targetDate, per_page: 50 });
      if (res.data?.success) {
        setSchedules(res.data.data || []);
        if (res.data.today) setTodayStr(res.data.today);
        if (res.data.operational_config) setConfig(res.data.operational_config);
      }
    } catch {
      if (!silent) showToast('error', 'Gagal memuat jadwal.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedDate, showToast]);

  useEffect(() => {
    loadData(selectedDate);
  }, [selectedDate, loadData]);

  useRealtime(
    ['schedule.capacity.updated', 'reservation.confirmed', 'reservation.expired'],
    () => {
      loadData(selectedDate, true);
    }
  );

  const hydrateFormFromConfig = (c) => ({
    start_date: c?.start_date || '',
    end_date: c?.end_date || '',
    operational_days: [...(c?.operational_days || [])],
    custom_times: [...(c?.custom_times || [])],
    session_capacity: c?.session_capacity ?? 7,
    excluded_dates: [...(c?.excluded_dates || [])],
  });

  const openConfigModal = async () => {
    setConfigForm(hydrateFormFromConfig(config));
    setNewTimeInput('');
    setNewExcludedInput('');
    setShowConfigModal(true);
    try {
      const res = await AdminService.getScheduleConfig();
      if (res.data?.success && res.data.data) {
        setConfig(res.data.data);
        setConfigForm(hydrateFormFromConfig(res.data.data));
      }
    } catch {
      // keep current
    }
  };

  const toggleDay = (dayId) => {
    setConfigForm((prev) => {
      const has = prev.operational_days.includes(dayId);
      const next = has
        ? prev.operational_days.filter((d) => d !== dayId)
        : [...prev.operational_days, dayId].sort((a, b) => a - b);
      return { ...prev, operational_days: next };
    });
  };

  const addCustomTime = () => {
    if (!newTimeInput || !/^([01]\d|2[0-3]):[0-5]\d$/.test(newTimeInput)) {
      showToast('error', 'Masukkan jam keberangkatan yang valid.');
      return;
    }
    if (configForm.custom_times.includes(newTimeInput)) {
      showToast('error', `Jam ${newTimeInput} sudah ditambahkan.`);
      return;
    }
    setConfigForm((prev) => ({
      ...prev,
      custom_times: [...prev.custom_times, newTimeInput].sort(),
    }));
    setNewTimeInput('');
  };

  const removeCustomTime = (t) => {
    setConfigForm((prev) => ({
      ...prev,
      custom_times: prev.custom_times.filter((x) => x !== t),
    }));
  };

  const addExcludedDate = () => {
    if (!newExcludedInput) return;
    setConfigForm((prev) => {
      if (prev.excluded_dates.includes(newExcludedInput)) return prev;
      return { ...prev, excluded_dates: [...prev.excluded_dates, newExcludedInput].sort() };
    });
    setNewExcludedInput('');
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (configForm.operational_days.length === 0) {
      showToast('error', 'Pilih minimal satu hari operasional.');
      return;
    }
    if (configForm.custom_times.length === 0) {
      showToast('error', 'Tambahkan minimal satu jam keberangkatan.');
      return;
    }
    const cap = Number(configForm.session_capacity);
    if (!cap || cap < 1) {
      showToast('error', 'Kuota per sesi minimal 1 peserta.');
      return;
    }

    try {
      setSavingConfig(true);
      const payload = {
        start_date: configForm.start_date,
        end_date: configForm.end_date,
        operational_days: configForm.operational_days,
        custom_times: configForm.custom_times,
        session_capacity: cap,
        excluded_dates: configForm.excluded_dates,
      };
      const res = await AdminService.saveScheduleConfig(payload);
      if (res.data?.success) {
        setShowConfigModal(false);
        showToast('success', res.data.message || 'Pengaturan jadwal berhasil diterapkan.');
        loadData(selectedDate, true);
      }
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal menyimpan pengaturan jadwal.');
    } finally {
      setSavingConfig(false);
    }
  };

  const openEditSlot = (s) => {
    setEditingSchedule(s);
    setEditForm({
      time: s.time || '',
      capacity: s.capacity ?? 7,
      status: s.status || 'AKTIF',
      apply_scope: 'SINGLE',
    });
  };

  const handleSaveSlot = async (e) => {
    e.preventDefault();
    if (!editingSchedule || savingSlot) return;
    try {
      setSavingSlot(true);
      const payload = {
        capacity: Number(editForm.capacity),
        status: editForm.status,
        apply_scope: editForm.apply_scope,
      };
      if (editForm.time && editForm.time !== editingSchedule.time) {
        payload.time = editForm.time;
      }
      const res = await AdminService.updateSchedule(editingSchedule.id, payload);
      setEditingSchedule(null);
      showToast('success', res.data?.message || 'Sesi jadwal diperbarui.');
      loadData(selectedDate, true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal memperbarui sesi jadwal.');
    } finally {
      setSavingSlot(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!confirmToggleSlot) return;
    const nextStatus = confirmToggleSlot.status === 'TIDAK_AKTIF' ? 'AKTIF' : 'TIDAK_AKTIF';
    try {
      const res = await AdminService.updateSchedule(confirmToggleSlot.id, {
        status: nextStatus,
        apply_scope: toggleScope,
      });
      showToast('success', res.data?.message || `Sesi ${confirmToggleSlot.time} WIB diperbarui.`);
      setConfirmToggleSlot(null);
      setToggleScope('SINGLE');
      loadData(selectedDate, true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal mengubah status sesi.');
    }
  };

  const isExcludedDate = (config.excluded_dates || []).includes(selectedDate);
  const selectedDayIso = (() => {
    const d = new Date(`${selectedDate}T00:00:00`);
    const day = d.getDay();
    return day === 0 ? 7 : day;
  })();
  const isOperationalDay =
    !config.is_configured || (config.operational_days || []).includes(selectedDayIso);

  return (
    <div className="space-y-4">
      {/* Header & Compact Date Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xl font-bold text-[#18251c]">Jadwal &amp; Slot</h2>
          {config.is_configured && config.start_date && config.end_date && (
            <span className="rounded-lg bg-[#e5f2ea] px-2.5 py-1 text-[11px] font-semibold text-[#142c1f] whitespace-nowrap">
              Periode: {config.start_date} s.d. {config.end_date}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-[#dce4dd] bg-white px-2.5 h-9">
            <Calendar className="w-3.5 h-3.5 text-[#247844]" />
            <input
              type="date"
              aria-label="Filter tanggal jadwal"
              value={selectedDate}
              onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
              className="text-xs font-semibold text-[#18251c] bg-transparent focus:outline-none"
            />
          </div>
          {selectedDate !== todayStr && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Hari Ini</span>
            </button>
          )}
          <button
            type="button"
            onClick={openConfigModal}
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#247844] px-4 text-xs font-semibold text-white shadow-xs hover:bg-[#1e663a] cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>Pengaturan Jadwal</span>
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'bg-[#e5f2ea] text-[#142c1f] border-[#b9dec5]'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#247844] shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 rounded hover:bg-black/5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Simple Schedules Table: Jam Sesi | Kuota | Status | Aksi */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jam Sesi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kuota</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="4" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat jadwal...
                  </td>
                </tr>
              ) : schedules.length === 0 ? (
                <tr>
                  <td colSpan="4" className="py-10 text-center text-xs text-[#5d6a61] space-y-2">
                    <p className="font-semibold text-[#18251c]">
                      {isExcludedDate
                        ? 'Tanggal ini dikecualikan (tutup / libur).'
                        : !isOperationalDay
                        ? 'Di luar hari operasional.'
                        : !config.is_configured
                        ? 'Jadwal periode belum diatur.'
                        : 'Tidak ada sesi di tanggal ini.'}
                    </p>
                    <button
                      type="button"
                      onClick={openConfigModal}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#e5f2ea] px-3 py-1.5 font-semibold text-[#247844] hover:bg-[#d5ebd9] cursor-pointer whitespace-nowrap"
                    >
                      Buka Pengaturan Jadwal
                    </button>
                  </td>
                </tr>
              ) : (
                schedules.map((s) => {
                  const isClosed = s.status === 'TIDAK_AKTIF';
                  const isFull = !isClosed && (s.is_full || s.status === 'PENUH');
                  return (
                    <tr key={s.id} className="hover:bg-[#fcfefc]">
                      <td className="py-3.5 px-4 font-bold text-[#18251c] whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#247844]" />
                          {s.time} WIB
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                        {s.capacity ?? 7} Peserta
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            isClosed
                              ? 'bg-gray-100 text-gray-600'
                              : isFull
                              ? 'bg-red-100 text-[#e40014]'
                              : 'bg-[#e5f2ea] text-[#247844]'
                          }`}
                        >
                          {isClosed ? 'TUTUP' : isFull ? 'PENUH' : 'AKTIF'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setToggleScope('SINGLE');
                            setConfirmToggleSlot(s);
                          }}
                          className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer mr-1"
                          title={isClosed ? 'Aktifkan Sesi' : 'Tutup Sesi'}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditSlot(s)}
                          className="p-1.5 rounded-lg text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                          title="Edit Kuota & Status"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Pengaturan Jadwal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden my-6">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">Pengaturan Jadwal</h3>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveConfig} className="p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
              {/* 1. Periode Jadwal */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-[#18251c]">Periode Jadwal</label>
                  <div className="flex items-center gap-1">
                    {[
                      { label: '3 Bulan', months: 3 },
                      { label: '6 Bulan', months: 6 },
                      { label: '1 Tahun', months: 12 },
                    ].map((preset) => (
                      <button
                        key={preset.months}
                        type="button"
                        onClick={() => {
                          const start = configForm.start_date || todayStr;
                          setConfigForm((p) => ({
                            ...p,
                            start_date: start,
                            end_date: addMonthsToDateStr(start, preset.months),
                          }));
                        }}
                        className="px-2 py-0.5 rounded bg-[#f4f7f4] hover:bg-[#e5f2ea] text-[11px] font-semibold text-[#142c1f] cursor-pointer whitespace-nowrap"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="block text-[11px] text-[#5d6a61] mb-1">Tanggal Mulai</span>
                    <input
                      type="date"
                      required
                      value={configForm.start_date}
                      onChange={(e) => setConfigForm((p) => ({ ...p, start_date: e.target.value }))}
                      className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c]"
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] text-[#5d6a61] mb-1">Tanggal Akhir</span>
                    <input
                      type="date"
                      required
                      value={configForm.end_date}
                      onChange={(e) => setConfigForm((p) => ({ ...p, end_date: e.target.value }))}
                      className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c]"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Hari Operasional */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-[#18251c]">Hari Operasional</label>
                  <button
                    type="button"
                    onClick={() => setConfigForm((p) => ({ ...p, operational_days: [1, 2, 3, 4, 5, 6, 7] }))}
                    className="text-[11px] font-semibold text-[#247844] hover:underline cursor-pointer"
                  >
                    Semua Hari
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {DAYS_OF_WEEK.map((d) => {
                    const active = configForm.operational_days.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleDay(d.id)}
                        className={`py-2 rounded-lg border font-bold text-center cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#247844] text-white border-[#247844]'
                            : 'bg-white text-[#5d6a61] border-[#dce4dd] hover:bg-[#f4f7f4]'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Jam Keberangkatan */}
              <div className="space-y-2">
                <label className="block font-bold text-[#18251c]">Jam Keberangkatan</label>
                {configForm.custom_times.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {configForm.custom_times.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#f4f7f4] border border-[#dce4dd] px-2.5 py-1 font-bold text-[#142c1f]"
                      >
                        {t}
                        <button
                          type="button"
                          onClick={() => removeCustomTime(t)}
                          aria-label={`Hapus jam ${t}`}
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label="Tambah jam keberangkatan"
                    value={newTimeInput}
                    onChange={(e) => setNewTimeInput(e.target.value)}
                    className="h-9 rounded-lg border border-[#dce4dd] px-2.5 text-[#18251c]"
                  />
                  <button
                    type="button"
                    onClick={addCustomTime}
                    className="h-9 rounded-lg bg-[#142c1f] px-3 text-white font-semibold cursor-pointer whitespace-nowrap"
                  >
                    + Tambah Jam
                  </button>
                </div>
              </div>

              {/* 4. Kuota per Jam Keberangkatan */}
              <div>
                <label className="block font-bold text-[#18251c] mb-1">Kuota per Sesi (Peserta)</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  required
                  value={configForm.session_capacity}
                  onChange={(e) => setConfigForm((p) => ({ ...p, session_capacity: e.target.value }))}
                  className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c]"
                />
              </div>

              {/* 5. Pengecualian Tanggal */}
              <div className="space-y-2">
                <label className="block font-bold text-[#18251c]">Pengecualian Tanggal (Tutup / Libur)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={newExcludedInput}
                    onChange={(e) => setNewExcludedInput(e.target.value)}
                    className="h-9 rounded-lg border border-[#dce4dd] px-2.5 text-[#18251c]"
                  />
                  <button
                    type="button"
                    onClick={addExcludedDate}
                    className="h-9 rounded-lg border border-[#dce4dd] bg-[#f4f7f4] px-3 font-semibold text-[#18251c] hover:bg-[#e5f2ea] cursor-pointer whitespace-nowrap"
                  >
                    + Tambah Tanggal
                  </button>
                </div>
                {configForm.excluded_dates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {configForm.excluded_dates.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1 font-semibold text-rose-700"
                      >
                        {d}
                        <button
                          type="button"
                          onClick={() =>
                            setConfigForm((p) => ({
                              ...p,
                              excluded_dates: p.excluded_dates.filter((x) => x !== d),
                            }))
                          }
                          className="cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#dce4dd]">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="h-9 px-3.5 rounded-xl border border-[#dce4dd] text-[#5d6a61] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="h-9 px-4 rounded-xl bg-[#247844] text-white font-semibold hover:bg-[#1e663a] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {savingConfig ? 'Memproses...' : 'Simpan & Terapkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Sesi (Jam, Kuota & Status) */}
      {editingSchedule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">
                Edit Sesi {editingSchedule.time} WIB
              </h3>
              <button
                type="button"
                onClick={() => setEditingSchedule(null)}
                className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSlot} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Jam Keberangkatan</label>
                <input
                  type="time"
                  value={editForm.time}
                  onChange={(e) => setEditForm({ ...editForm, time: e.target.value })}
                  disabled={(editingSchedule.booked || 0) > 0}
                  required
                  className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c] disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Kuota Sesi (Peserta)</label>
                <input
                  type="number"
                  min={Math.max(1, editingSchedule.booked || 0)}
                  max="500"
                  value={editForm.capacity}
                  onChange={(e) => setEditForm({ ...editForm, capacity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                  required
                  className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Status Sesi</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c] bg-white"
                >
                  <option value="AKTIF">AKTIF</option>
                  <option value="PENUH">PENUH</option>
                  <option value="TIDAK_AKTIF">TUTUP</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Cakupan Perubahan</label>
                <select
                  value={editForm.apply_scope}
                  onChange={(e) => setEditForm({ ...editForm, apply_scope: e.target.value })}
                  className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c] bg-white"
                >
                  <option value="SINGLE">Hanya tanggal {editingSchedule.date}</option>
                  <option value="FUTURE_PERIOD">Semua tanggal mendatang (jam {editingSchedule.time})</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingSchedule(null)}
                  className="h-9 px-3.5 rounded-xl border border-[#dce4dd] text-[#5d6a61] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSlot}
                  className="h-9 px-4 rounded-xl bg-[#247844] text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  {savingSlot ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Toggle Aktif / Tutup Sesi */}
      {confirmToggleSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">
                {confirmToggleSlot.status === 'TIDAK_AKTIF' ? 'Aktifkan Sesi' : 'Tutup Sesi'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmToggleSlot(null)}
                className="p-1 text-[#5d6a61] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-[#18251c]">
                Yakin ingin {confirmToggleSlot.status === 'TIDAK_AKTIF' ? 'mengaktifkan' : 'menutup'} sesi{' '}
                <strong>{confirmToggleSlot.time} WIB</strong>?
              </p>
              <select
                value={toggleScope}
                onChange={(e) => setToggleScope(e.target.value)}
                className="w-full h-9 rounded-lg border border-[#dce4dd] px-3 text-[#18251c] bg-white"
              >
                <option value="SINGLE">Hanya tanggal {confirmToggleSlot.date}</option>
                <option value="FUTURE_PERIOD">Semua tanggal mendatang (jam {confirmToggleSlot.time})</option>
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmToggleSlot(null)}
                  className="h-9 px-3.5 rounded-xl border border-[#dce4dd] text-[#5d6a61] font-semibold cursor-pointer whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmToggle}
                  className="h-9 px-4 rounded-xl bg-[#247844] text-white font-semibold hover:bg-[#1e663a] cursor-pointer whitespace-nowrap"
                >
                  Ya, Lanjutkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
