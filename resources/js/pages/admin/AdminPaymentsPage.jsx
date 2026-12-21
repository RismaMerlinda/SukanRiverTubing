import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  CheckCircle2,
  XCircle,
  Clock,
  CreditCard,
  Search,
  Eye,
  ZoomIn,
  X,
  RefreshCw,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  FileImage,
} from 'lucide-react';

const STATUS_BADGE_MAP = {
  PAID: { label: 'LUNAS', cls: 'bg-[#e5f2ea] text-[#1e663a] border-[#cde5d6]' },
  WAITING_VERIFICATION: { label: 'MENUNGGU VERIFIKASI', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  REJECTED: { label: 'DITOLAK', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  PENDING: { label: 'BELUM BAYAR', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  UNPAID: { label: 'BELUM BAYAR', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  EXPIRED: { label: 'KADALUARSA', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  CANCELLED: { label: 'DIBATALKAN', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
  FAILED: { label: 'GAGAL', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

function formatMethodName(method, type) {
  const m = String(method || '').toUpperCase();
  if (m === 'QRIS') return 'QRIS';
  if (m === 'BCA_TRANSFER') return 'Transfer Bank BCA';
  if (m === 'ONSITE' || m === 'COD') return 'Bayar di Lokasi (COD)';
  if (m === 'FULL_PAYMENT') return 'Pembayaran Lunas (Menunggu Pilih)';
  if (type) return `${m} (${String(type).toUpperCase()})`;
  return m || '-';
}

function formatGroupingOption(option) {
  if (option === 'COMPLETE') return 'Kelompok Mandiri / Lengkap (7 org)';
  if (option === 'DEPART_NOW') return 'Langsung Berangkat';
  return 'Gabung Grup Lain (~7 org)';
}

function formatDateTime(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({
    total_payments: 0,
    waiting_verification: 0,
    verified_paid: 0,
    rejected_payments: 0,
  });
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // Detail & Verification Modals
  const [detailPayment, setDetailPayment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [proofUrl, setProofUrl] = useState('');
  const [proofLoading, setProofLoading] = useState(false);
  const [proofHistoryLabel, setProofHistoryLabel] = useState('');
  const [zoomedProof, setZoomedProof] = useState(false);

  const [adminNote, setAdminNote] = useState('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [retryingLogId, setRetryingLogId] = useState(null);

  const loadPayments = useCallback(
    async (page = 1, silent = false) => {
      try {
        if (!silent) setLoading(true);
        const res = await AdminService.getPayments({
          page,
          per_page: 10,
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          method: methodFilter || undefined,
          date: dateFilter || undefined,
        });
        if (res.data?.success) {
          setPayments(res.data.data || []);
          if (res.data.summary) setSummary(res.data.summary);
          if (res.data.meta) setMeta(res.data.meta);
        }
      } catch {
        // ignore transient error
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [search, statusFilter, methodFilter, dateFilter]
  );

  useEffect(() => {
    loadPayments(1);
  }, [statusFilter, methodFilter, dateFilter, loadPayments]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired'],
    () => {
      loadPayments(meta.current_page, true);
    }
  );

  useEffect(() => {
    return () => {
      if (proofUrl) URL.revokeObjectURL(proofUrl);
    };
  }, [proofUrl]);

  const loadProofBlob = async (paymentId, historyId = null, label = '') => {
    setProofLoading(true);
    try {
      if (proofUrl) {
        URL.revokeObjectURL(proofUrl);
        setProofUrl('');
      }
      const objectUrl = await AdminService.fetchPaymentProofUrl(paymentId, historyId);
      setProofUrl(objectUrl);
      setProofHistoryLabel(label);
    } catch {
      setProofUrl('');
    } finally {
      setProofLoading(false);
    }
  };

  const openDetailModal = async (paymentRow) => {
    setDetailPayment(paymentRow);
    setDetailLoading(true);
    setShowRejectBox(false);
    setRejectionReason('');
    setAdminNote('');
    setFeedback(null);
    setProofHistoryLabel('');

    if (proofUrl) {
      URL.revokeObjectURL(proofUrl);
      setProofUrl('');
    }

    try {
      const res = await AdminService.getPaymentDetail(paymentRow.id);
      const full = res.data?.data || paymentRow;
      setDetailPayment(full);
      if (full.proof_path) {
        await loadProofBlob(full.id, null, full.proof_file || 'Bukti Pembayaran Terbaru');
      }
    } catch {
      if (paymentRow.proof_path) {
        await loadProofBlob(paymentRow.id, null, paymentRow.proof_file || 'Bukti Pembayaran');
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetailModal = () => {
    if (proofUrl) {
      URL.revokeObjectURL(proofUrl);
      setProofUrl('');
    }
    setZoomedProof(false);
    setDetailPayment(null);
    setShowRejectBox(false);
    setRejectionReason('');
  };

  const handleApprove = async () => {
    if (!detailPayment || actionBusy) return;
    try {
      setActionBusy(true);
      const res = await AdminService.approvePayment(detailPayment.id, adminNote.trim() || undefined);
      if (res.data?.success) {
        setDetailPayment(res.data.data);
        setFeedback({ type: 'success', message: res.data.message || 'Pembayaran berhasil disetujui (LUNAS).' });
        await loadPayments(meta.current_page, true);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Gagal menyetujui pembayaran.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!detailPayment || actionBusy) return;
    if (rejectionReason.trim().length < 3) {
      setFeedback({ type: 'error', message: 'Alasan penolakan wajib diisi minimal 3 karakter.' });
      return;
    }

    try {
      setActionBusy(true);
      const res = await AdminService.rejectPayment(detailPayment.id, rejectionReason.trim());
      if (res.data?.success) {
        setDetailPayment(res.data.data);
        setShowRejectBox(false);
        setRejectionReason('');
        setFeedback({ type: 'success', message: res.data.message || 'Pembayaran ditolak.' });
        await loadPayments(meta.current_page, true);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Gagal menolak pembayaran.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleVerifyCodQuick = async (payment) => {
    if (
      !window.confirm(
        `Verifikasi pembayaran COD untuk ${payment.reservation?.reservation_code} sebesar Rp ${Number(
          payment.remaining_amount
        ).toLocaleString('id-ID')} sebagai LUNAS?`
      )
    ) {
      return;
    }
    try {
      await AdminService.verifyCodPayment(
        payment.id,
        'Pembayaran COD diverifikasi tunai di loket Panembangan.'
      );
      loadPayments(meta.current_page);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal memverifikasi pembayaran COD');
    }
  };

  const handleRetryWhatsapp = async (logId) => {
    try {
      setRetryingLogId(logId);
      const res = await AdminService.retryNotification(logId);
      alert(res.data?.message || 'Notifikasi WhatsApp diproses ulang.');
      loadPayments(meta.current_page, true);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal mengirim ulang WhatsApp.');
    } finally {
      setRetryingLogId(null);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter('');
    setMethodFilter('');
    setDateFilter('');
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadPayments(1);
  };

  const summaryCards = [
    {
      title: 'Total Pembayaran',
      value: summary.total_payments ?? 0,
      icon: CreditCard,
      cls: 'bg-[#e5f2ea] text-[#247844]',
    },
    {
      title: 'Menunggu Verifikasi',
      value: summary.waiting_verification ?? 0,
      icon: Clock,
      cls: 'bg-sky-50 text-sky-700',
    },
    {
      title: 'Pembayaran Berhasil',
      value: summary.verified_paid ?? 0,
      icon: CheckCircle2,
      cls: 'bg-emerald-50 text-emerald-700',
    },
    {
      title: 'Pembayaran Ditolak',
      value: summary.rejected_payments ?? 0,
      icon: XCircle,
      cls: 'bg-rose-50 text-rose-600',
    },
  ];

  const rowStartNumber = ((meta.current_page || 1) - 1) * 10;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#18251c]">Manajemen Pembayaran</h2>
          <p className="text-sm text-[#5d6a61] mt-0.5">
            Verifikasi bukti pembayaran QRIS &amp; Transfer BCA serta kelola pembayaran COD secara realtime
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadPayments(meta.current_page)}
          className="inline-flex items-center gap-2 rounded-xl border border-[#dce4dd] bg-white px-4 py-2.5 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4 text-[#247844]" />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-[#dce4dd] bg-white p-5 shadow-xs flex items-center justify-between gap-3"
            >
              <div>
                <span className="text-xs font-semibold text-[#5d6a61] block">{card.title}</span>
                <div className="text-2xl font-extrabold text-[#132a1c] mt-1 tabular-nums">{card.value}</div>
              </div>
              <div className={`p-3 rounded-xl shrink-0 ${card.cls}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white p-4 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5d6a61]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode reservasi atau nama pelanggan..."
            className="w-full pl-10 pr-24 py-2.5 text-sm rounded-xl border border-[#dce4dd] text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-[#247844] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e663a] cursor-pointer"
          >
            Cari
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter status pembayaran"
            className="text-xs sm:text-sm rounded-xl border border-[#dce4dd] px-3 py-2.5 bg-white text-[#18251c]"
          >
            <option value="">Semua Status</option>
            <option value="WAITING_VERIFICATION">Menunggu Verifikasi</option>
            <option value="PAID">Lunas (PAID)</option>
            <option value="REJECTED">Ditolak (REJECTED)</option>
            <option value="UNPAID_ALL">Belum Bayar (Pending / COD)</option>
            <option value="EXPIRED">Kedaluwarsa</option>
            <option value="CANCELLED">Dibatalkan</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter metode pembayaran"
            className="text-xs sm:text-sm rounded-xl border border-[#dce4dd] px-3 py-2.5 bg-white text-[#18251c]"
          >
            <option value="">Semua Metode</option>
            <option value="QRIS">QRIS</option>
            <option value="BCA_TRANSFER">Transfer Bank BCA</option>
            <option value="ONSITE">Bayar di Lokasi (COD)</option>
            <option value="FULL_PAYMENT">Belum Memilih (QRIS/BCA)</option>
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter tanggal"
            className="text-xs sm:text-sm rounded-xl border border-[#dce4dd] px-3 py-2.5 bg-white text-[#18251c]"
          />

          {(search || statusFilter || methodFilter || dateFilter) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#dce4dd] px-3 py-2.5 text-xs font-semibold text-[#5d6a61] hover:text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Transactions Table */}
      <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#fcfefc] text-[11px] uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">No.</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Kode Reservasi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Nama Pelanggan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Nomor WhatsApp</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Tanggal Reservasi</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Jumlah Peserta</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Metode Pembayaran</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Total Tagihan</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Tanggal Upload Bukti</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Status Pembayaran</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dce4dd]">
              {loading ? (
                <tr>
                  <td colSpan="11" className="py-12 text-center text-sm text-[#5d6a61]">
                    Memuat data pembayaran...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="11" className="py-12 text-center text-sm text-[#5d6a61]">
                    Belum ada transaksi pembayaran yang sesuai filter.
                  </td>
                </tr>
              ) : (
                payments.map((p, idx) => {
                  const res = p.reservation;
                  const badge = STATUS_BADGE_MAP[p.payment_status] || {
                    label: p.payment_status,
                    cls: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  const isCodUnpaid =
                    (p.payment_method === 'ONSITE' || p.payment_method === 'COD') && p.payment_status !== 'PAID';

                  return (
                    <tr key={p.id} className="hover:bg-[#fcfefc]">
                      <td className="py-3.5 px-4 text-[#5d6a61] whitespace-nowrap font-medium">
                        {rowStartNumber + idx + 1}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#247844]">{res?.reservation_code || '-'}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-[#18251c]">
                        {res?.name || '-'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-[#5d6a61]">
                        {res?.phone || '-'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-[#18251c]">{res?.schedule?.date || '-'}</div>
                        <div className="text-[11px] text-[#5d6a61]">
                          {res?.schedule?.time ? `${String(res.schedule.time).slice(0, 5)} WIB` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-[#18251c]">
                        {res?.participant_count ?? 0} Orang
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-[#18251c] font-medium">
                        {formatMethodName(p.payment_method, p.payment_type)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-bold text-[#18251c] tabular-nums">
                        Rp {Number(p.total_amount).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#5d6a61]">
                        {p.uploaded_at ? formatDateTime(p.uploaded_at) : '-'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetailModal(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#247844] bg-white px-2.5 py-1.5 text-xs font-bold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>DETAIL</span>
                          </button>

                          {isCodUnpaid && (
                            <button
                              type="button"
                              onClick={() => handleVerifyCodQuick(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#247844] text-white rounded-lg text-xs font-semibold hover:bg-[#1e663a] cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Verifikasi COD</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {meta.last_page > 1 && (
          <div className="px-4 py-3 border-t border-[#dce4dd] bg-[#fcfefc] flex items-center justify-between text-xs text-[#5d6a61]">
            <span>
              Halaman <strong>{meta.current_page}</strong> dari <strong>{meta.last_page}</strong> · Total{' '}
              <strong>{meta.total}</strong> transaksi
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={meta.current_page <= 1}
                onClick={() => loadPayments(meta.current_page - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#dce4dd] bg-white text-[#18251c] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={meta.current_page >= meta.last_page}
                onClick={() => loadPayments(meta.current_page + 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#dce4dd] bg-white text-[#18251c] disabled:opacity-40 cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Payment Detail & Verification Modal */}
      {detailPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[1px]">
          <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-[#dce4dd] overflow-hidden flex flex-col text-xs">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc] shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-[#18251c]">Detail &amp; Verifikasi Pembayaran</h3>
                <p className="text-xs text-[#5d6a61]">
                  Kode Reservasi: <strong className="font-mono text-[#247844]">{detailPayment.reservation?.reservation_code}</strong>
                </p>
              </div>
              <button onClick={closeDetailModal} className="p-1.5 rounded-lg hover:bg-[#ecf2ed] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-[#e5f2ea] text-[#1e663a] border-[#cde5d6]'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{feedback.message}</span>
                </div>
              )}

              {detailLoading ? (
                <div className="py-10 text-center text-[#5d6a61]">Memuat detail transaksi...</div>
              ) : (
                <>
                  {/* Reservation & Payment Metadata Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                    <div>
                      <span className="text-[#5d6a61] block">Kode Reservasi</span>
                      <span className="font-mono font-bold text-sm text-[#247844]">
                        {detailPayment.reservation?.reservation_code || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Data Pelanggan</span>
                      <span className="font-bold text-[#18251c] block">{detailPayment.reservation?.name || '-'}</span>
                      <span className="text-[#5d6a61]">{detailPayment.reservation?.phone || '-'}</span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Jumlah Peserta</span>
                      <span className="font-bold text-[#18251c]">
                        {detailPayment.reservation?.participant_count ?? 0} Orang
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Jadwal Keberangkatan</span>
                      <span className="font-semibold text-[#18251c]">
                        {detailPayment.reservation?.schedule?.date || '-'} ·{' '}
                        {detailPayment.reservation?.schedule?.time
                          ? `${String(detailPayment.reservation.schedule.time).slice(0, 5)} WIB`
                          : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Sistem Pengelompokan</span>
                      <span className="font-semibold text-[#18251c] block">
                        {formatGroupingOption(detailPayment.reservation?.grouping_option)}
                      </span>
                      <span className="text-[11px] text-[#247844] font-semibold">
                        {detailPayment.reservation?.grouping_status}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Metode Pembayaran</span>
                      <span className="font-bold text-[#18251c]">
                        {formatMethodName(detailPayment.payment_method, detailPayment.payment_type)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Nominal Tagihan</span>
                      <span className="text-base font-extrabold text-[#247844]">
                        Rp {Number(detailPayment.total_amount).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Waktu Pengiriman Bukti</span>
                      <span className="font-semibold text-[#18251c]">{formatDateTime(detailPayment.uploaded_at)}</span>
                    </div>
                    <div>
                      <span className="text-[#5d6a61] block">Status Pembayaran</span>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border mt-0.5 ${
                          (STATUS_BADGE_MAP[detailPayment.payment_status] || {}).cls ||
                          'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {(STATUS_BADGE_MAP[detailPayment.payment_status] || {}).label || detailPayment.payment_status}
                      </span>
                    </div>
                  </div>

                  {/* Verification Info or Rejection Reason */}
                  {(detailPayment.verified_at || detailPayment.rejection_reason) && (
                    <div className="p-3.5 rounded-xl border border-[#dce4dd] bg-[#f8faf8] space-y-1">
                      {detailPayment.verified_at && (
                        <div className="text-[#5d6a61]">
                          Diverifikasi pada <strong className="text-[#18251c]">{formatDateTime(detailPayment.verified_at)}</strong>
                          {detailPayment.verifier?.name && (
                            <span>
                              {' '}
                              oleh <strong className="text-[#18251c]">{detailPayment.verifier.name}</strong>
                            </span>
                          )}
                        </div>
                      )}
                      {detailPayment.rejection_reason && (
                        <div className="text-rose-700 font-semibold">
                          Alasan Penolakan: {detailPayment.rejection_reason}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Proof Image Viewer */}
                  <div className="rounded-xl border border-[#dce4dd] bg-[#fcfefc] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-[#18251c]">
                        <FileImage className="w-4 h-4 text-[#247844]" />
                        <span>Bukti Pembayaran {proofHistoryLabel ? `(${proofHistoryLabel})` : ''}</span>
                      </div>
                      {proofUrl && (
                        <button
                          type="button"
                          onClick={() => setZoomedProof(true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#e5f2ea] px-2.5 py-1 text-[11px] font-bold text-[#1e663a] hover:bg-[#d3e9db] cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Perbesar Gambar</span>
                        </button>
                      )}
                    </div>

                    {proofLoading ? (
                      <div className="py-10 text-center text-[#5d6a61]">Memuat gambar bukti pembayaran...</div>
                    ) : proofUrl ? (
                      <div className="text-center">
                        <img
                          src={proofUrl}
                          alt="Bukti Pembayaran"
                          onClick={() => setZoomedProof(true)}
                          className="max-h-72 mx-auto rounded-xl border border-[#dce4dd] object-contain bg-white cursor-zoom-in"
                        />
                      </div>
                    ) : (
                      <div className="py-8 text-center text-[#5d6a61] bg-white rounded-xl border border-dashed border-[#dce4dd]">
                        Pelanggan belum mengunggah bukti pembayaran.
                      </div>
                    )}
                  </div>

                  {/* Verification Actions */}
                  {detailPayment.payment_status !== 'PAID' &&
                    !['BATAL', 'KADALUARSA', 'GAGAL'].includes(detailPayment.reservation?.reservation_status) && (
                      <div className="rounded-xl border border-[#cde5d6] bg-[#f4faf6] p-4 space-y-3">
                        <span className="font-bold text-[#132a1c] block">Keputusan Verifikasi Admin</span>
                        <input
                          type="text"
                          value={adminNote}
                          onChange={(e) => setAdminNote(e.target.value)}
                          placeholder="Catatan opsional admin (mis. mutasi BCA / QRIS sesuai)"
                          className="w-full rounded-xl border border-[#dce4dd] bg-white px-3 py-2 text-xs text-[#18251c]"
                        />

                        {!showRejectBox ? (
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={handleApprove}
                              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-2.5 px-4 text-xs font-bold text-white hover:bg-[#1e663a] cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>VERIFIKASI / SETUJUI PEMBAYARAN</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => setShowRejectBox(true)}
                              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-white py-2.5 px-4 text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-4 h-4" />
                              <span>TOLAK PEMBAYARAN</span>
                            </button>
                          </div>
                        ) : (
                          <form onSubmit={handleReject} className="space-y-2.5 pt-1">
                            <label className="block font-semibold text-rose-900">
                              Alasan Penolakan (Wajib Diisi &amp; Akan Ditampilkan ke Pelanggan) *
                            </label>
                            <textarea
                              rows="2"
                              required
                              value={rejectionReason}
                              onChange={(e) => setRejectionReason(e.target.value)}
                              placeholder="Contoh: Nominal transfer kurang, atau foto bukti buram."
                              className="w-full rounded-xl border border-rose-300 bg-white p-2.5 text-xs text-[#18251c]"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setShowRejectBox(false)}
                                className="px-3 py-1.5 rounded-lg border border-[#dce4dd] bg-white text-[#5d6a61] cursor-pointer"
                              >
                                Batal
                              </button>
                              <button
                                type="submit"
                                disabled={actionBusy}
                                className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                              >
                                Konfirmasi Tolak Pembayaran
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    )}

                  {/* Preserved Payment & Proof History */}
                  {(detailPayment.histories || []).length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-bold text-[#18251c]">Riwayat Pembayaran &amp; Bukti Sebelumnya</h4>
                      <div className="space-y-1.5">
                        {detailPayment.histories.map((h) => (
                          <div
                            key={h.id}
                            className="p-2.5 rounded-lg border border-[#dce4dd] bg-white flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5">
                              <div className="font-semibold text-[#18251c]">
                                {h.type} {h.payment_method ? `(${h.payment_method})` : ''} —{' '}
                                <span className="text-[#247844]">Rp {Number(h.amount || 0).toLocaleString('id-ID')}</span>
                              </div>
                              <div className="text-[11px] text-[#5d6a61]">{h.note}</div>
                              <div className="text-[10px] text-[#8ca393]">
                                {formatDateTime(h.created_at)}
                                {h.actor?.name ? ` · Admin: ${h.actor.name}` : ''}
                              </div>
                            </div>
                            {h.proof_path && (
                              <button
                                type="button"
                                onClick={() => loadProofBlob(detailPayment.id, h.id, h.proof_file || h.type)}
                                className="px-2.5 py-1 rounded-md border border-[#dce4dd] text-[11px] font-semibold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                              >
                                Lihat Bukti Ini
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* WhatsApp Logs */}
                  {(detailPayment.reservation?.notification_logs || []).length > 0 && (
                    <div className="space-y-1.5">
                      <h4 className="font-bold text-[#18251c]">Log Notifikasi WhatsApp</h4>
                      {detailPayment.reservation.notification_logs.map((log) => (
                        <div
                          key={log.id}
                          className="p-2.5 rounded-lg border border-[#dce4dd] flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-semibold">{log.notification_type}</span> → {log.recipient}
                            <div className="text-[10px] text-[#5d6a61]">
                              {log.error_message || `ID: ${log.provider_message_id || '-'}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#e5f2ea] text-[#247844]">
                              {log.delivery_status}
                            </span>
                            {log.delivery_status === 'FAILED' && (
                              <button
                                type="button"
                                onClick={() => handleRetryWhatsapp(log.id)}
                                disabled={retryingLogId === log.id}
                                className="p-1 text-[#247844] hover:bg-[#e5f2ea] rounded cursor-pointer"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${retryingLogId === log.id ? 'animate-spin' : ''}`} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Zoom Modal */}
      {zoomedProof && proofUrl && (
        <div
          onClick={() => setZoomedProof(false)}
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setZoomedProof(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={proofUrl}
            alt="Zoom Bukti Pembayaran"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[92vh] rounded-xl object-contain shadow-2xl cursor-default"
          />
        </div>
      )}
    </div>
  );
}
