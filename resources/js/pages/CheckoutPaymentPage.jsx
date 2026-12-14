import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  ArrowLeft,
  QrCode,
  Wallet,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Download,
  Loader2,
  Calendar,
  Users,
  ChevronRight,
} from 'lucide-react';
import { PublicService } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { formatDateID } from '../utils/dateHelper';

const VA_STEPS = {
  BCA: [
    'Buka aplikasi BCA Mobile / myBCA, atau kunjungi ATM BCA.',
    'Pilih menu m-Transfer / Transfer > BCA Virtual Account.',
    'Masukkan nomor Virtual Account di atas lalu pastikan nama & nominal sesuai.',
    'Konfirmasi transaksi dengan PIN m-BCA / myBCA Anda.',
  ],
  BNI: [
    'Buka aplikasi BNI Mobile Banking / Wondr by BNI, atau kunjungi ATM BNI.',
    'Pilih menu Transfer > Virtual Account Billing.',
    'Masukkan nomor Virtual Account di atas dan periksa detail tagihan.',
    'Masukkan password transaksi untuk menyelesaikan pembayaran.',
  ],
  BRI: [
    'Buka aplikasi BRImo atau kunjungi ATM BRI.',
    'Pilih menu Pembayaran / BRIVA.',
    'Masukkan nomor BRIVA di atas lalu periksa total tagihan.',
    'Konfirmasi pembayaran dengan PIN BRImo Anda.',
  ],
  PERMATA: [
    'Buka aplikasi PermataMobile X atau menu transfer bank lain (ATM Bersama/Prima).',
    'Pilih menu Pembayaran > Virtual Account.',
    'Masukkan nomor Virtual Account Permata di atas dan konfirmasi nominal.',
    'Selesaikan pembayaran sesuai instruksi aplikasi.',
  ],
  MANDIRI: [
    'Buka aplikasi Livin\' by Mandiri atau kunjungi ATM Mandiri.',
    'Pilih menu Bayar > Multipayment / Penyedia Jasa.',
    'Masukkan Kode Perusahaan (Biller Code) dan Kode Bayar (Bill Key) di atas.',
    'Periksa detail tagihan lalu konfirmasi dengan PIN Livin\' Anda.',
  ],
};

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
}

function formatExpiryReadable(expiryStr) {
  if (!expiryStr) return '-';
  const parsed = new Date(String(expiryStr).replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return String(expiryStr);
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }) + ' WIB';
}

function useCountdown(targetTime) {
  const [remainingText, setRemainingText] = useState('');
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (!targetTime) {
      setRemainingText('');
      setIsExpired(false);
      return undefined;
    }

    const parsed = new Date(String(targetTime).replace(' ', 'T')).getTime();
    if (Number.isNaN(parsed)) {
      setRemainingText('');
      return undefined;
    }

    const tick = () => {
      const diff = Math.max(0, Math.floor((parsed - Date.now()) / 1000));
      if (diff <= 0) {
        setRemainingText('00:00');
        setIsExpired(true);
        return;
      }
      setIsExpired(false);
      const hrs = Math.floor(diff / 3600);
      const mins = Math.floor((diff % 3600) / 60);
      const secs = diff % 60;
      const pad = (n) => String(n).padStart(2, '0');
      setRemainingText(hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`);
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetTime]);

  return { remainingText, isExpired };
}

export default function CheckoutPaymentPage() {
  const { code } = useParams();
  const navigate = useNavigate();

  const [reservation, setReservation] = useState(null);
  const [config, setConfig] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedChannel, setSelectedChannel] = useState('');
  const [charging, setCharging] = useState(false);
  const [chargeError, setChargeError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState('');
  const [switchingMethod, setSwitchingMethod] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  const verifyingRef = useRef(false);

  const loadInitialData = useCallback(async (silent = false) => {
    if (!code) return;
    try {
      if (!silent) setLoading(true);
      const [resCheck, cfgRes, settingsRes] = await Promise.all([
        PublicService.checkReservation(code),
        PublicService.getMidtransConfig(),
        PublicService.getSettings(),
      ]);

      const list = resCheck.data?.data || [];
      const found =
        list.find((r) => String(r.reservation_code).toUpperCase() === String(code).toUpperCase()) ||
        list[0] ||
        null;

      if (!found) {
        setLoadError(`Reservasi dengan kode ${code} tidak ditemukan.`);
        setReservation(null);
      } else {
        setReservation(found);
        setLoadError('');
      }

      if (cfgRes.data?.success) {
        const cfgData = cfgRes.data.data;
        setConfig(cfgData);
        const channels = cfgData?.available_channels || [];
        setSelectedChannel((prev) => {
          if (prev && channels.some((c) => c.id === prev)) return prev;
          const existingChannel = found?.latest_transaction?.payment_instructions?.channel;
          if (existingChannel && channels.some((c) => c.id === existingChannel)) return existingChannel;
          return channels[0]?.id || '';
        });
      }

      if (settingsRes.data?.success) {
        setSettings(settingsRes.data.data);
      }
    } catch {
      if (!silent) {
        setLoadError('Gagal memuat detail pembayaran. Silakan coba refresh halaman.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const verifyPaymentStatus = useCallback(async (silent = false) => {
    if (!code || verifyingRef.current) return null;
    verifyingRef.current = true;
    if (!silent) {
      setVerifying(true);
      setVerifyFeedback('');
    }
    try {
      const res = await PublicService.verifyPayment(code);
      if (res.data?.success && res.data?.data) {
        const updated = res.data.data;
        setReservation(updated);
        const st = updated?.payment?.payment_status;
        if (!silent) {
          if (st === 'PAID') {
            setVerifyFeedback('Pembayaran telah terkonfirmasi lunas.');
          } else if (st === 'PENDING') {
            setVerifyFeedback('Pembayaran masih menunggu penyelesaian dari bank/e-wallet Anda.');
          }
        }
        return updated;
      }
    } catch (err) {
      if (!silent) {
        setVerifyFeedback(err.response?.data?.message || 'Status belum dapat diperbarui saat ini.');
      }
    } finally {
      verifyingRef.current = false;
      if (!silent) setVerifying(false);
    }
    return null;
  }, [code]);

  const { broadcastLocal } = useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired'],
    (eventName, payload) => {
      if (!reservation) return;
      if (payload?.reservation_id !== reservation.id && payload?.reservation_code !== reservation.reservation_code) {
        return;
      }
      loadInitialData(true);
    }
  );

  const reservationId = reservation?.id || null;
  const instructions = reservation?.latest_transaction?.payment_instructions || null;
  const hasInstructions = Boolean(instructions);
  const paymentStatus = reservation?.payment?.payment_status || 'PENDING';
  const resStatus = reservation?.reservation_status || 'MENUNGGU_PEMBAYARAN';

  // Automatic quiet polling every 2s + instant check on tab focus/visibility while awaiting payment
  useEffect(() => {
    if (!reservationId || !hasInstructions) return undefined;
    if (paymentStatus !== 'PENDING' || resStatus !== 'MENUNGGU_PEMBAYARAN') return undefined;

    let cancelled = false;
    let timerId = null;

    const runCheck = async () => {
      const updated = await verifyPaymentStatus(true);
      if (cancelled) return;
      const nextPayStatus = updated?.payment?.payment_status;
      if (nextPayStatus && nextPayStatus !== 'PENDING') {
        broadcastLocal('payment.updated', {
          reservation_id: reservationId,
          reservation_code: code,
          payment_status: nextPayStatus,
        });
        return;
      }
      timerId = setTimeout(runCheck, 2000);
    };

    timerId = setTimeout(runCheck, 2000);

    const handleVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        verifyPaymentStatus(true);
      }
    };

    window.addEventListener('focus', handleVisibleOrFocus);
    document.addEventListener('visibilitychange', handleVisibleOrFocus);

    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('focus', handleVisibleOrFocus);
      document.removeEventListener('visibilitychange', handleVisibleOrFocus);
    };
  }, [reservationId, hasInstructions, paymentStatus, resStatus, code, verifyPaymentStatus, broadcastLocal]);

  const { remainingText, isExpired: countdownReachedZero } = useCountdown(
    instructions?.expiry_time || reservation?.hold_expires_at
  );

  useEffect(() => {
    if (countdownReachedZero && paymentStatus === 'PENDING' && resStatus === 'MENUNGGU_PEMBAYARAN') {
      verifyPaymentStatus(true);
    }
  }, [countdownReachedZero, paymentStatus, resStatus, verifyPaymentStatus]);

  const handlePayNow = async () => {
    if (!selectedChannel || !reservation) return;
    setChargeError('');
    setVerifyFeedback('');
    try {
      setCharging(true);
      const res = await PublicService.chargeMidtrans({
        reservation_code: reservation.reservation_code,
        channel: selectedChannel,
      });
      if (res.data?.success && res.data?.data?.reservation) {
        setReservation(res.data.data.reservation);
        setSwitchingMethod(false);
      } else {
        setChargeError(res.data?.message || 'Gagal membuat transaksi pembayaran.');
      }
    } catch (err) {
      setChargeError(
        err.response?.data?.message || 'Metode pembayaran sedang tidak dapat dihubungi. Silakan coba lagi atau pilih metode lain.'
      );
    } finally {
      setCharging(false);
    }
  };

  const handleCopy = async (text, key) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(String(text));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  const groupedChannels = useMemo(() => {
    const channels = config?.available_channels || [];
    return {
      qris: channels.filter((c) => c.category === 'qris'),
      ewallet: channels.filter((c) => c.category === 'ewallet'),
      va: channels.filter((c) => c.category === 'va'),
    };
  }, [config]);

  const rawWa = String(settings?.whatsapp || '081234567890').replace(/[^0-9]/g, '');
  const waNumber = rawWa.startsWith('0') ? `62${rawWa.slice(1)}` : rawWa;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7f5] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[#247844] animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#5d6a61]">Menyiapkan halaman pembayaran aman...</p>
        </div>
      </div>
    );
  }

  if (loadError || !reservation) {
    return (
      <div className="min-h-screen bg-[#f5f7f5] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-[#dce4dd] bg-white p-6 text-center space-y-4 shadow-xs">
          <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-[#132a1c]">Reservasi Tidak Ditemukan</h1>
            <p className="text-xs text-[#5d6a61]">{loadError || 'Kode reservasi tidak valid.'}</p>
          </div>
          <Link
            to="/cek-reservasi"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1e663a]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Cek Reservasi</span>
          </Link>
        </div>
      </div>
    );
  }

  const pricePerPerson =
    Number(settings?.pricePerPerson) ||
    Math.round(Number(reservation.total_price || 0) / Math.max(1, Number(reservation.participant_count || 1)));

  const isPaid = paymentStatus === 'PAID' || resStatus === 'TERKONFIRMASI' || resStatus === 'SELESAI';
  const isExpired = paymentStatus === 'EXPIRED' || resStatus === 'KADALUARSA';
  const isFailed = ['FAILED', 'CANCELLED'].includes(paymentStatus) || ['GAGAL', 'BATAL'].includes(resStatus);
  const isLateConflict = resStatus === 'PERLU_PENYELESAIAN_ADMIN';
  const isOnsite = reservation.payment?.payment_method === 'ONSITE' || reservation.payment?.payment_method === 'COD';

  const showInstructions = Boolean(instructions) && !switchingMethod && paymentStatus === 'PENDING' && resStatus === 'MENUNGGU_PEMBAYARAN';

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-[#18251c] flex flex-col">
      {/* A. Header Pembayaran */}
      <header className="bg-[#132a1c] text-white border-b border-[#1f3d2b]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/images/logo-sukan.png"
              alt="Sukan River Tubing"
              className="w-11 h-11 rounded-xl object-cover bg-white/10 p-0.5 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight">Pembayaran Reservasi</h1>
              </div>
              <p className="text-xs text-[#b7d6c2]">Sukan River Tubing — Secure Payment</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#d7efe0]">
              <Lock className="w-3.5 h-3.5 text-[#58d68d]" />
              <span>Transaksi Aman &amp; Terverifikasi</span>
            </span>

            <Link
              to={`/cek-reservasi?code=${encodeURIComponent(reservation.reservation_code)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Detail Reservasi</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Status / Payment Method Selection / Payment Instructions */}
          <div className="lg:col-span-7 space-y-5">
            {isPaid ? (
              /* STATUS: PEMBAYARAN BERHASIL */
              <div className="rounded-2xl border border-[#cde5d6] bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-[#e5f2ea] text-[#247844]">
                  <CheckCircle2 className="w-11 h-11" />
                </div>
                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#247844] text-white">
                    LUNAS · TERKONFIRMASI
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#132a1c]">Pembayaran Berhasil!</h2>
                  <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto">
                    Terima kasih, pembayaran Anda telah kami terima dan reservasi Anda sudah terkonfirmasi.
                  </p>
                </div>

                <div className="rounded-xl border border-[#dce4dd] bg-[#f8faf8] p-4 text-left space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Order ID</span>
                    <span className="font-mono font-bold text-[#18251c]">
                      {reservation.latest_transaction?.order_id || reservation.reservation_code}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Metode Pembayaran</span>
                    <span className="font-semibold text-[#18251c]">
                      {instructions?.label || reservation.payment?.payment_type || 'Pembayaran Digital'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Waktu Konfirmasi</span>
                    <span className="font-semibold text-[#18251c]">
                      {reservation.payment?.paid_at
                        ? new Date(reservation.payment.paid_at).toLocaleString('id-ID')
                        : new Date().toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <a
                    href={PublicService.getTicketUrl(reservation.reservation_code)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a] transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh E-Tiket PDF</span>
                  </a>
                  <Link
                    to={`/cek-reservasi?code=${encodeURIComponent(reservation.reservation_code)}`}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#18251c] hover:bg-[#f4f7f4] transition-colors"
                  >
                    <ExternalLink className="w-4 h-4 text-[#247844]" />
                    <span>Lihat Detail Reservasi</span>
                  </Link>
                </div>
              </div>
            ) : isLateConflict ? (
              /* STATUS: KONFLIK BAYAR TERLAMBAT */
              <div className="rounded-2xl border border-amber-200 bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-amber-50 text-amber-600">
                  <AlertTriangle className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-xl font-extrabold text-[#132a1c]">Menunggu Penyesuaian Admin</h2>
                  <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto">
                    Pembayaran masuk setelah batas waktu penahanan slot berakhir dan kuota sesi telah terisi. Admin kami akan segera menghubungi Anda untuk penjadwalan ulang atau pengembalian dana.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <a
                    href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Halo Admin Sukan River Tubing, saya butuh bantuan penyesuaian reservasi ${reservation.reservation_code}.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a]"
                  >
                    <span>Hubungi Admin via WhatsApp</span>
                  </a>
                </div>
              </div>
            ) : isExpired ? (
              /* STATUS: KEDALUWARSA */
              <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-rose-50 text-rose-600">
                  <Clock className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                    KEDALUWARSA
                  </span>
                  <h2 className="text-xl font-extrabold text-[#132a1c]">Batas Waktu Pembayaran Berakhir</h2>
                  <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto">
                    Transaksi tidak diselesaikan sebelum batas waktu penahanan slot berakhir, sehingga slot telah dikembalikan. Silakan buat reservasi baru pada jadwal yang tersedia.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    to="/jadwal"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a]"
                  >
                    <span>Pilih Jadwal Baru</span>
                  </Link>
                  <Link
                    to={`/cek-reservasi?code=${encodeURIComponent(reservation.reservation_code)}`}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#18251c] hover:bg-[#f4f7f4]"
                  >
                    <span>Detail Reservasi</span>
                  </Link>
                </div>
              </div>
            ) : isFailed ? (
              /* STATUS: GAGAL / DIBATALKAN */
              <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-rose-50 text-rose-600">
                  <XCircle className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                    PEMBAYARAN TIDAK BERHASIL
                  </span>
                  <h2 className="text-xl font-extrabold text-[#132a1c]">Transaksi Gagal atau Dibatalkan</h2>
                  <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto">
                    Reservasi ini tidak lagi aktif untuk pembayaran. Anda dapat membuat pemesanan ulang kapan saja.
                  </p>
                </div>
                <Link
                  to="/jadwal"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-5 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a]"
                >
                  <span>Buat Reservasi Baru</span>
                </Link>
              </div>
            ) : isOnsite ? (
              /* STATUS: COD / BAYAR DI LOKASI */
              <div className="rounded-2xl border border-[#dce4dd] bg-white p-6 sm:p-8 shadow-xs space-y-4">
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  BAYAR DI LOKASI (COD)
                </span>
                <h2 className="text-xl font-extrabold text-[#132a1c]">Pembayaran Tunai di Basecamp</h2>
                <p className="text-xs sm:text-sm text-[#5d6a61] leading-relaxed">
                  Reservasi ini menggunakan metode pembayaran di lokasi. Silakan tunjukkan kode reservasi{' '}
                  <strong className="text-[#247844]">{reservation.reservation_code}</strong> kepada petugas kasir saat tiba di Basecamp Sukan River Tubing.
                </p>
                <Link
                  to={`/cek-reservasi?code=${encodeURIComponent(reservation.reservation_code)}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-2.5 px-4 text-xs font-bold text-white hover:bg-[#1e663a]"
                >
                  <span>Kembali ke Detail Reservasi</span>
                </Link>
              </div>
            ) : showInstructions ? (
              /* E. INSTRUKSI PEMBAYARAN CUSTOM PER METODE */
              <div className="rounded-2xl border border-[#dce4dd] bg-white p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#eff3ef]">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#247844]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Menunggu Pembayaran</span>
                    </span>
                    <h2 className="text-lg font-extrabold text-[#132a1c] mt-0.5">{instructions.label}</h2>
                  </div>

                  {remainingText && (
                    <div className="rounded-xl bg-[#f0f7f2] border border-[#cde5d6] px-3.5 py-2 text-right">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5d6a61] block">
                        Sisa Waktu Bayar
                      </span>
                      <span className="text-base font-mono font-extrabold text-[#1e663a] tabular-nums">
                        {remainingText}
                      </span>
                    </div>
                  )}
                </div>

                {/* Method-Specific Instruction Body */}
                {instructions.category === 'qris' || (instructions.category === 'ewallet' && instructions.qr_image_url) ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-5 text-center space-y-3">
                      <p className="text-xs font-semibold text-[#18251c]">
                        Pindai QR Code di bawah menggunakan aplikasi pembayaran Anda
                      </p>
                      {instructions.qr_image_url ? (
                        <div className="inline-block p-3 rounded-2xl bg-white border border-[#dce4dd] shadow-xs">
                          <img
                            src={instructions.qr_image_url}
                            alt={`QR ${instructions.label}`}
                            className="w-52 h-52 object-contain mx-auto"
                          />
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-amber-50 text-xs text-amber-800">
                          QR Code belum tersedia, silakan klik tombol Lanjutkan Pembayaran di bawah.
                        </div>
                      )}
                      <div className="text-xs text-[#5d6a61] space-y-1">
                        <div>
                          Kode Transaksi:{' '}
                          <strong className="font-mono text-[#18251c]">{reservation.latest_transaction?.order_id}</strong>
                        </div>
                        <div>
                          Total Nominal: <strong className="text-[#247844]">{formatRupiah(reservation.total_price)}</strong>
                        </div>
                      </div>
                    </div>

                    {instructions.deeplink_url && (
                      <a
                        href={instructions.deeplink_url}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a] transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Lanjutkan Pembayaran di Aplikasi {instructions.label}</span>
                      </a>
                    )}
                  </div>
                ) : instructions.category === 'ewallet' ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-5 space-y-3">
                      <p className="text-xs text-[#5d6a61] leading-relaxed">
                        Klik tombol di bawah ini untuk membuka aplikasi <strong>{instructions.label}</strong> dan menyelesaikan otorisasi pembayaran sebesar{' '}
                        <strong className="text-[#18251c]">{formatRupiah(reservation.total_price)}</strong>.
                      </p>
                      <div className="text-xs text-[#5d6a61]">
                        Order ID:{' '}
                        <strong className="font-mono text-[#18251c]">{reservation.latest_transaction?.order_id}</strong>
                      </div>
                    </div>

                    {instructions.deeplink_url ? (
                      <a
                        href={instructions.deeplink_url}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a] transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Lanjutkan ke Aplikasi {instructions.label}</span>
                      </a>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                        Tautan aplikasi tidak tersedia pada respons gateway. Anda dapat memilih metode QRIS atau Virtual Account.
                      </div>
                    )}
                  </div>
                ) : (
                  /* Virtual Account / Mandiri Bill */
                  <div className="space-y-4">
                    {instructions.channel === 'mandiri_bill' || (instructions.biller_code && instructions.bill_key) ? (
                      <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-5 space-y-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#5d6a61]">Bank Tujuan</span>
                          <span className="font-bold text-[#132a1c]">Bank Mandiri (Bill Payment)</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="rounded-xl border border-[#dce4dd] bg-white p-3.5 flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-[#5d6a61] block">Kode Perusahaan</span>
                              <span className="font-mono text-base font-extrabold text-[#132a1c]">
                                {instructions.biller_code}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(instructions.biller_code, 'biller')}
                              className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844] hover:bg-[#d2eadb] cursor-pointer"
                              title="Salin Kode Perusahaan"
                            >
                              {copiedKey === 'biller' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </button>
                          </div>

                          <div className="rounded-xl border border-[#dce4dd] bg-white p-3.5 flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[11px] text-[#5d6a61] block">Kode Bayar</span>
                              <span className="font-mono text-base font-extrabold text-[#132a1c]">
                                {instructions.bill_key}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(instructions.bill_key, 'billkey')}
                              className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844] hover:bg-[#d2eadb] cursor-pointer"
                              title="Salin Kode Bayar"
                            >
                              {copiedKey === 'billkey' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-5 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#5d6a61]">Bank Virtual Account</span>
                          <span className="font-bold text-[#132a1c]">{instructions.bank || instructions.label}</span>
                        </div>

                        <div className="rounded-xl border border-[#cde5d6] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <span className="text-[11px] text-[#5d6a61] block">Nomor Virtual Account</span>
                            <span className="font-mono text-lg sm:text-xl font-extrabold tracking-wide text-[#132a1c]">
                              {instructions.va_number || '-'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(instructions.va_number, 'va')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5f2ea] px-3.5 py-2 text-xs font-bold text-[#1e663a] hover:bg-[#d4ebd9] transition-colors cursor-pointer"
                          >
                            {copiedKey === 'va' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedKey === 'va' ? 'Tersalin' : 'Salin Nomor VA'}</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-[#5d6a61]">Nominal Transfer</span>
                          <strong className="text-[#247844]">{formatRupiah(reservation.total_price)}</strong>
                        </div>
                      </div>
                    )}

                    {/* Petunjuk Pembayaran */}
                    <div className="rounded-xl bg-[#f8faf8] border border-[#e3ebe4] p-4 space-y-2">
                      <span className="text-xs font-bold text-[#18251c] block">Petunjuk Pembayaran:</span>
                      <ol className="list-decimal list-inside space-y-1.5 text-xs text-[#5d6a61]">
                        {(VA_STEPS[instructions.bank] || VA_STEPS.BCA).map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5d6a61] pt-1">
                  <span>Batas waktu pembayaran:</span>
                  <strong className="text-[#18251c]">{formatExpiryReadable(instructions.expiry_time)}</strong>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-[#f0f7f2] border border-[#cde5d6] px-3.5 py-2.5 text-xs text-[#1e663a]">
                  <span className="w-2 h-2 rounded-full bg-[#247844] animate-pulse shrink-0" />
                  <span>Status pembayaran diperiksa otomatis setiap 2 detik setelah Anda menyelesaikan pembayaran.</span>
                </div>

                {verifyFeedback && (
                  <div className="p-3 rounded-xl bg-[#f4f7f4] border border-[#dce4dd] text-xs text-[#18251c]">
                    {verifyFeedback}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[#eff3ef]">
                  <button
                    type="button"
                    onClick={() => verifyPaymentStatus(false)}
                    disabled={verifying}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
                    <span>{verifying ? 'Memeriksa Status...' : 'Periksa Status Pembayaran'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChargeError('');
                      setSwitchingMethod(true);
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#5d6a61] hover:bg-[#f4f7f4] transition-colors cursor-pointer"
                  >
                    <span>Ganti Metode</span>
                  </button>
                </div>
              </div>
            ) : (
              /* C & D. PILIHAN METODE PEMBAYARAN CUSTOM + BAYAR SEKARANG */
              <div className="rounded-2xl border border-[#dce4dd] bg-white p-5 sm:p-6 shadow-xs space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#eff3ef]">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#132a1c]">Pilih Metode Pembayaran</h2>
                    <p className="text-xs text-[#5d6a61] mt-0.5">
                      Pilih kanal pembayaran resmi yang tersedia untuk melanjutkan transaksi Anda.
                    </p>
                  </div>
                  {instructions && switchingMethod && (
                    <button
                      type="button"
                      onClick={() => setSwitchingMethod(false)}
                      className="text-xs font-semibold text-[#247844] hover:underline cursor-pointer"
                    >
                      Lihat Instruksi Sebelumnya
                    </button>
                  )}
                </div>

                {!config?.is_configured ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Gateway pembayaran digital belum dikonfigurasi pada server. Silakan hubungi admin atau gunakan metode Bayar di Lokasi.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Group 1: QRIS */}
                    {groupedChannels.qris.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5d6a61]">
                          <QrCode className="w-3.5 h-3.5 text-[#247844]" />
                          <span>QRIS</span>
                        </div>
                        <div className="space-y-2">
                          {groupedChannels.qris.map((ch) => (
                            <ChannelOption
                              key={ch.id}
                              channel={ch}
                              selected={selectedChannel === ch.id}
                              onSelect={() => setSelectedChannel(ch.id)}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Group 2: E-Wallet */}
                    {groupedChannels.ewallet.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5d6a61]">
                          <Wallet className="w-3.5 h-3.5 text-[#247844]" />
                          <span>E-Wallet</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {groupedChannels.ewallet.map((ch) => (
                            <ChannelOption
                              key={ch.id}
                              channel={ch}
                              selected={selectedChannel === ch.id}
                              onSelect={() => setSelectedChannel(ch.id)}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Group 3: Virtual Account */}
                    {groupedChannels.va.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5d6a61]">
                          <Building2 className="w-3.5 h-3.5 text-[#247844]" />
                          <span>Virtual Account Bank</span>
                        </div>
                        <div className="space-y-2">
                          {groupedChannels.va.map((ch) => (
                            <ChannelOption
                              key={ch.id}
                              channel={ch}
                              selected={selectedChannel === ch.id}
                              onSelect={() => setSelectedChannel(ch.id)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {chargeError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {chargeError}
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handlePayNow}
                    disabled={charging || !selectedChannel || !config?.is_configured}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3.5 px-5 text-sm font-bold text-white shadow-xs hover:bg-[#1e663a] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {charging ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Memproses Instruksi Pembayaran...</span>
                      </>
                    ) : (
                      <>
                        <span>Bayar Sekarang · {formatRupiah(reservation.total_price)}</span>
                        <ChevronRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* B. Right Column: Ringkasan Pesanan */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#dce4dd] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#eff3ef]">
                <h2 className="text-sm font-bold text-[#132a1c]">Ringkasan Pesanan</h2>
                <span className="font-mono text-xs font-bold text-[#247844] bg-[#e5f2ea] px-2.5 py-0.5 rounded-md">
                  {reservation.reservation_code}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61]">Nama Pemesan</span>
                  <span className="font-semibold text-[#18251c] text-right">{reservation.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61] flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#247844]" />
                    Tanggal Berangkat
                  </span>
                  <span className="font-semibold text-[#18251c] text-right">
                    {reservation.schedule?.date ? formatDateID(reservation.schedule.date) : '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#247844]" />
                    Jam Keberangkatan
                  </span>
                  <span className="font-semibold text-[#18251c]">
                    {reservation.schedule?.time ? `${String(reservation.schedule.time).slice(0, 5)} WIB` : '-'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#247844]" />
                    Jumlah Peserta
                  </span>
                  <span className="font-semibold text-[#18251c]">{reservation.participant_count} Orang</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61]">Harga per Orang</span>
                  <span className="font-semibold text-[#18251c]">{formatRupiah(pricePerPerson)}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-[#eff3ef] flex items-center justify-between">
                <span className="text-xs font-bold text-[#132a1c]">Total Pembayaran</span>
                <span className="text-xl font-extrabold text-[#247844] tabular-nums">
                  {formatRupiah(reservation.total_price)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#dce4dd] bg-white p-4 text-xs text-[#5d6a61] space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[#132a1c]">
                <ShieldCheck className="w-4 h-4 text-[#247844]" />
                <span>Jaminan Keamanan Pembayaran</span>
              </div>
              <p className="leading-relaxed">
                Status pembayaran diverifikasi otomatis oleh server Sukan River Tubing dan gateway Midtrans. E-tiket tersedia segera setelah pembayaran terkonfirmasi lunas.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function ChannelOption({ channel, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
        selected
          ? 'border-[#247844] bg-[#f0f7f2] ring-1 ring-[#247844]'
          : 'border-[#dce4dd] bg-white hover:border-[#9dc4ac] hover:bg-[#fafcfa]'
      }`}
    >
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-bold text-[#132a1c]">{channel.name}</div>
        <div className="text-[11px] text-[#5d6a61] mt-0.5">{channel.subtitle}</div>
      </div>
      <div
        className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
          selected ? 'border-[#247844]' : 'border-[#c5d1c8]'
        }`}
      >
        {selected && <span className="w-2 h-2 rounded-full bg-[#247844]" />}
      </div>
    </button>
  );
}
