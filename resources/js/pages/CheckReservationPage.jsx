import React, { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Calendar,
  Clock,
  AlertCircle,
  RefreshCw,
  Download,
  CreditCard,
} from 'lucide-react';
import { PublicService } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import ChangeRequestModal from '../components/ChangeRequestModal';

export default function CheckReservationPage() {
  const [searchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';
  const [query, setQuery] = useState(initialCode);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedResForChange, setSelectedResForChange] = useState(null);

  const runSearch = useCallback(async (searchTerm, silent = false) => {
    const clean = (searchTerm || '').trim();
    if (!clean) {
      if (!silent) setErrorMsg('Masukkan kode reservasi atau nomor telepon.');
      return;
    }

    try {
      if (!silent) setLoading(true);
      setErrorMsg('');
      const res = await PublicService.checkReservation(clean);
      if (res.data?.success) {
        const list = res.data.data;
        setResults(list);
        // Automatically check Midtrans gateway status once if landing with a specific reservation code that is still PENDING digital payment
        if (Array.isArray(list) && list.length === 1) {
          const item = list[0];
          const txStatus = item?.latest_transaction?.payment_status || item?.payment?.payment_status;
          const method = item?.latest_transaction?.payment_method || item?.payment?.payment_method;
          if (!silent && txStatus === 'PENDING' && method === 'MIDTRANS' && item?.reservation_code?.toUpperCase() === clean.toUpperCase()) {
            try {
              setVerifyingCode(item.reservation_code);
              const verifiedRes = await PublicService.verifyPayment(item.reservation_code);
              if (verifiedRes.data?.success && verifiedRes.data?.data) {
                setResults([verifiedRes.data.data]);
              }
            } catch {
              // Ignore passive redirect check failure and keep existing result
            } finally {
              setVerifyingCode(null);
            }
          }
        }
      } else if (!silent) {
        setErrorMsg('Data reservasi tidak ditemukan.');
      }
    } catch {
      if (!silent) setErrorMsg('Gagal mencari data reservasi. Silakan periksa kembali input Anda.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) {
      setQuery(initialCode);
      runSearch(initialCode);
    }
  }, [initialCode, runSearch]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired'],
    () => {
      if (query.trim() && results !== null) {
        runSearch(query, true);
      }
    }
  );

  const pendingOnlineCode = React.useMemo(() => {
    if (!Array.isArray(results)) return null;
    const match = results.find((item) => {
      const st = item?.latest_transaction?.payment_status || item?.payment?.payment_status;
      const method = item?.latest_transaction?.payment_method || item?.payment?.payment_method;
      return st === 'PENDING' && method === 'MIDTRANS';
    });
    return match?.reservation_code || null;
  }, [results]);

  useEffect(() => {
    if (!pendingOnlineCode) return undefined;

    let cancelled = false;
    let timerId = null;

    const pollVerify = async () => {
      try {
        await PublicService.verifyPayment(pendingOnlineCode);
        if (!cancelled) {
          await runSearch(query || pendingOnlineCode, true);
        }
      } catch {
        // ignore transient error during background poll
      }
      if (!cancelled) {
        timerId = setTimeout(pollVerify, 3000);
      }
    };

    timerId = setTimeout(pollVerify, 3000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        PublicService.verifyPayment(pendingOnlineCode)
          .then(() => !cancelled && runSearch(query || pendingOnlineCode, true))
          .catch(() => {});
      }
    };

    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pendingOnlineCode, query, runSearch]);

  const handleSearch = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleVerifyPayment = async (code) => {
    try {
      setVerifyingCode(code);
      setErrorMsg('');
      const verifyRes = await PublicService.verifyPayment(code);
      if (verifyRes.data?.success === false && verifyRes.data?.message) {
        setErrorMsg(verifyRes.data.message);
      }
      await runSearch(query || code, true);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Gagal memverifikasi status pembayaran ke server. Silakan coba lagi.');
      await runSearch(query || code, true);
    } finally {
      setVerifyingCode(null);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'TERKONFIRMASI':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#e5f2ea] text-[#247844]">Terkonfirmasi</span>;
      case 'MENUNGGU_PEMBAYARAN':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">Menunggu Pembayaran</span>;
      case 'SELESAI':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">Selesai Tubing</span>;
      case 'KADALUARSA':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">Kedaluwarsa</span>;
      case 'GAGAL':
      case 'BATAL':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-[#e40014]">{status === 'GAGAL' ? 'Gagal' : 'Dibatalkan'}</span>;
      case 'PERLU_PENYELESAIAN_ADMIN':
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">Menunggu Penyesuaian Admin</span>;
      default:
        return <span className="px-3 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-800">{status}</span>;
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="text-center max-w-xl mx-auto space-y-2">
        <span className="text-xs font-bold tracking-wider uppercase text-[#247844]">Cek Tiket & Status</span>
        <h1 className="text-3xl font-extrabold text-[#18251c]">Lacak Reservasi Anda</h1>
        <p className="text-sm text-[#5d6a61]">
          Cari berdasarkan Kode Reservasi (contoh: SRT-261208-001) atau nomor WhatsApp yang Anda gunakan saat pemesanan.
        </p>
      </div>

      <form onSubmit={handleSearch} className="max-w-xl mx-auto">
        <div className="relative flex items-center">
          <Search className="absolute left-4 w-5 h-5 text-[#5d6a61]" />
          <input
            type="text"
            placeholder="Masukkan Kode Reservasi atau No. WhatsApp..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-2xl border-2 border-[#dce4dd] bg-white pl-12 pr-32 py-3.5 text-sm text-[#18251c] shadow-xs focus:outline-none focus:border-[#247844] transition-all"
          />
          <button
            type="submit"
            disabled={loading}
            className="absolute right-2 rounded-xl bg-[#247844] px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#1e663a] transition-all disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Mencari...' : 'Cari Data'}
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="max-w-xl mx-auto p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-[#e40014] text-center">
          {errorMsg}
        </div>
      )}

      {results !== null && (
        <div className="space-y-6">
          {results.length === 0 ? (
            <div className="rounded-2xl border border-[#dce4dd] bg-white p-8 text-center space-y-2">
              <AlertCircle className="w-8 h-8 text-[#5d6a61] mx-auto" />
              <h3 className="text-base font-bold text-[#18251c]">Tidak Ada Data Ditemukan</h3>
              <p className="text-xs text-[#5d6a61]">
                Pastikan kode reservasi atau nomor telepon yang Anda ketikkan sudah benar.
              </p>
            </div>
          ) : (
            results.map((res) => {
              const paymentStatus = res.latest_transaction?.payment_status || res.payment?.payment_status;
              const isPaid = paymentStatus === 'PAID';
              const isPendingOnline = paymentStatus === 'PENDING' && res.latest_transaction?.snap_token;

              return (
                <div key={res.id} className="rounded-2xl border border-[#dce4dd] bg-white p-6 shadow-sm space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#dce4dd]">
                    <div>
                      <span className="text-xs text-[#5d6a61]">Kode Reservasi:</span>
                      <h3 className="text-lg font-mono font-bold text-[#247844]">{res.reservation_code}</h3>
                      <p className="text-xs text-[#5d6a61]">Dipesan pada {new Date(res.created_at).toLocaleDateString('id-ID')}</p>
                    </div>
                    <div>{getStatusBadge(res.reservation_status)}</div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                    <div className="p-3 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                      <span className="text-[#5d6a61] block mb-1">Data Rombongan:</span>
                      <p className="font-bold text-sm text-[#18251c]">{res.name}</p>
                      <p className="text-[#5d6a61]">{res.phone}</p>
                      <p className="text-[#247844] font-semibold mt-1">{res.participant_count} Orang Peserta</p>
                    </div>

                    <div className="p-3 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                      <span className="text-[#5d6a61] block mb-1">Jadwal Keberangkatan:</span>
                      <p className="font-bold text-sm text-[#18251c] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#247844]" />
                        {res.schedule?.date || '-'}
                      </p>
                      <p className="font-semibold text-[#18251c] flex items-center gap-1.5 mt-1">
                        <Clock className="w-3.5 h-3.5 text-[#247844]" />
                        {String(res.schedule?.time || '').slice(0, 5)} WIB
                      </p>
                    </div>

                    <div className="p-3 bg-[#fcfefc] rounded-xl border border-[#dce4dd]">
                      <span className="text-[#5d6a61] block mb-1">Status Pengelompokan:</span>
                      <span className="font-bold text-xs text-[#21432e] inline-block px-2.5 py-1 rounded-lg bg-[#e5f2ea] mt-1">
                        {res.grouping_status}
                      </span>
                      {res.group_member?.group && (
                        <p className="text-[11px] text-[#5d6a61] mt-1">
                          Grup ID: <strong>{res.group_member.group.group_code}</strong>
                        </p>
                      )}
                    </div>
                  </div>

                  {res.payment && (
                    <div className="p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                      <div>
                        <span className="text-xs text-[#5d6a61]">
                          Rincian Biaya ({res.latest_transaction?.order_id || res.payment.order_id || '-'}):
                        </span>
                        <div className="text-base font-bold text-[#18251c]">
                          Total Rp {Number(res.payment.total_amount).toLocaleString('id-ID')}
                        </div>
                        <div className="text-xs text-[#5d6a61]">
                          Dibayar: Rp {Number(res.payment.amount_paid).toLocaleString('id-ID')} | Sisa: Rp {Number(res.payment.remaining_amount).toLocaleString('id-ID')}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                          isPaid
                            ? 'bg-[#e5f2ea] text-[#247844]'
                            : ['FAILED', 'CANCELLED', 'EXPIRED'].includes(paymentStatus)
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {isPaid ? 'LUNAS' : paymentStatus === 'PENDING' ? 'Menunggu Pembayaran' : 'Belum Lunas'}
                        </span>

                        {isPaid && (
                          <a
                            href={PublicService.getTicketUrl(res.reservation_code)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#247844] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e663a]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh E-Tiket</span>
                          </a>
                        )}

                        {isPendingOnline && (
                          <>
                            <Link
                              to={`/pembayaran/${encodeURIComponent(res.reservation_code)}`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#247844] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1e663a]"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Bayar Sekarang</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleVerifyPayment(res.reservation_code)}
                              disabled={verifyingCode === res.reservation_code}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#247844] px-3 py-1.5 text-xs font-bold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${verifyingCode === res.reservation_code ? 'animate-spin' : ''}`} />
                              <span>Cek Status</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {Array.isArray(res.change_requests) && res.change_requests.length > 0 && (
                    <div className="p-4 bg-[#fcfefc] rounded-xl border border-[#dce4dd] space-y-2.5">
                      <span className="text-xs font-bold text-[#18251c] block">Riwayat Permohonan Perubahan:</span>
                      <div className="space-y-2">
                        {res.change_requests.map((cr) => (
                          <div key={cr.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-[#dce4dd] text-xs">
                            <div className="space-y-0.5">
                              <span className="font-bold text-[#18251c]">
                                {cr.type === 'RESCHEDULE' ? 'Pindah Jadwal' : cr.type === 'CHANGE_PARTICIPANTS' ? 'Ubah Jumlah Peserta' : 'Pembatalan'}
                              </span>
                              <p className="text-[#5d6a61]">{cr.requested_change}</p>
                              {cr.admin_note && (
                                <p className="text-[11px] text-[#21432e] font-medium">Catatan Admin: {cr.admin_note}</p>
                              )}
                            </div>
                            <span className={`self-start sm:self-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                              cr.status === 'APPROVED'
                                ? 'bg-[#e5f2ea] text-[#247844]'
                                : cr.status === 'REJECTED'
                                ? 'bg-red-100 text-[#e40014]'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {cr.status === 'APPROVED' ? 'Disetujui' : cr.status === 'REJECTED' ? 'Ditolak' : 'Menunggu Tinjauan'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-2 border-t border-[#dce4dd]">
                    <button
                      onClick={() => setSelectedResForChange(res)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#247844] hover:text-[#1e663a] hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Ajukan Perubahan Jadwal / Peserta</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <ChangeRequestModal
        isOpen={!!selectedResForChange}
        onClose={() => setSelectedResForChange(null)}
        reservation={selectedResForChange}
        onSubmitted={() => {
          if (query.trim()) runSearch(query, true);
        }}
      />
    </div>
  );
}
