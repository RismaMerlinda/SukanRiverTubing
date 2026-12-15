import React, { useEffect, useState } from 'react';
import { AdminService } from '../../../services/api';
import { formatCurrency, formatFullDate } from './groupingUtils';
import { Compass, X, Ban, UserCheck } from 'lucide-react';

export default function AssignGuideModal({ group, isOpen, onClose, onSuccess, onError }) {
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedGuideId, setSelectedGuideId] = useState('');

  const activeAssignment = group?.active_assignment;
  const hasExistingGuide = Boolean(activeAssignment);
  const isReplaceActive = Boolean(activeAssignment && activeAssignment.assignment_status === 'DITUGASKAN');

  useEffect(() => {
    if (!isOpen || !group) return;
    let mounted = true;
    setSelectedGuideId('');
    setLoading(true);
    AdminService.getGuides(group.schedule_id)
      .then((res) => {
        if (!mounted) return;
        if (res.data?.success) {
          setGuides(res.data.data || []);
        }
      })
      .catch(() => {
        if (mounted) onError?.('Gagal memuat daftar pemandu.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [isOpen, group?.id, group?.schedule_id]);

  if (!isOpen || !group) return null;

  const availableCount = guides.filter(
    (g) => g.available_for_schedule && (!hasExistingGuide || g.id !== activeAssignment?.guide_id)
  ).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedGuideId || submitting) return;

    try {
      setSubmitting(true);
      await AdminService.assignGuide({
        guide_id: selectedGuideId,
        group_id: group.id,
        schedule_id: group.schedule_id,
        assignment_date: group.schedule?.date || new Date().toISOString().split('T')[0],
        start_time: group.schedule?.time || '09:00',
        participant_count: group.total_participants || 7,
        replace: isReplaceActive,
      });
      onSuccess?.(
        hasExistingGuide
          ? `Pemandu untuk ${group.group_code} berhasil diganti.`
          : `Pemandu berhasil ditugaskan ke ${group.group_code}.`
      );
      onClose();
    } catch (err) {
      onError?.(err.response?.data?.message || 'Gagal menugaskan pemandu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Sticky Header */}
        <div className="px-5 py-4 border-b border-[#e6ece7] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5">
            <span className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844] shrink-0">
              <Compass className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-[#18251c]">
                {hasExistingGuide ? `Ganti Guide — ${group.group_code}` : `Tugaskan Guide — ${group.group_code}`}
              </h3>
              <p className="text-xs text-[#5d6a61] mt-0.5">
                {formatFullDate(group.schedule?.date)} · {group.schedule?.time || '-'} WIB · {group.total_participants} peserta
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
          {/* Sub-header counter */}
          <div className="px-5 py-2.5 flex items-center justify-between bg-[#f7faf8] border-b border-[#e6ece7]">
            <span className="text-xs font-semibold text-[#5d6a61]">Daftar Pemandu</span>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white text-[#18251c] border border-[#dce4dd]">
              {availableCount} dari {guides.length} tersedia
            </span>
          </div>

          {/* Guide list */}
          <div className="flex-1 overflow-y-auto px-5 py-3.5 space-y-2">
            {loading ? (
              <div className="py-10 text-center text-xs text-[#5d6a61]">Memuat daftar pemandu...</div>
            ) : guides.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#5d6a61]">Belum ada data pemandu.</div>
            ) : (
              guides.map((g) => {
                const isCurrentGuide = hasExistingGuide && g.id === activeAssignment?.guide_id;
                const disabled = !g.available_for_schedule || isCurrentGuide;
                const selected = selectedGuideId === g.id;

                const statusBadge =
                  g.status === 'TERSEDIA'
                    ? 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]'
                    : g.status === 'DITUGASKAN'
                    ? 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200/80'
                    : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200/80';

                const statusLabel =
                  g.status === 'TERSEDIA'
                    ? 'Tersedia'
                    : g.status === 'DITUGASKAN'
                    ? 'Ditugaskan'
                    : 'Tidak Aktif';

                return (
                  <label
                    key={g.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${
                      disabled
                        ? 'bg-[#f8faf8] border-[#e6ece7] opacity-65 cursor-not-allowed'
                        : selected
                        ? 'bg-[#f4faf6] border-[#247844] ring-1 ring-[#247844] cursor-pointer'
                        : 'bg-white border-[#dce4dd] hover:border-[#b9dec5] cursor-pointer'
                    }`}
                  >
                    <input
                      type="radio"
                      name="selected_guide"
                      value={g.id}
                      disabled={disabled}
                      checked={selected}
                      onChange={() => setSelectedGuideId(g.id)}
                      className="mt-2 accent-[#247844] shrink-0"
                    />
                    <div className="w-8 h-8 rounded-lg bg-[#e5f2ea] text-[#247844] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {g.name?.charAt(0)?.toUpperCase() || 'G'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-semibold text-[#18251c] truncate">{g.name}</span>
                          <span className="text-[11px] font-mono text-[#5d6a61]">{g.guide_code}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${statusBadge}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5d6a61] mt-0.5">
                        {g.phone} · Honor {formatCurrency(g.rate)}
                      </p>
                      {(disabled || isCurrentGuide) && (
                        <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1 font-medium">
                          <Ban className="w-3 h-3 shrink-0" />
                          <span>
                            {isCurrentGuide
                              ? 'Sedang bertugas pada kelompok ini.'
                              : g.unavailable_reason || 'Guide tidak tersedia.'}
                          </span>
                        </p>
                      )}
                    </div>
                  </label>
                );
              })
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
              disabled={!selectedGuideId || submitting}
              className="inline-flex h-9 items-center gap-1.5 px-4 rounded-lg bg-[#247844] text-white text-xs font-semibold hover:bg-[#1e663a] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{submitting ? 'Menyimpan...' : hasExistingGuide ? 'Simpan Pemandu Baru' : 'Tugaskan Guide'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
