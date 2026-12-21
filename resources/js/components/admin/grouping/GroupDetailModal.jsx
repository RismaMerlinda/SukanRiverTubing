import React, { useEffect, useState } from 'react';
import { AdminService } from '../../../services/api';
import {
  formatCurrency,
  formatFullDate,
  formatLongDateNoDay,
  formatRelativeOrDate,
  formatTimestampWib,
  getConditionBadgeStyle,
  getConditionLabel,
  getPaymentBadgeStyle,
  getPaymentMethodLabel,
  getProgressBadgeStyle,
  getProgressLabel,
  getReadinessBadgeStyle,
  getReservationPaymentCategory,
} from './groupingUtils';
import {
  Users2,
  X,
  CheckCircle2,
  Calendar,
  Compass,
  CreditCard,
  History,
  RefreshCw,
  Tag,
  Trash2,
  UserPlus,
  Play,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import SelectDropdown from './SelectDropdown';

export default function GroupDetailModal({
  group,
  unassignedReservations,
  isOpen,
  onClose,
  onOpenAssignGuide,
  onRefresh,
  onSuccess,
  onError,
}) {
  const [progressChoice, setProgressChoice] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [conditionChoice, setConditionChoice] = useState('');
  const [selectedAddResId, setSelectedAddResId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDissolve, setConfirmDissolve] = useState(false);

  useEffect(() => {
    if (!isOpen || !group) return;
    setProgressChoice('');
    setProgressNote('');
    setConditionChoice('');
    setSelectedAddResId('');
    setConfirmDissolve(false);
  }, [isOpen, group?.id, group?.progress_status, group?.condition_status]);

  if (!isOpen || !group) return null;

  const remainingCapacity = Math.max(0, 7 - (group.total_participants || 0));
  const members = group.members || [];
  const activeAssignment = group.active_assignment;
  const paymentSummary = group.payment_summary || {
    total_amount: 0,
    amount_paid: 0,
    remaining_amount: 0,
    label: 'BELUM LUNAS',
  };
  const histories = group.histories || [];
  const isOverdue = group.condition_status === 'OVERDUE';

  const eligibleToAdd = (unassignedReservations || []).filter(
    (r) =>
      r.schedule_id === group.schedule_id &&
      !['BATAL', 'KADALUARSA', 'GAGAL', 'SELESAI'].includes(r.reservation_status) &&
      (group.total_participants || 0) + (r.participant_count || 0) <= 7
  );

  const progressOptions = (() => {
    if (group.progress_status === 'NEW') {
      return [
        {
          value: 'IN_PROGRESS',
          label: 'Sedang Diproses — Pengelompokan ditangani admin',
        },
      ];
    }
    if (group.progress_status === 'IN_PROGRESS') {
      return [
        {
          value: 'DONE',
          label: 'Selesai — Pengelompokan selesai & dikonfirmasi',
        },
      ];
    }
    return [
      {
        value: 'IN_PROGRESS',
        label: 'Sedang Diproses — Buka kembali untuk penyesuaian',
      },
    ];
  })();

  const conditionOptions = (() => {
    if (group.condition_status === 'PENDING') {
      return [{ value: 'NORMAL', label: 'Normal — Proses berjalan normal' }];
    }
    return [
      {
        value: 'PENDING',
        label: 'Pending — Menunggu peserta, pembayaran, atau konfirmasi',
      },
    ];
  })();

  const progressDescription = (() => {
    if (group.progress_status === 'NEW') {
      return isOverdue
        ? 'Kelompok baru belum diproses dan jadwal telah melewati batas waktu.'
        : 'Kelompok baru yang belum diproses admin.';
    }
    if (group.progress_status === 'IN_PROGRESS') {
      return isOverdue
        ? 'Sedang ditangani admin — jadwal keberangkatan melewati batas waktu.'
        : 'Sedang ditangani oleh admin operasional.';
    }
    return 'Pengelompokan telah selesai dan dikonfirmasi.';
  })();

  const runAction = async (fn, successMsg) => {
    if (submitting) return;
    try {
      setSubmitting(true);
      await fn();
      if (successMsg) onSuccess?.(successMsg);
      await onRefresh?.();
    } catch (err) {
      onError?.(err.response?.data?.message || 'Terjadi kesalahan saat memproses aksi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProgress = () => {
    if (!progressChoice) return;
    runAction(
      () =>
        AdminService.updateGroupStatus(group.id, {
          progress_status: progressChoice,
          note: progressNote.trim() || undefined,
          strict_flow: true,
        }),
      `Status progress ${group.group_code} berhasil diperbarui.`
    );
  };

  const handleSaveCondition = () => {
    if (!conditionChoice) return;
    runAction(
      () =>
        AdminService.updateGroupStatus(group.id, {
          condition_status: conditionChoice,
        }),
      `Status kondisi ${group.group_code} berhasil diperbarui.`
    );
  };

  const handleAddMember = () => {
    if (!selectedAddResId) return;
    runAction(
      () => AdminService.addGroupMember(group.id, selectedAddResId),
      `Peserta berhasil ditambahkan ke ${group.group_code}.`
    );
  };

  const handleRemoveMember = (reservationId, name) => {
    runAction(
      () => AdminService.removeGroupMember(group.id, reservationId),
      `${name} dikeluarkan dari ${group.group_code}.`
    );
  };

  const handleDissolve = async () => {
    if (submitting) return;
    try {
      setSubmitting(true);
      await AdminService.dissolveGroup(group.id);
      onSuccess?.(`${group.group_code} berhasil dibubarkan.`);
      await onRefresh?.();
      onClose();
    } catch (err) {
      onError?.(err.response?.data?.message || 'Gagal membubarkan kelompok.');
    } finally {
      setSubmitting(false);
    }
  };

  const mapHistoryActorAndBadge = (h) => {
    if (h.change_type === 'CONDITION') {
      const prev = getConditionLabel(h.previous_status || 'NORMAL');
      const next = getConditionLabel(h.new_status);
      return {
        labelPrefix: 'Kondisi:',
        prev,
        next,
        prevStyle: getConditionBadgeStyle(h.previous_status || 'NORMAL'),
        nextStyle: getConditionBadgeStyle(h.new_status),
      };
    }
    if (h.change_type === 'PROGRESS') {
      return {
        labelPrefix: null,
        prev: h.previous_status ? getProgressLabel(h.previous_status) : null,
        next: getProgressLabel(h.new_status),
        prevStyle: getProgressBadgeStyle(h.previous_status),
        nextStyle: getProgressBadgeStyle(h.new_status),
      };
    }
    return {
      labelPrefix: h.change_type === 'GUIDE' ? 'Pemandu:' : 'Anggota:',
      prev: null,
      next: h.new_status,
      prevStyle: '',
      nextStyle: 'bg-[#f4f7f4] text-[#18251c] ring-1 ring-inset ring-[#dce4dd]',
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/45 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden flex flex-col max-h-[92vh]">
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-[#e6ece7] flex items-start justify-between gap-3 shrink-0 bg-white">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Users2 className="w-4 h-4 text-[#247844] shrink-0" />
              <h3 className="text-base sm:text-lg font-bold text-[#18251c] font-mono">
                {group.group_code}
              </h3>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getProgressBadgeStyle(group.progress_status)}`}>
                {getProgressLabel(group.progress_status)}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getConditionBadgeStyle(group.condition_status)}`}>
                {getConditionLabel(group.condition_status)}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${getReadinessBadgeStyle(group.readiness_label)}`}>
                {group.readiness_label}
              </span>
            </div>
            <p className="text-xs text-[#5d6a61] mt-1 leading-relaxed">
              {formatFullDate(group.schedule?.date)} · {group.schedule?.time || '-'} WIB · {group.total_participants} peserta · Customer utama:{' '}
              <strong className="text-[#18251c]">{group.main_customer}</strong> ({group.main_reservation_code})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail kelompok"
            className="p-1.5 rounded-lg text-[#5d6a61] hover:text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
          {/* A. INFORMASI RESERVASI */}
          <section className="space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#247844]" />
              <span>A. Informasi Reservasi ({members.length})</span>
            </h4>

            {members.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#dce4dd] bg-[#fcfefc] p-4 text-center text-xs text-[#5d6a61]">
                Belum ada anggota reservasi di kelompok ini.
              </div>
            ) : (
              <>
                {/* Desktop / Tablet clean table */}
                <div className="hidden sm:block rounded-xl border border-[#dce4dd] overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f7faf8] text-[10px] uppercase tracking-wider text-[#5d6a61] border-b border-[#e6ece7]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Kode</th>
                        <th className="py-2.5 px-3 font-semibold">Nama</th>
                        <th className="py-2.5 px-3 font-semibold">WhatsApp</th>
                        <th className="py-2.5 px-3 font-semibold">Peserta</th>
                        <th className="py-2.5 px-3 font-semibold">Pembayaran</th>
                        {group.progress_status !== 'DONE' && <th className="py-2.5 px-2 text-right font-semibold">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef2ee]">
                      {members.map((m) => {
                        const res = m.reservation;
                        const payCat = getReservationPaymentCategory(res);
                        const methodLabel = getPaymentMethodLabel(res?.payment?.payment_method);
                        return (
                          <tr key={m.id} className="hover:bg-[#fcfefc]">
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#18251c] whitespace-nowrap">
                              {res?.reservation_code || '-'}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-[#18251c]">
                              {res?.name || '-'}
                            </td>
                            <td className="py-2.5 px-3 text-[#5d6a61] whitespace-nowrap">
                              {res?.phone || '-'}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#18251c] whitespace-nowrap">
                              {m.participant_count} org
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${getPaymentBadgeStyle(payCat)}`}>
                                  {payCat}
                                </span>
                                {payCat !== methodLabel && (
                                  <span className="text-[10px] text-[#8ca393]">{methodLabel}</span>
                                )}
                              </div>
                            </td>
                            {group.progress_status !== 'DONE' && (
                              <td className="py-2.5 px-2 text-right">
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleRemoveMember(res.id, res.name)}
                                  title="Keluarkan dari kelompok"
                                  className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card fallback (zero horizontal scroll) */}
                <div className="sm:hidden space-y-2">
                  {members.map((m) => {
                    const res = m.reservation;
                    const payCat = getReservationPaymentCategory(res);
                    const methodLabel = getPaymentMethodLabel(res?.payment?.payment_method);
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-[#dce4dd] bg-[#fcfefc] p-3 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#18251c]">{res?.name || '-'}</span>
                            <span className="font-mono text-[11px] text-[#5d6a61]">{res?.reservation_code}</span>
                          </div>
                          <p className="text-[11px] text-[#5d6a61]">
                            {res?.phone || '-'} · <strong className="text-[#18251c]">{m.participant_count} org</strong>
                          </p>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${getPaymentBadgeStyle(payCat)}`}>
                              {payCat}
                            </span>
                            {payCat !== methodLabel && (
                              <span className="text-[10px] text-[#8ca393]">{methodLabel}</span>
                            )}
                          </div>
                        </div>
                        {group.progress_status !== 'DONE' && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRemoveMember(res.id, res.name)}
                            aria-label={`Keluarkan ${res?.name}`}
                            className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {group.progress_status !== 'DONE' && remainingCapacity > 0 && eligibleToAdd.length > 0 && (
              <div className="rounded-xl border border-[#dce4dd] bg-[#f7faf8] p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <SelectDropdown
                  ariaLabel="Gabungkan reservasi lain"
                  value={selectedAddResId}
                  onChange={setSelectedAddResId}
                  buttonHeight="h-8"
                  className="flex-1"
                  placeholder={`+ Gabungkan reservasi lain (sisa ${remainingCapacity} slot)...`}
                  options={[
                    { value: '', label: `+ Gabungkan reservasi lain (sisa ${remainingCapacity} slot)...` },
                    ...eligibleToAdd.map((r) => ({
                      value: r.id,
                      label: `${r.reservation_code} — ${r.name} (${r.participant_count} org)`,
                    })),
                  ]}
                />
                <button
                  type="button"
                  disabled={!selectedAddResId || submitting}
                  onClick={handleAddMember}
                  className="inline-flex h-8 items-center justify-center gap-1.5 px-3 rounded-lg bg-[#247844] text-white text-xs font-semibold hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Tambahkan</span>
                </button>
              </div>
            )}
          </section>

          {/* B. INFORMASI KEBERANGKATAN */}
          <section className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>B. Informasi Keberangkatan</span>
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Tanggal</span>
                <span className="text-xs font-semibold text-[#18251c] mt-0.5 block">
                  {formatLongDateNoDay(group.schedule?.date)}
                </span>
              </div>
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Jam</span>
                <span className="text-xs font-semibold text-[#18251c] mt-0.5 block">
                  {group.schedule?.time || '-'} WIB
                </span>
              </div>
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Peserta</span>
                <span className="text-xs font-semibold text-[#18251c] mt-0.5 block">
                  {group.total_participants} orang
                </span>
              </div>
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Sisa Slot</span>
                <span className="text-xs font-semibold text-[#18251c] mt-0.5 block">
                  {remainingCapacity} dari 7 slot
                </span>
              </div>
            </div>
          </section>

          {/* C. INFORMASI PENGELOMPOKAN */}
          <section className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
              <Users2 className="w-3.5 h-3.5" />
              <span>C. Informasi Pengelompokan</span>
            </h4>
            <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3.5 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Kode Grup</span>
                  <span className="font-semibold text-[#18251c] font-mono mt-0.5 block">{group.group_code}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Anggota</span>
                  <span className="font-semibold text-[#18251c] mt-0.5 block">{members.length} reservasi</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Progress</span>
                  <span className="font-semibold text-[#18251c] mt-0.5 block">
                    {getProgressLabel(group.progress_status)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Kondisi</span>
                  <span className="font-semibold text-[#18251c] mt-0.5 block">
                    {getConditionLabel(group.condition_status)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[#eef2ee] space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#18251c]">
                    Progress Kapasitas Minimal 7 Peserta
                  </span>
                  <span
                    className={`font-bold ${
                      (group.total_participants || 0) >= 7 ? 'text-[#247844]' : 'text-amber-700'
                    }`}
                  >
                    {group.total_participants || 0} / 7 orang{' '}
                    {(group.total_participants || 0) >= 7
                      ? '(Lengkap)'
                      : `(Kurang ${remainingCapacity})`}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#ecf2ed] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      (group.total_participants || 0) >= 7 ? 'bg-[#247844]' : 'bg-amber-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round(((group.total_participants || 0) / 7) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#eef2ee]">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block mb-1.5">
                  Daftar Peserta
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {members.length === 0 ? (
                    <span className="text-xs text-[#5d6a61]">-</span>
                  ) : (
                    members.map((m) => (
                      <span
                        key={m.id}
                        className="px-2.5 py-1 rounded-md bg-white border border-[#dce4dd] text-xs font-medium text-[#18251c]"
                      >
                        {m.reservation?.name || 'Peserta'} ({m.participant_count})
                      </span>
                    ))
                  )}
                </div>
              </div>

              <p className="text-[11px] text-[#5d6a61]">{progressDescription}</p>
            </div>
          </section>

          {/* D. INFORMASI PEMANDU */}
          <section className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              <span>D. Informasi Pemandu</span>
            </h4>
            {activeAssignment && activeAssignment.guide ? (
              <div className="rounded-xl border border-[#dce4dd] bg-[#f7faf8] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#e5f2ea] text-[#247844] font-bold text-sm flex items-center justify-center shrink-0">
                    {activeAssignment.guide.name?.charAt(0)?.toUpperCase() || 'G'}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#18251c] truncate">
                        {activeAssignment.guide.name}
                      </span>
                      <span className="text-[11px] font-mono text-[#5d6a61]">
                        {activeAssignment.guide.guide_code}
                      </span>
                    </div>
                    <p className="text-xs text-[#5d6a61] mt-0.5">
                      {activeAssignment.guide.phone} · Honor {formatCurrency(activeAssignment.rate)}
                    </p>
                    <p className="text-[11px] text-[#8ca393] mt-0.5">
                      Ditugaskan {formatTimestampWib(activeAssignment.assigned_at || activeAssignment.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex sm:flex-col items-start sm:items-end gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ring-1 ring-inset ${
                      activeAssignment.assignment_status === 'SELESAI'
                        ? 'bg-[#e5f2ea] text-[#247844] ring-[#b9dec5]'
                        : 'bg-sky-50 text-sky-700 ring-sky-200/80'
                    }`}
                  >
                    Tugas: {activeAssignment.assignment_status === 'SELESAI' ? 'Selesai' : 'Aktif'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ring-1 ring-inset ${
                      activeAssignment.payment_status === 'SUDAH_DIBAYAR' || activeAssignment.payment_status === 'DIBAYAR'
                        ? 'bg-[#e5f2ea] text-[#247844] ring-[#b9dec5]'
                        : 'bg-amber-50 text-amber-700 ring-amber-200/80'
                    }`}
                  >
                    Honor: {activeAssignment.payment_status === 'SUDAH_DIBAYAR' || activeAssignment.payment_status === 'DIBAYAR' ? 'Sudah Dibayar' : 'Belum Dibayar'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#dce4dd] bg-[#fcfefc] p-3.5 text-xs text-[#5d6a61]">
                {group.progress_status === 'DONE'
                  ? 'Kelompok sudah dikonfirmasi namun belum memiliki pemandu. Tugaskan pemandu agar kelompok siap berangkat.'
                  : 'Belum ada pemandu yang ditugaskan ke kelompok ini.'}
              </div>
            )}
          </section>

          {/* E. PEMBAYARAN */}
          <section className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5" />
              <span>E. Pembayaran</span>
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Total Tagihan</span>
                <span className="text-xs font-bold text-[#18251c] mt-0.5 block tabular-nums">
                  {formatCurrency(paymentSummary.total_amount)}
                </span>
              </div>
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Terbayar</span>
                <span className="text-xs font-bold text-[#18251c] mt-0.5 block tabular-nums">
                  {formatCurrency(paymentSummary.amount_paid)}
                </span>
              </div>
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Sisa</span>
                <span className="text-xs font-bold text-[#18251c] mt-0.5 block tabular-nums">
                  {formatCurrency(paymentSummary.remaining_amount)}
                </span>
              </div>
              <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                <span className="text-[10px] uppercase tracking-wider text-[#8ca393] block">Status</span>
                <span
                  className={`text-xs font-bold mt-0.5 block ${
                    paymentSummary.label === 'LUNAS' ? 'text-[#247844]' : 'text-amber-700'
                  }`}
                >
                  {paymentSummary.label}
                </span>
              </div>
            </div>
          </section>

          {/* RIWAYAT PROGRESS (Vertical Timeline) */}
          <section className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Riwayat Progress</span>
            </h4>
            <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-4">
              {histories.length === 0 ? (
                <p className="text-xs text-[#5d6a61]">Belum ada riwayat perubahan.</p>
              ) : (
                <ol className="relative border-l border-[#dce4dd] ml-1.5 space-y-4">
                  {histories.map((h) => {
                    const mapped = mapHistoryActorAndBadge(h);
                    const isSystem = (h.changed_by || '').toUpperCase() === 'SISTEM';
                    return (
                      <li key={h.id} className="pl-4 relative">
                        <span
                          className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                            isSystem ? 'bg-[#247844]' : 'bg-[#8ca393]'
                          }`}
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {mapped.labelPrefix && (
                              <span className="text-[11px] font-semibold text-[#18251c]">
                                {mapped.labelPrefix}
                              </span>
                            )}
                            {mapped.prev && (
                              <>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${mapped.prevStyle}`}>
                                  {mapped.prev}
                                </span>
                                <span className="text-xs text-[#8ca393]">→</span>
                              </>
                            )}
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${mapped.nextStyle}`}>
                              {mapped.next}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5d6a61]">
                            {formatTimestampWib(h.created_at)} · <strong className="text-[#18251c]">{h.changed_by || 'Sistem'}</strong>
                          </p>
                          {h.note && <p className="text-xs text-[#18251c]">{h.note}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </section>

          {/* KONTROL STATUS (2-Column Grid) */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3.5 space-y-2.5">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ubah Status Progress</span>
              </h4>
              <SelectDropdown
                ariaLabel="Ubah status progress"
                value={progressChoice}
                onChange={setProgressChoice}
                placeholder="Pilih status progress..."
                options={[
                  { value: '', label: 'Pilih status progress...' },
                  ...progressOptions,
                ]}
              />
              <textarea
                rows={2}
                value={progressNote}
                onChange={(e) => setProgressNote(e.target.value)}
                placeholder="Catatan perubahan (opsional)..."
                className="w-full text-xs rounded-lg border border-[#dce4dd] px-2.5 py-2 bg-white text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]/25 focus:border-[#247844]"
              />
              <p className="text-[10px] text-[#8ca393] leading-snug">
                Alur sah: Terbaru → Sedang Diproses → Selesai.
              </p>
              <button
                type="button"
                disabled={!progressChoice || submitting}
                onClick={handleSaveProgress}
                className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#247844] px-3 text-xs font-semibold text-white hover:bg-[#1e663a] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Simpan Progress</span>
              </button>
            </div>

            <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3.5 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#5d6a61] flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  <span>Ubah Status Kondisi</span>
                </h4>
                {isOverdue ? (
                  <div className="rounded-lg bg-rose-50/80 border border-rose-200 px-3 py-2.5 text-xs text-rose-700 leading-relaxed">
                    Kondisi Overdue ditentukan otomatis oleh sistem saat jadwal terlewati. Selesaikan pengelompokan agar kondisi kembali Normal.
                  </div>
                ) : (
                  <SelectDropdown
                    ariaLabel="Ubah status kondisi"
                    value={conditionChoice}
                    onChange={setConditionChoice}
                    placeholder="Pilih kondisi baru..."
                    options={[
                      { value: '', label: 'Pilih kondisi baru...' },
                      ...conditionOptions,
                    ]}
                  />
                )}
              </div>

              {!isOverdue && (
                <button
                  type="button"
                  disabled={!conditionChoice || submitting}
                  onClick={handleSaveCondition}
                  className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5 text-[#5d6a61]" />
                  <span>Simpan Kondisi</span>
                </button>
              )}
            </div>
          </section>

          {/* DANGER ZONE (Separated from normal operational actions) */}
          <section className="rounded-xl border border-rose-200/80 bg-rose-50/35 p-3.5">
            {confirmDissolve ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Bubarkan <strong>{group.group_code}</strong>? Anggota dikembalikan ke antrean &amp; penugasan pemandu aktif dilepas.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmDissolve(false)}
                    className="h-8 px-3 rounded-lg border border-[#dce4dd] bg-white text-xs font-semibold text-[#18251c] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleDissolve}
                    className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                  >
                    Ya, Bubarkan
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-rose-800">Zona Berbahaya — Bubarkan Kelompok</p>
                  <p className="text-[11px] text-rose-700/80">
                    Menghapus kloter dan mengembalikan semua peserta ke daftar tunggu.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmDissolve(true)}
                  className="inline-flex h-8 items-center justify-center gap-1.5 px-3 rounded-lg border border-rose-200 bg-white text-rose-600 text-xs font-semibold hover:bg-rose-50 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Bubarkan</span>
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Sticky Operational Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-[#e6ece7] bg-[#fcfefc] shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <p className="text-[11px] text-[#8ca393] order-2 sm:order-1">
            Diperbarui {formatRelativeOrDate(group.last_activity || group.updated_at)}
          </p>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 w-full sm:w-auto order-1 sm:order-2">
            {group.progress_status === 'NEW' && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    runAction(
                      () => AdminService.updateGroupStatus(group.id, { progress_status: 'IN_PROGRESS' }),
                      `${group.group_code} mulai diproses.`
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 px-3.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Proses Pengelompokan</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    runAction(
                      () => AdminService.confirmGroup(group.id),
                      `${group.group_code} berhasil dikonfirmasi.`
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 px-3.5 rounded-lg bg-[#247844] text-white text-xs font-semibold hover:bg-[#1e663a] cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Konfirmasi Kelompok</span>
                </button>
              </>
            )}

            {group.progress_status === 'IN_PROGRESS' && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onOpenAssignGuide(group)}
                  className="inline-flex h-8 items-center gap-1.5 px-3.5 rounded-lg border border-sky-200 bg-white text-sky-700 text-xs font-semibold hover:bg-sky-50 cursor-pointer disabled:opacity-50"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{activeAssignment ? 'Ganti Guide' : 'Tugaskan Guide'}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    runAction(
                      () => AdminService.updateGroupStatus(group.id, { progress_status: 'DONE' }),
                      `${group.group_code} ditandai selesai.`
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 px-3.5 rounded-lg bg-[#247844] text-white text-xs font-semibold hover:bg-[#1e663a] cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Tandai Selesai</span>
                </button>
              </>
            )}

            {group.progress_status === 'DONE' && (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => onOpenAssignGuide(group)}
                  className="inline-flex h-8 items-center gap-1.5 px-3.5 rounded-lg bg-[#247844] text-white text-xs font-semibold hover:bg-[#1e663a] cursor-pointer disabled:opacity-50"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{activeAssignment ? 'Ganti Guide' : 'Tugaskan Guide'}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() =>
                    runAction(
                      () => AdminService.updateGroupStatus(group.id, { progress_status: 'IN_PROGRESS' }),
                      `${group.group_code} dibuka kembali.`
                    )
                  }
                  className="inline-flex h-8 items-center gap-1.5 px-3.5 rounded-lg border border-amber-300 bg-white text-amber-700 text-xs font-semibold hover:bg-amber-50 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Buka Kembali</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
