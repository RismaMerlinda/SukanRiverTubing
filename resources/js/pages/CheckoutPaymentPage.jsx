import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  ArrowLeft,
  QrCode,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Copy,
  Check,
  Upload,
  Image as ImageIcon,
  Download,
  ExternalLink,
  Loader2,
  Calendar,
  Users,
  Banknote,
  FileCheck2,
} from 'lucide-react';
import { PublicService } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';
import { formatDateID } from '../utils/dateHelper';

function QrisLogo() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#dce4dd] bg-white px-2.5 py-1 text-xs font-black tracking-wider text-[#18251c] shadow-2xs">
      <QrCode className="w-3.5 h-3.5 text-[#247844]" />
      <span>QRIS</span>
    </span>
  );
}

function BcaLogo() {
  return (
    <span className="inline-flex items-center rounded-md bg-[#00529B] px-2.5 py-1 text-xs font-black tracking-wider text-white shadow-2xs">
      BCA
    </span>
  );
}

function formatRupiah(amount) {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CheckoutPaymentPage() {
  const { code } = useParams();

  const [reservation, setReservation] = useState(null);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedMethod, setSelectedMethod] = useState('QRIS');
  const [switchingMethod, setSwitchingMethod] = useState(false);

  // Proof upload state
  const [proofFile, setProofFile] = useState(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSuccess, setUploadSuccess] = useState('');
  const [copiedAccount, setCopiedAccount] = useState(false);

  const fileInputRef = useRef(null);

  const loadData = useCallback(async (silent = false) => {
    if (!code) return;
    try {
      if (!silent) setLoading(true);
      const [resCheck, cfgRes, settingsRes] = await Promise.all([
        PublicService.checkReservation(code),
        PublicService.getPaymentConfig(),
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
        const existingMethod = String(found.payment?.payment_method || '').toUpperCase();
        if (existingMethod === 'QRIS' || existingMethod === 'BCA_TRANSFER') {
          setSelectedMethod(existingMethod);
        }
      }

      if (cfgRes.data?.success) {
        setPaymentConfig(cfgRes.data.data);
      }
      if (settingsRes.data?.success) {
        setSettings(settingsRes.data.data);
      }
    } catch {
      if (!silent) {
        setLoadError('Gagal memuat halaman pembayaran. Silakan muat ulang halaman.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Revoke preview object URL on cleanup
  useEffect(() => {
    return () => {
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
      }
    };
  }, [proofPreviewUrl]);

  useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired'],
    (eventName, payload) => {
      if (!reservation) return;
      if (payload?.reservation_id !== reservation.id && payload?.reservation_code !== reservation.reservation_code) {
        return;
      }
      loadData(true);
    }
  );

  const methodsById = useMemo(() => {
    const map = {};
    (paymentConfig?.methods || []).forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [paymentConfig]);

  const qrisCfg = methodsById.QRIS || {
    id: 'QRIS',
    name: 'QRIS',
    image_url: '/images/payment/qris-placeholder.png',
    merchant_name: 'SUKAN RIVER TUBING',
    is_placeholder: true,
  };

  const bcaCfg = methodsById.BCA_TRANSFER || {
    id: 'BCA_TRANSFER',
    name: 'Transfer Bank BCA',
    bank_name: 'Bank Central Asia',
    account_number: '1234567890',
    account_holder: 'SUKAN RIVER TUBING',
    is_placeholder: true,
  };

  const handleSelectMethod = async (methodId) => {
    setSelectedMethod(methodId);
    setUploadError('');
    if (!reservation) return;
    const payStatus = reservation.payment?.payment_status;
    if (['PAID', 'WAITING_VERIFICATION'].includes(payStatus)) return;
    try {
      const res = await PublicService.selectPaymentMethod({
        reservation_code: reservation.reservation_code,
        payment_method: methodId,
      });
      if (res.data?.success && res.data?.data) {
        setReservation(res.data.data);
      }
    } catch {
      // Keep local selection cleanly; backend will also validate & persist on proof upload
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    setUploadError('');
    setUploadSuccess('');

    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp'];

    if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
      setUploadError('Format file tidak didukung. Gunakan gambar JPG, JPEG, PNG, atau WEBP.');
      e.target.value = '';
      return;
    }

    const maxBytes = 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError('Ukuran file melebihi batas maksimal 5 MB. Pilih gambar dengan ukuran lebih kecil.');
      e.target.value = '';
      return;
    }

    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }

    setProofFile(file);
    setProofPreviewUrl(URL.createObjectURL(file));
  };

  const handleClearFile = () => {
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
    }
    setProofFile(null);
    setProofPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!reservation) return;
    setUploadError('');
    setUploadSuccess('');

    if (!proofFile) {
      setUploadError('Silakan pilih gambar bukti pembayaran terlebih dahulu.');
      return;
    }

    try {
      setUploading(true);
      const fd = new FormData();
      fd.append('reservation_code', reservation.reservation_code);
      fd.append('payment_method', selectedMethod);
      fd.append('proof_image', proofFile);

      const res = await PublicService.uploadPaymentProof(fd);
      if (res.data?.success && res.data?.data) {
        setReservation(res.data.data);
        setSwitchingMethod(false);
        handleClearFile();
        setUploadSuccess(
          res.data?.message || 'Bukti pembayaran berhasil dikirim dan sedang diperiksa oleh admin.'
        );
      } else {
        setUploadError(res.data?.message || 'Gagal mengunggah bukti pembayaran.');
      }
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      const firstErr = apiErrors ? Object.values(apiErrors).flat()[0] : null;
      setUploadError(
        firstErr || err.response?.data?.message || 'Terjadi kesalahan saat mengunggah bukti pembayaran.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleCopyAccount = async () => {
    if (!bcaCfg.account_number) return;
    try {
      await navigator.clipboard.writeText(String(bcaCfg.account_number));
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  const rawWa = String(settings?.whatsapp || '081234567890').replace(/[^0-9]/g, '');
  const waNumber = rawWa.startsWith('0') ? `62${rawWa.slice(1)}` : rawWa;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7f5] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-8 h-8 text-[#247844] animate-spin mx-auto" />
          <p className="text-sm font-medium text-[#5d6a61]">Memuat halaman pembayaran aman...</p>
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

  const payment = reservation.payment;
  const paymentStatus = String(payment?.payment_status || 'PENDING').toUpperCase();
  const resStatus = String(reservation.reservation_status || 'MENUNGGU_PEMBAYARAN').toUpperCase();
  const payMethod = String(payment?.payment_method || '').toUpperCase();

  const isPaid = paymentStatus === 'PAID' || resStatus === 'TERKONFIRMASI' || resStatus === 'SELESAI';
  const isWaitingVerification = !isPaid && paymentStatus === 'WAITING_VERIFICATION';
  const isRejected = !isPaid && paymentStatus === 'REJECTED';
  const isExpired = paymentStatus === 'EXPIRED' || resStatus === 'KADALUARSA';
  const isCancelled = ['FAILED', 'CANCELLED'].includes(paymentStatus) || ['GAGAL', 'BATAL'].includes(resStatus);
  const isOnsite = payMethod === 'ONSITE' || payMethod === 'COD';

  const statusBadge = (() => {
    if (isPaid) return { label: 'LUNAS / TERKONFIRMASI', cls: 'bg-[#e5f2ea] text-[#1e663a] border-[#cde5d6]' };
    if (isWaitingVerification) return { label: 'MENUNGGU VERIFIKASI', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
    if (isRejected) return { label: 'PEMBAYARAN DITOLAK', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (isExpired) return { label: 'KADALUARSA', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    if (isCancelled) return { label: 'DIBATALKAN', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
    return { label: 'BELUM BAYAR', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  })();

  const showMethodAndUpload = !isPaid && !isExpired && !isCancelled && !isOnsite && (!isWaitingVerification || switchingMethod);

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-[#18251c] flex flex-col">
      {/* A. Header Pembayaran */}
      <header className="bg-[#132a1c] text-white border-b border-[#1f3d2b]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/images/logo-sukan.png"
              alt="Sukan River Tubing"
              className="w-11 h-11 rounded-xl object-contain bg-white/10 p-0.5 shrink-0"
            />
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight">Pembayaran Reservasi</h1>
              <p className="text-xs text-[#b7d6c2]">Sukan River Tubing — Secure Payment</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#d7efe0] whitespace-nowrap">
              <Lock className="w-3.5 h-3.5 text-[#58d68d] shrink-0" />
              <span>Verifikasi Manual</span>
            </span>

            <Link
              to={`/cek-reservasi?code=${encodeURIComponent(reservation.reservation_code)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Kembali</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Status / Method Selection / Payment Instructions & Upload */}
          <div className="lg:col-span-7 space-y-5">
            {isPaid ? (
              <div className="rounded-2xl border border-[#cde5d6] bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-[#e5f2ea] text-[#247844]">
                  <CheckCircle2 className="w-11 h-11" />
                </div>
                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-[#247844] text-white">
                    LUNAS · TERKONFIRMASI
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#132a1c]">Pembayaran Berhasil Diverifikasi!</h2>
                  <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto">
                    Terima kasih. Pembayaran Anda telah diverifikasi oleh admin dan e-tiket Sukan River Tubing siap diunduh.
                  </p>
                </div>

                <div className="rounded-xl border border-[#dce4dd] bg-[#f8faf8] p-4 text-left space-y-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Kode Reservasi</span>
                    <span className="font-mono font-bold text-[#247844]">{reservation.reservation_code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Metode Pembayaran</span>
                    <span className="font-semibold text-[#18251c]">
                      {payMethod === 'QRIS' ? 'QRIS' : payMethod === 'BCA_TRANSFER' ? 'Transfer Bank BCA' : payMethod === 'ONSITE' ? 'Bayar di Lokasi' : payMethod}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Total Dibayar</span>
                    <span className="font-bold text-[#247844]">{formatRupiah(payment?.total_amount ?? reservation.total_price)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#5d6a61]">Waktu Verifikasi</span>
                    <span className="font-semibold text-[#18251c]">
                      {payment?.verified_at
                        ? new Date(payment.verified_at).toLocaleString('id-ID')
                        : payment?.paid_at
                        ? new Date(payment.paid_at).toLocaleString('id-ID')
                        : '-'}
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
                    <span>Detail Reservasi</span>
                  </Link>
                </div>
              </div>
            ) : isExpired ? (
              <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-rose-50 text-rose-600">
                  <Clock className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                    KADALUARSA
                  </span>
                  <h2 className="text-xl font-extrabold text-[#132a1c]">Batas Waktu Pembayaran Berakhir</h2>
                  <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto">
                    Bukti pembayaran tidak diunggah sebelum batas waktu penahanan slot berakhir. Silakan buat reservasi baru pada jadwal yang tersedia.
                  </p>
                </div>
                <Link
                  to="/jadwal"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-5 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a]"
                >
                  <span>Pilih Jadwal Baru</span>
                </Link>
              </div>
            ) : isCancelled ? (
              <div className="rounded-2xl border border-rose-200 bg-white p-6 sm:p-8 shadow-xs text-center space-y-5">
                <div className="inline-flex p-3.5 rounded-full bg-rose-50 text-rose-600">
                  <XCircle className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-xl font-extrabold text-[#132a1c]">Reservasi Dibatalkan</h2>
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
              <div className="rounded-2xl border border-[#dce4dd] bg-white p-6 sm:p-8 shadow-xs space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  <Banknote className="w-3.5 h-3.5" />
                  <span>BAYAR DI LOKASI (COD)</span>
                </div>
                <h2 className="text-xl font-extrabold text-[#132a1c]">Pembayaran Tunai di Basecamp</h2>
                <p className="text-xs sm:text-sm text-[#5d6a61] leading-relaxed">
                  Reservasi ini menggunakan metode Bayar di Lokasi. Silakan tunjukkan kode reservasi{' '}
                  <strong className="text-[#247844]">{reservation.reservation_code}</strong> kepada petugas kasir saat tiba di Basecamp Sukan River Tubing.
                </p>
                <Link
                  to={`/cek-reservasi?code=${encodeURIComponent(reservation.reservation_code)}`}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-2.5 px-4 text-xs font-bold text-white hover:bg-[#1e663a]"
                >
                  <span>Kembali ke Detail Reservasi</span>
                </Link>
              </div>
            ) : (
              <>
                {/* Status Banner when WAITING_VERIFICATION */}
                {isWaitingVerification && (
                  <div className="rounded-2xl border border-sky-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-xl bg-sky-50 text-sky-700 shrink-0">
                          <FileCheck2 className="w-6 h-6" />
                        </div>
                        <div>
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 mb-1">
                            MENUNGGU VERIFIKASI
                          </span>
                          <h2 className="text-base sm:text-lg font-extrabold text-[#132a1c]">
                            Bukti Pembayaran Berhasil Dikirim
                          </h2>
                          <p className="text-xs sm:text-sm text-[#5d6a61] mt-1 leading-relaxed">
                            Bukti pembayaran Anda telah tersimpan dan sedang diperiksa oleh admin. Status akan diperbarui otomatis setelah diverifikasi.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#dce4dd] bg-[#f8faf8] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[#5d6a61] block">Metode Pembayaran</span>
                        <span className="font-bold text-[#18251c]">
                          {payMethod === 'QRIS' ? 'QRIS' : payMethod === 'BCA_TRANSFER' ? 'Transfer Bank BCA' : payMethod}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#5d6a61] block">Waktu Upload</span>
                        <span className="font-semibold text-[#18251c]">
                          {payment?.uploaded_at ? new Date(payment.uploaded_at).toLocaleString('id-ID') : '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#5d6a61] block">Nama File</span>
                        <span className="font-mono text-[#18251c] break-all">{payment?.proof_file || '-'}</span>
                      </div>
                      <div>
                        <span className="text-[#5d6a61] block">Nominal Tagihan</span>
                        <span className="font-bold text-[#247844]">{formatRupiah(payment?.total_amount ?? reservation.total_price)}</span>
                      </div>
                    </div>

                    {payment?.customer_proof_url && (
                      <div className="rounded-xl border border-[#dce4dd] bg-[#fcfefc] p-3 text-center space-y-2">
                        <span className="text-[11px] font-semibold text-[#5d6a61] block">
                          Pratinjau Bukti Pembayaran Terkirim
                        </span>
                        <img
                          src={payment.customer_proof_url}
                          alt="Bukti pembayaran terkirim"
                          className="max-h-72 mx-auto rounded-lg border border-[#dce4dd] object-contain bg-white"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#eff3ef]">
                      <a
                        href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Halo Admin Sukan River Tubing, saya sudah mengunggah bukti pembayaran untuk reservasi ${reservation.reservation_code}.`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#247844] hover:underline"
                      >
                        Konfirmasi ke WhatsApp Admin →
                      </a>
                      <button
                        type="button"
                        onClick={() => setSwitchingMethod((prev) => !prev)}
                        className="text-xs font-semibold text-[#5d6a61] hover:text-[#18251c] cursor-pointer"
                      >
                        {switchingMethod ? 'Tutup Form Unggah Ulang' : 'Unggah Ulang Bukti Baru'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Banner when REJECTED */}
                {isRejected && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5 shadow-xs space-y-2.5">
                    <div className="flex items-start gap-3">
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                          PEMBAYARAN DITOLAK
                        </span>
                        <h3 className="text-sm font-extrabold text-rose-950">
                          Bukti Pembayaran Perlu Diperbarui
                        </h3>
                        <p className="text-xs text-rose-900 leading-relaxed">
                          <strong>Alasan penolakan admin:</strong> {payment?.rejection_reason || 'Bukti transfer tidak sesuai atau tidak terbaca.'}
                        </p>
                        <p className="text-xs text-rose-800">
                          Silakan unggah ulang bukti pembayaran yang benar menggunakan formulir di bawah ini.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Upload success message */}
                {uploadSuccess && (
                  <div className="rounded-xl border border-[#cde5d6] bg-[#e5f2ea] px-4 py-3 text-xs font-semibold text-[#1e663a] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{uploadSuccess}</span>
                  </div>
                )}

                {/* C & D & E. Method Selector + Payment Instructions + Proof Upload */}
                {showMethodAndUpload && (
                  <div className="rounded-2xl border border-[#dce4dd] bg-white p-5 sm:p-6 shadow-xs space-y-6">
                    <div>
                      <h2 className="text-base sm:text-lg font-extrabold text-[#132a1c]">
                        Pilih Metode Pembayaran
                      </h2>
                      <p className="text-xs text-[#5d6a61] mt-0.5">
                        Pilih pembayaran via QRIS atau transfer rekening Bank BCA, lalu unggah bukti pembayaran Anda.
                      </p>
                    </div>

                    {/* 2 Method Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleSelectMethod('QRIS')}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                          selectedMethod === 'QRIS'
                            ? 'border-[#247844] bg-[#f0f7f2] ring-1 ring-[#247844]'
                            : 'border-[#dce4dd] bg-white hover:bg-[#fafcfa]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <QrisLogo />
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              selectedMethod === 'QRIS' ? 'border-[#247844]' : 'border-[#c5d1c8]'
                            }`}
                          >
                            {selectedMethod === 'QRIS' && <span className="w-2 h-2 rounded-full bg-[#247844]" />}
                          </span>
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[#132a1c]">QRIS</div>
                          <div className="text-[11px] text-[#5d6a61] mt-0.5">Scan QRIS &amp; unggah bukti bayar</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectMethod('BCA_TRANSFER')}
                        className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                          selectedMethod === 'BCA_TRANSFER'
                            ? 'border-[#247844] bg-[#f0f7f2] ring-1 ring-[#247844]'
                            : 'border-[#dce4dd] bg-white hover:bg-[#fafcfa]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <BcaLogo />
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              selectedMethod === 'BCA_TRANSFER' ? 'border-[#247844]' : 'border-[#c5d1c8]'
                            }`}
                          >
                            {selectedMethod === 'BCA_TRANSFER' && <span className="w-2 h-2 rounded-full bg-[#247844]" />}
                          </span>
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[#132a1c]">Transfer Bank BCA</div>
                          <div className="text-[11px] text-[#5d6a61] mt-0.5">Transfer manual ke rekening BCA</div>
                        </div>
                      </button>
                    </div>

                    {/* Instructions for Selected Method */}
                    {selectedMethod === 'QRIS' ? (
                      <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef2ee] pb-3">
                          <div className="flex items-center gap-2.5">
                            <QrisLogo />
                            <div>
                              <span className="text-xs text-[#5d6a61] block">Nama Penerima</span>
                              <span className="text-sm font-extrabold text-[#132a1c]">{qrisCfg.merchant_name}</span>
                            </div>
                          </div>
                          {qrisCfg.is_placeholder && (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              CONTOH / PLACEHOLDER
                            </span>
                          )}
                        </div>

                        {qrisCfg.is_placeholder && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                            <strong>Perhatian:</strong> Gambar QRIS berikut masih berupa <strong>CONTOH (placeholder)</strong> dan bukan QRIS transaksi resmi.
                          </div>
                        )}

                        <div className="flex flex-col items-center text-center space-y-3 py-1">
                          <div className="p-3 rounded-2xl bg-white border border-[#dce4dd] shadow-xs">
                            <img
                              src={qrisCfg.image_url}
                              alt="QRIS Sukan River Tubing"
                              className="w-64 sm:w-72 h-auto max-w-full rounded-lg object-contain mx-auto"
                            />
                          </div>
                          <div>
                            <span className="text-xs text-[#5d6a61] block">Nominal Pembayaran (Wajib Sesuai Tagihan)</span>
                            <span className="text-2xl font-extrabold text-[#247844] tabular-nums">
                              {formatRupiah(payment?.total_amount ?? reservation.total_price)}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-xl bg-white border border-[#e3ebe4] p-4 space-y-1.5 text-xs text-[#5d6a61]">
                          <span className="font-bold text-[#18251c] block">Petunjuk Pembayaran QRIS:</span>
                          <ol className="list-decimal list-inside space-y-1">
                            <li>Buka aplikasi e-wallet atau mobile banking Anda yang mendukung QRIS.</li>
                            <li>Pindai gambar QRIS di atas dan periksa nama penerima <strong>{qrisCfg.merchant_name}</strong>.</li>
                            <li>Masukkan nominal tepat sebesar <strong>{formatRupiah(payment?.total_amount ?? reservation.total_price)}</strong> lalu selesaikan pembayaran.</li>
                            <li>Simpan tangkapan layar bukti transaksi berhasil, lalu unggah pada formulir di bawah ini.</li>
                          </ol>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef2ee] pb-3">
                          <div className="flex items-center gap-2.5">
                            <BcaLogo />
                            <div>
                              <span className="text-xs text-[#5d6a61] block">Transfer Bank</span>
                              <span className="text-sm font-extrabold text-[#132a1c]">{bcaCfg.bank_name}</span>
                            </div>
                          </div>
                          {bcaCfg.is_placeholder && (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              DATA CONTOH
                            </span>
                          )}
                        </div>

                        {bcaCfg.is_placeholder && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                            <strong>Keterangan:</strong> Nomor rekening dan nama pemilik berikut masih berupa <strong>CONTOH</strong> (bukan informasi rekening resmi).
                          </div>
                        )}

                        <div className="rounded-xl border border-[#cde5d6] bg-white p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <span className="text-[11px] text-[#5d6a61] block">
                                Nomor Rekening BCA {bcaCfg.is_placeholder ? '(CONTOH)' : ''}
                              </span>
                              <span className="font-mono text-xl font-extrabold tracking-wide text-[#132a1c]">
                                {bcaCfg.account_number}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={handleCopyAccount}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e5f2ea] px-3.5 py-2 text-xs font-bold text-[#1e663a] hover:bg-[#d4ebd9] transition-colors cursor-pointer"
                            >
                              {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedAccount ? 'Tersalin' : 'Salin Nomor Rekening'}</span>
                            </button>
                          </div>

                          <div className="pt-2 border-t border-[#eff3ef] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-[#5d6a61] block">Nama Pemilik Rekening</span>
                              <span className="font-bold text-[#18251c]">
                                {bcaCfg.account_holder} {bcaCfg.is_placeholder ? '(CONTOH)' : ''}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#5d6a61] block">Nominal Transfer</span>
                              <span className="text-base font-extrabold text-[#247844]">
                                {formatRupiah(payment?.total_amount ?? reservation.total_price)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl bg-white border border-[#e3ebe4] p-4 space-y-1.5 text-xs text-[#5d6a61]">
                          <span className="font-bold text-[#18251c] block">Instruksi Pembayaran Transfer BCA:</span>
                          <ol className="list-decimal list-inside space-y-1">
                            <li>Buka aplikasi BCA Mobile / myBCA / ATM BCA atau layanan transfer antarbank.</li>
                            <li>Masukkan nomor rekening tujuan <strong>{bcaCfg.account_number}</strong> a.n. <strong>{bcaCfg.account_holder}</strong>.</li>
                            <li>Masukkan nominal transfer tepat sebesar <strong>{formatRupiah(payment?.total_amount ?? reservation.total_price)}</strong>.</li>
                            <li>Simpan struk atau screenshot bukti transfer, lalu unggah di bawah ini untuk diverifikasi admin.</li>
                          </ol>
                        </div>
                      </div>
                    )}

                    {/* E. Form Upload Bukti Pembayaran */}
                    <form onSubmit={handleUploadSubmit} className="rounded-2xl border border-[#dce4dd] bg-[#f8faf8] p-5 space-y-4">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#132a1c]">Upload Bukti Pembayaran</h3>
                        <p className="text-xs text-[#5d6a61] mt-0.5">
                          Format yang didukung: <strong>JPG, JPEG, PNG, WEBP</strong> · Ukuran maksimal <strong>5 MB</strong>.
                        </p>
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        onChange={handleFileSelect}
                        className="hidden"
                        id="proof-file-input"
                      />

                      {!proofPreviewUrl ? (
                        <div className="rounded-xl border-2 border-dashed border-[#c7d6cb] bg-white p-6 text-center space-y-3">
                          <div className="w-11 h-11 rounded-full bg-[#e5f2ea] text-[#247844] flex items-center justify-center mx-auto">
                            <ImageIcon className="w-5 h-5" />
                          </div>
                          <div className="text-xs text-[#5d6a61]">
                            Pilih foto struk ATM atau screenshot m-banking/e-wallet sebagai bukti pembayaran.
                          </div>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-2 rounded-xl border border-[#247844] bg-white px-4 py-2 text-xs font-bold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>Pilih Gambar</span>
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-xl border border-[#dce4dd] bg-white p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <span className="font-bold text-[#18251c] block truncate">{proofFile?.name}</span>
                              <span className="text-[#5d6a61]">{formatFileSize(proofFile?.size)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="px-3 py-1.5 rounded-lg border border-[#dce4dd] text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer shrink-0"
                            >
                              Ganti Gambar
                            </button>
                          </div>
                          <img
                            src={proofPreviewUrl}
                            alt="Preview bukti pembayaran"
                            className="max-h-72 mx-auto rounded-lg border border-[#dce4dd] object-contain bg-[#fcfefc]"
                          />
                        </div>
                      )}

                      {uploadError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                          {uploadError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={uploading || !proofFile}
                        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3.5 px-5 text-sm font-bold text-white shadow-xs hover:bg-[#1e663a] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {uploading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Mengirim Bukti Pembayaran...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4" />
                            <span>{isRejected ? 'Kirim Ulang Bukti Pembayaran' : 'Kirim Bukti Pembayaran'}</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}
          </div>

          {/* B. Right Column: Ringkasan Pesanan */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#dce4dd] bg-white p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#eff3ef]">
                <h2 className="text-sm font-bold text-[#132a1c]">Ringkasan Pesanan</h2>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge.cls}`}>
                  {statusBadge.label}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61]">Kode Reservasi</span>
                  <span className="font-mono font-bold text-[#247844]">{reservation.reservation_code}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61]">Nama Pemesan</span>
                  <span className="font-semibold text-[#18251c] text-right">{reservation.name}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61] flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#247844]" />
                    Tanggal Keberangkatan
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
                <span className="text-2xl font-extrabold text-[#247844] tabular-nums">
                  {formatRupiah(payment?.total_amount ?? reservation.total_price)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#dce4dd] bg-white p-4 text-xs text-[#5d6a61] space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[#132a1c]">
                <ShieldCheck className="w-4 h-4 text-[#247844]" />
                <span>Verifikasi Pembayaran Sukan River Tubing</span>
              </div>
              <p className="leading-relaxed">
                Nominal tagihan dihitung otomatis oleh server sesuai jumlah peserta. Setelah bukti transfer diunggah, admin akan memeriksa mutasi dan menerbitkan e-tiket Anda.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
