import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  Search,
  CheckCircle,
  XCircle,
  AlertTriangle,
  CheckCircle2,
  X,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const STATUS_BADGE = {
  TERKONFIRMASI: 'bg-[#e5f2ea] text-[#247844]',
  MENUNGGU_PEMBAYARAN: 'bg-amber-100 text-amber-800',
  SELESAI: 'bg-blue-100 text-blue-800',
  KADALUARSA: 'bg-rose-100 text-rose-800',
  BATAL: 'bg-red-100 text-[#e40014]',
  GAGAL: 'bg-red-100 text-[#e40014]',
};

const ACTION_CONFIG = {
  TERKONFIRMASI: {
    title: 'Konfirmasi Reservasi',
    description: 'Pesanan akan disahkan ke status Terkonfirmasi.',
    buttonLabel: 'Ya, Konfirmasi',
    buttonCls: 'bg-[#247844] hover:bg-[#1e663a] text-white',
    iconCls: 'bg-[#e5f2ea] text-[#247844]',
  },
  SELESAI: {
    title: 'Selesaikan Pengarungan',
    description: 'Status reservasi akan ditandai selesai setelah kegiatan berlangsung.',
    buttonLabel: 'Ya, Tandai Selesai',
    buttonCls: 'bg-blue-600 hover:bg-blue-700 text-white',
    iconCls: 'bg-blue-50 text-blue-600',
  },
  BATAL: {
    title: 'Batalkan Reservasi',
    description: 'Pesanan akan dibatalkan dan kuota peserta otomatis dikembalikan ke jadwal terkait.',
    buttonLabel: 'Ya, Batalkan',
    buttonCls: 'bg-rose-600 hover:bg-rose-700 text-white',
    iconCls: 'bg-rose-50 text-rose-600',
  },
};

export default function AdminReservationsPage() {
  const [reservations, setReservations] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [pendingAction, setPendingAction] = useState(null); // { reservation, targetStatus }
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const showToast = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  const loadReservations = useCallback(async (page = 1, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await AdminService.getReservations({
        page,
        status: statusFilter || undefined,
        search: search || undefined,
      });
      if (res.data?.success) {
        setReservations(res.data.data);
        setMeta(res.data.meta);
      }
    } catch {
      if (!silent) showToast('error', 'Gagal memuat data reservasi.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, search, showToast]);

  useEffect(() => {
    loadReservations(1);
  }, [statusFilter]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired', 'schedule.capacity.updated'],
    () => {
      loadReservations(meta.current_page, true);
    }
  );

  const handleSearch = (e) => {
    e.preventDefault();
    loadReservations(1);
  };

  const requestStatusChange = (reservation, targetStatus) => {
    setPendingAction({ reservation, targetStatus });
  };

  const handleConfirmStatusChange = async () => {
    if (!pendingAction || updatingStatus) return;
    const { reservation, targetStatus } = pendingAction;
    try {
      setUpdatingStatus(true);
      await AdminService.updateReservationStatus(reservation.id, targetStatus);
      setPendingAction(null);
      showToast('success', `Status reservasi ${reservation.reservation_code} berhasil diubah menjadi ${targetStatus}.`);
      loadReservations(meta.current_page, true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal mengubah status reservasi.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const actionMeta = pendingAction ? ACTION_CONFIG[pendingAction.targetStatus] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#18251c]">Reservasi</h2>
        <span className="text-xs font-semibold text-[#247844] bg-[#e5f2ea] px-3 py-1.5 rounded-xl whitespace-nowrap">
          Total: {meta.total} Reservasi
        </span>
      </div>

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

      {/* Filter and Search Bar */}
      <div className="rounded-xl border border-[#dce4dd] bg-white p-3 flex flex-wrap gap-2 items-center justify-between">
        <form onSubmit={handleSearch} className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#5d6a61]" />
          <input
            type="text"
            placeholder="Cari kode, nama, atau nomor telepon..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-[#dce4dd] focus:outline-none focus:ring-2 focus:ring-[#247844]"
          />
        </form>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter status reservasi"
          className="h-9 text-xs rounded-lg border border-[#dce4dd] px-3 bg-white text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
        >
          <option value="">Semua Status</option>
          <option value="MENUNGGU_PEMBAYARAN">Menunggu Pembayaran</option>
          <option value="TERKONFIRMASI">Terkonfirmasi</option>
          <option value="SELESAI">Selesai</option>
          <option value="BATAL">Batal</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#fcfefc] text-xs uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode Reservasi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Nama & Kontak</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jadwal</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Peserta</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Biaya</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Pengelompokan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status Reservasi</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-sm text-[#5d6a61]">
                    Memuat data reservasi...
                  </td>
                </tr>
              ) : reservations.length === 0 ? (
                <tr>
                  <td colSpan="8" className="py-10 text-center text-sm text-[#5d6a61]">
                    Tidak ada reservasi ditemukan.
                  </td>
                </tr>
              ) : (
                reservations.map((res) => (
                  <tr key={res.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#247844] whitespace-nowrap">
                      {res.reservation_code}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#18251c]">{res.name}</div>
                      <div className="text-xs text-[#5d6a61]">{res.phone}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#18251c]">{res.schedule?.date || '-'}</div>
                      <div className="text-xs text-[#5d6a61]">{res.schedule?.time} WIB</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#18251c]">{res.participant_count} Org</div>
                      {res.actual_participant_count !== null && (
                        <div className="text-xs text-teal-600">Aktual: {res.actual_participant_count} org</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#18251c] whitespace-nowrap">
                      Rp {Number(res.total_price).toLocaleString('id-ID')}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#e5f2ea] text-[#247844]">
                        {res.grouping_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_BADGE[res.reservation_status] || 'bg-gray-100 text-gray-700'}`}>
                        {res.reservation_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {res.reservation_status === 'MENUNGGU_PEMBAYARAN' && (
                          <button
                            type="button"
                            onClick={() => requestStatusChange(res, 'TERKONFIRMASI')}
                            title="Konfirmasi Reservasi"
                            className="p-1.5 rounded-lg text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                          >
                            <CheckCircle className="w-4.5 h-4.5" />
                          </button>
                        )}
                        {res.reservation_status === 'TERKONFIRMASI' && (
                          <button
                            type="button"
                            onClick={() => requestStatusChange(res, 'SELESAI')}
                            title="Tandai Selesai Pengarungan"
                            className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 cursor-pointer"
                          >
                            <CheckCircle className="w-4.5 h-4.5" />
                          </button>
                        )}
                        {!['BATAL', 'SELESAI', 'KADALUARSA', 'GAGAL'].includes(res.reservation_status) && (
                          <button
                            type="button"
                            onClick={() => requestStatusChange(res, 'BATAL')}
                            title="Batalkan Reservasi"
                            className="p-1.5 rounded-lg text-[#e40014] hover:bg-red-50 cursor-pointer"
                          >
                            <XCircle className="w-4.5 h-4.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {meta.last_page > 1 && (
          <div className="px-4 py-3 border-t border-[#dce4dd] bg-[#fcfefc] flex items-center justify-between text-xs text-[#5d6a61]">
            <span>
              Halaman <strong>{meta.current_page}</strong> dari <strong>{meta.last_page}</strong> ({meta.total} reservasi)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={meta.current_page <= 1}
                onClick={() => loadReservations(meta.current_page - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] bg-white px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={meta.current_page >= meta.last_page}
                onClick={() => loadReservations(meta.current_page + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] bg-white px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Konfirmasi Perubahan Status */}
      {pendingAction && actionMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <div className="flex items-center gap-2.5">
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${actionMeta.iconCls}`}>
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-[#18251c]">{actionMeta.title}</h3>
              </div>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => setPendingAction(null)}
                className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <p className="text-[#18251c] leading-relaxed">
                Apakah Anda yakin ingin mengubah status reservasi{' '}
                <strong className="font-mono text-[#247844]">{pendingAction.reservation.reservation_code}</strong>{' '}
                atas nama <strong>{pendingAction.reservation.name}</strong>?
              </p>

              <div className="p-3 rounded-xl bg-[#f7faf8] border border-[#dce4dd] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_BADGE[pendingAction.reservation.reservation_status] || 'bg-gray-100 text-gray-700'}`}>
                    {pendingAction.reservation.reservation_status}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#5d6a61] shrink-0" />
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_BADGE[pendingAction.targetStatus] || 'bg-gray-100 text-gray-700'}`}>
                    {pendingAction.targetStatus}
                  </span>
                </div>
                <p className="text-[11px] text-[#5d6a61]">
                  {actionMeta.description}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => setPendingAction(null)}
                  className="h-9 px-4 rounded-xl border border-[#dce4dd] text-[#5d6a61] font-semibold hover:bg-[#f4f7f4] cursor-pointer whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={handleConfirmStatusChange}
                  className={`h-9 px-4 rounded-xl font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap ${actionMeta.buttonCls}`}
                >
                  {updatingStatus ? 'Memproses...' : actionMeta.buttonLabel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
