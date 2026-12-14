import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Calendar,
  Users,
  Phone,
  Mail,
  User,
  CheckCircle2,
  ArrowRight,
  Clock,
  AlertTriangle,
  Download,
  ExternalLink,
  RefreshCw,
  CreditCard,
  Banknote,
  Loader2,
} from 'lucide-react';
import { PublicService } from '../services/api';
import { formatDateID } from '../utils/dateHelper';
import { loadMidtransSnap } from '../utils/midtransSnap';
import { useRealtime } from '../contexts/RealtimeContext';

export default function ReservationModal({ isOpen, onClose, preselectedScheduleId, settings, onReservationSuccess }) {
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [autoVerifying, setAutoVerifying] = useState(false);
  const [autoVerifyTimedOut, setAutoVerifyTimedOut] = useState(false);
  const [verificationTrigger, setVerificationTrigger] = useState('INITIAL'); // 'INITIAL' | 'SUCCESS' | 'PENDING' | 'CLOSED'
  const [reservationResult, setReservationResult] = useState(null);
  const [snapToken, setSnapToken] = useState(null);
  const [midtransConfig, setMidtransConfig] = useState(null);
  const [viewMode, setViewMode] = useState('FORM'); // 'FORM' | 'PROCESSING' | 'PAID' | 'FAILED' | 'COD'
  const [errorMsg, setErrorMsg] = useState('');

  const pollTimerRef = useRef(null);
  const pollAttemptsRef = useRef(0);
  const isVerifyingRef = useRef(false);
  const isMountedRef = useRef(true);
  const confirmedCallbackFiredRef = useRef(false);

  const [formData, setFormData] = useState({
    schedule_id: preselectedScheduleId || '',
    name: '',
    phone: '',
    whatsapp_opt_in: true,
    email: '',
    participant_count: 2,
    grouping_option: 'WAIT_GROUP',
    payment_method: 'MIDTRANS',
  });

  const pricePerPerson = Number(settings?.pricePerPerson ?? 25000);
  const maxCapacity = Number(settings?.idealGroupSize ?? 7);
  const bankName = settings?.bankName || 'BCA';
  const bankAccount = settings?.bankAccount || '0123456789';
  const bankHolder = settings?.bankHolder || 'Sukan River Tubing';
  const rawWa = String(settings?.whatsapp || '081234567890').replace(/[^0-9]/g, '');
  const waNumber = rawWa.startsWith('0') ? `62${rawWa.slice(1)}` : rawWa;
  const totalPrice = formData.participant_count * pricePerPerson;

  const { broadcastLocal } = useRealtime(
    ['payment.updated', 'reservation.confirmed', 'reservation.expired'],
    (eventName, payload) => {
      if (!isOpen || !reservationResult) return;
      if (payload?.reservation_id !== reservationResult.id && payload?.reservation_code !== reservationResult.reservation_code) {
        return;
      }
      refreshReservationStatus(reservationResult.reservation_code, false);
    }
  );

  const loadSchedules = useCallback(async (targetScheduleId) => {
    try {
      setLoadingSchedules(true);
      const res = await PublicService.getSchedules();
      if (res.data?.success) {
        const activeList = res.data.data.filter(s => !s.is_full);
        setSchedules(activeList);
        setFormData(prev => {
          if (targetScheduleId && activeList.some(s => s.id === targetScheduleId)) {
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
  }, []);

  const stopAutoPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    pollAttemptsRef.current = 0;
    if (isMountedRef.current) {
      setAutoVerifying(false);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      stopAutoPolling();
      confirmedCallbackFiredRef.current = false;
      setAutoVerifyTimedOut(false);
      setVerificationTrigger('INITIAL');
      setReservationResult(null);
      setSnapToken(null);
      setViewMode('FORM');
      setErrorMsg('');
      loadSchedules(preselectedScheduleId);

      PublicService.getMidtransConfig()
        .then((res) => {
          if (res.data?.success) {
            setMidtransConfig(res.data.data);
          }
        })
        .catch(() => {});
    } else {
      stopAutoPolling();
    }
  }, [isOpen, preselectedScheduleId, loadSchedules, stopAutoPolling]);

  const selectedSchedule = schedules.find(s => s.id === formData.schedule_id);
  const maxAvailableForSelected = selectedSchedule
    ? Math.max(0, Math.min(maxCapacity, selectedSchedule.remaining ?? selectedSchedule.available ?? maxCapacity))
    : maxCapacity;

  const isTerminalReservationState = (resData) => {
    if (!resData) return false;
    const txStatus = resData.latest_transaction?.payment_status || resData.payment?.payment_status;
    const method = resData.latest_transaction?.payment_method || resData.payment?.payment_method;
    return (
      txStatus === 'PAID' ||
      method === 'ONSITE' ||
      method === 'COD' ||
      ['FAILED', 'CANCELLED', 'EXPIRED'].includes(txStatus) ||
      ['TERKONFIRMASI', 'BATAL', 'KADALUARSA', 'GAGAL', 'PERLU_PENYELESAIAN_ADMIN'].includes(resData.reservation_status)
    );
  };

  const syncViewModeFromReservation = useCallback((resData) => {
    if (!resData) return;
    const txStatus = resData.latest_transaction?.payment_status || resData.payment?.payment_status;
    const method = resData.latest_transaction?.payment_method || resData.payment?.payment_method;

    setReservationResult(resData);
    if (resData.latest_transaction?.snap_token) {
      setSnapToken(resData.latest_transaction.snap_token);
    } else if (resData.snap_token) {
      setSnapToken(resData.snap_token);
    }

    if (txStatus === 'PAID') {
      stopAutoPolling();
      setViewMode('PAID');
      if (!confirmedCallbackFiredRef.current) {
        confirmedCallbackFiredRef.current = true;
        if (onReservationSuccess) {
          onReservationSuccess();
        }
      }
    } else if (method === 'ONSITE' || method === 'COD') {
      stopAutoPolling();
      setViewMode('COD');
    } else if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(txStatus) || ['BATAL', 'KADALUARSA', 'GAGAL'].includes(resData.reservation_status)) {
      stopAutoPolling();
      setViewMode('FAILED');
    } else {
      setViewMode('PROCESSING');
    }
  }, [stopAutoPolling, onReservationSuccess]);

  const refreshReservationStatus = useCallback(async (code, verifyViaApi = true) => {
    if (!code || isVerifyingRef.current) return null;
    try {
      isVerifyingRef.current = true;
      if (isMountedRef.current) setVerifying(true);
      const res = verifyViaApi
        ? await PublicService.verifyPayment(code)
        : await PublicService.checkReservation(code);

      const updated = verifyViaApi
        ? res.data?.data
        : (Array.isArray(res.data?.data) ? res.data.data[0] : null);

      if (updated && isMountedRef.current) {
        syncViewModeFromReservation(updated);
        broadcastLocal('schedule.capacity.updated', { schedule_id: updated.schedule_id });
      }
      return updated || null;
    } catch {
      return null;
    } finally {
      isVerifyingRef.current = false;
      if (isMountedRef.current) setVerifying(false);
    }
  }, [syncViewModeFromReservation, broadcastLocal]);

  const startAutoVerification = useCallback((code, { maxAttempts = 20, intervalMs = 2500, trigger = 'SUCCESS' } = {}) => {
    if (!code) return;
    stopAutoPolling();
    setVerificationTrigger(trigger);
    setAutoVerifyTimedOut(false);
    setAutoVerifying(true);
    setViewMode('PROCESSING');
    pollAttemptsRef.current = 0;

    const executeCheck = async () => {
      if (!isMountedRef.current) {
        stopAutoPolling();
        return;
      }

      pollAttemptsRef.current += 1;
      const updated = await refreshReservationStatus(code, true);

      if (!isMountedRef.current) return;
      if (updated && isTerminalReservationState(updated)) {
        stopAutoPolling();
        return;
      }

      if (pollAttemptsRef.current >= maxAttempts) {
        stopAutoPolling();
        setAutoVerifyTimedOut(true);
        return;
      }

      pollTimerRef.current = setTimeout(executeCheck, intervalMs);
    };

    executeCheck();
  }, [stopAutoPolling, refreshReservationStatus]);

  const openSnapPopup = async (token, resCode) => {
    if (!token) return;
    try {
      const cfg = midtransConfig || (await PublicService.getMidtransConfig()).data?.data;
      if (!cfg?.client_key) {
        setErrorMsg('Konfigurasi pembayaran digital belum tersedia. Pastikan API key Sandbox telah diisi pada .env.');
        return;
      }

      const snap = await loadMidtransSnap(cfg.snap_js_url, cfg.client_key);
      snap.pay(token, {
        onSuccess: () => {
          startAutoVerification(resCode, { maxAttempts: 20, intervalMs: 2500, trigger: 'SUCCESS' });
        },
        onPending: () => {
          startAutoVerification(resCode, { maxAttempts: 18, intervalMs: 3000, trigger: 'PENDING' });
        },
        onError: () => {
          stopAutoPolling();
          setViewMode('FAILED');
          refreshReservationStatus(resCode, true);
        },
        onClose: () => {
          startAutoVerification(resCode, { maxAttempts: 10, intervalMs: 3000, trigger: 'CLOSED' });
        },
      });
    } catch {
      stopAutoPolling();
      setErrorMsg('');
      setViewMode('CONNECTION_ERROR');
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (type === 'checkbox') {
      setFormData(prev => ({ ...prev, [name]: checked }));
      return;
    }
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

  const submitReservation = async () => {
    setErrorMsg('');

    if (!formData.schedule_id) {
      setErrorMsg('Silakan pilih jadwal keberangkatan.');
      setViewMode('FORM');
      return;
    }
    if (maxAvailableForSelected <= 0) {
      setErrorMsg('Jadwal keberangkatan yang dipilih sudah penuh (maksimal 7 orang).');
      setViewMode('FORM');
      return;
    }
    if (formData.participant_count > maxAvailableForSelected) {
      setErrorMsg(`Sisa slot jadwal ini hanya ${maxAvailableForSelected} orang.`);
      setViewMode('FORM');
      return;
    }
    if (!formData.name.trim() || !formData.phone.trim()) {
      setErrorMsg('Nama pemesan dan nomor WhatsApp wajib diisi.');
      setViewMode('FORM');
      return;
    }

    try {
      setSubmitting(true);
      const payload =
        formData.payment_method === 'MIDTRANS'
          ? { ...formData, checkout_mode: 'core_api' }
          : formData;
      const res = await PublicService.createReservation(payload);
      if (res.data?.success) {
        const resData = res.data.data;
        const token = res.data.snap_token || resData.snap_token;
        setReservationResult(resData);
        setSnapToken(token || null);
        broadcastLocal('schedule.capacity.updated', { schedule_id: resData.schedule_id });
        if (onReservationSuccess) {
          onReservationSuccess();
        }

        if (formData.payment_method === 'ONSITE') {
          setViewMode('COD');
        } else {
          onClose();
          navigate(`/pembayaran/${encodeURIComponent(resData.reservation_code)}`);
        }
      } else {
        setErrorMsg(res.data?.message || 'Reservasi gagal diproses.');
        setViewMode('FORM');
      }
    } catch (err) {
      const httpStatus = err.response?.status;
      const errCode = err.response?.data?.error_code;
      const rawMsg = String(err.response?.data?.message || err.message || '');
      const isTechnicalOrGatewayIssue =
        httpStatus === 502 ||
        httpStatus === 503 ||
        ['CONNECTION_TIMEOUT', 'DNS_ERROR', 'SSL_ERROR', 'GATEWAY_ERROR', 'AUTH_ERROR', 'FORBIDDEN'].includes(errCode) ||
        (!err.response && formData.payment_method !== 'ONSITE') ||
        /curl error|timed out|failed to connect/i.test(rawMsg);

      if (isTechnicalOrGatewayIssue) {
        setErrorMsg('');
        setViewMode('CONNECTION_ERROR');
      } else {
        setErrorMsg(rawMsg || 'Terjadi kesalahan saat memproses reservasi.');
        setViewMode('FORM');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await submitReservation();
  };

  const formatMethodLabel = (resData) => {
    const type = resData?.latest_transaction?.payment_type || resData?.payment?.payment_type;
    const method = resData?.latest_transaction?.payment_method || resData?.payment?.payment_method;
    if (method === 'ONSITE' || method === 'COD') return 'Bayar di Lokasi';
    if (!type) return 'Pembayaran Digital';
    return `${String(type).replace('_', ' ').toUpperCase()} (Pembayaran Digital)`;
  };

  const getWhatsAppNotice = (resData) => {
    const logs = Array.isArray(resData?.notification_logs) ? resData.notification_logs : [];
    const paidLog = logs.find((l) => l.notification_type === 'WHATSAPP_PAID') || logs[0];
    if (!paidLog) {
      return {
        badge: null,
        summary: 'Reservasi Anda telah terkonfirmasi dan e-tiket sudah siap diunduh.',
      };
    }
    if (paidLog.delivery_status === 'SENT') {
      return {
        badge: { label: 'Terkirim ke WhatsApp', tone: 'text-[#247844] bg-[#e5f2ea] border-[#cce4d4]' },
        summary: 'Reservasi terkonfirmasi dan notifikasi otomatis telah dikirim ke WhatsApp Anda.',
      };
    }
    if (paidLog.delivery_status === 'MOCK_SENT') {
      return {
        badge: { label: 'Simulasi WA (Sandbox)', tone: 'text-amber-800 bg-amber-50 border-amber-200' },
        summary: 'Reservasi Anda telah terkonfirmasi. Notifikasi WhatsApp tercatat pada mode simulasi.',
      };
    }
    if (paidLog.delivery_status === 'FAILED') {
      return {
        badge: { label: 'WA Otomatis Gagal', tone: 'text-rose-700 bg-rose-50 border-rose-200' },
        summary: 'Reservasi terkonfirmasi & e-tiket siap diunduh. Kirim konfirmasi manual ke admin jika perlu.',
      };
    }
    return {
      badge: null,
      summary: 'Reservasi Anda telah terkonfirmasi dan e-tiket sudah siap diunduh.',
    };
  };

  if (!isOpen) return null;

  const waNotice = viewMode === 'PAID' && reservationResult ? getWhatsAppNotice(reservationResult) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-xl max-h-[calc(100dvh-48px)] flex flex-col bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-[#dce4dd] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between px-5 py-4 sm:px-7 sm:py-5 border-b border-[#dce4dd] bg-[#fcfefc]">
          <div className="min-w-0 pr-3">
            <h2 className="text-base sm:text-lg font-bold text-[#18251c] truncate">
              {viewMode === 'FORM' ? 'Formulir Reservasi Tubing' : 'Status Reservasi & Pembayaran'}
            </h2>
            <p className="text-xs text-[#5d6a61] mt-0.5 truncate">
              {viewMode === 'FORM'
                ? 'Pilih jadwal dan lengkapi data kontak rombongan'
                : `Kode Booking: ${reservationResult?.reservation_code || '-'}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="shrink-0 p-2 rounded-xl text-[#5d6a61] hover:text-[#18251c] hover:bg-[#ecf2ed] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-7">
          {viewMode === 'PROCESSING' && reservationResult ? (
            /* CONDITION A: Verifikasi Pembayaran Otomatis */
            <div className="text-center py-1 sm:py-2 space-y-5">
              <div className="inline-flex p-4 rounded-full bg-[#e5f2ea] text-[#247844] shadow-xs">
                <Loader2 className={`w-10 h-10 ${autoVerifying || verifying ? 'animate-spin' : ''}`} />
              </div>

              <div className="space-y-2.5">
                <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-[#e5f2ea] text-[#247844]">
                  {autoVerifyTimedOut
                    ? 'MENUNGGU KONFIRMASI GATEWAY'
                    : 'MEMVERIFIKASI PEMBAYARAN'}
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18251c]">
                  {autoVerifyTimedOut ? 'Menunggu Konfirmasi Pembayaran' : 'Memverifikasi Pembayaran'}
                </h3>
                <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto leading-relaxed">
                  {autoVerifyTimedOut
                    ? 'Konfirmasi pembayaran belum diterima dari sistem pembayaran. Anda dapat mencoba verifikasi ulang atau melanjutkan transaksi jika belum selesai.'
                    : 'Pembayaran Anda sedang diverifikasi. Mohon tunggu sebentar, reservasi Anda akan diperbarui secara otomatis.'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-4 sm:p-5 text-left space-y-3 text-xs sm:text-sm">
                <div className="flex justify-between items-center pb-3 border-b border-[#dce4dd]">
                  <span className="text-[#5d6a61]">Kode Reservasi</span>
                  <span className="font-mono font-bold text-sm sm:text-base text-[#247844]">{reservationResult.reservation_code}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5d6a61]">Total Pembayaran</span>
                  <span className="font-bold text-[#18251c]">Rp {Number(reservationResult.total_price).toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#5d6a61]">Jadwal Sesi</span>
                  <span className="font-semibold text-[#18251c]">
                    {reservationResult.schedule?.date} · {String(reservationResult.schedule?.time || '').slice(0, 5)} WIB
                  </span>
                </div>
              </div>

              {!autoVerifyTimedOut && (
                <div className="flex items-center justify-center gap-2 text-xs text-[#5d6a61]">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#247844] animate-pulse" />
                  <span>Memeriksa konfirmasi pembayaran secara otomatis...</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 text-xs text-[#e40014] bg-red-50 border border-red-200 rounded-xl">
                  {errorMsg}
                </div>
              )}

              {(autoVerifyTimedOut || verificationTrigger === 'CLOSED' || verificationTrigger === 'INITIAL') && (
                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  {snapToken && (
                    <button
                      type="button"
                      onClick={() => openSnapPopup(snapToken, reservationResult.reservation_code)}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-[#1e663a] transition-colors cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Lanjutkan Pembayaran</span>
                    </button>
                  )}
                  {autoVerifyTimedOut && (
                    <button
                      type="button"
                      onClick={() => startAutoVerification(reservationResult.reservation_code, { maxAttempts: 12, intervalMs: 2500, trigger: 'SUCCESS' })}
                      disabled={verifying}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#247844] bg-white py-3 px-4 text-xs sm:text-sm font-bold text-[#247844] hover:bg-[#e5f2ea] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
                      <span>Coba Verifikasi Ulang</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : viewMode === 'PAID' && reservationResult ? (
            /* CONDITION B: Pembayaran Berhasil (Terverifikasi Backend) */
            <div className="text-center py-1 sm:py-2 space-y-5">
              <div className="inline-flex p-3.5 rounded-full bg-[#e5f2ea] text-[#247844] shadow-xs">
                <CheckCircle2 className="w-10 h-10 sm:w-11 sm:h-11" />
              </div>

              <div className="space-y-2">
                <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-[#247844] text-white">
                  LUNAS · TERKONFIRMASI
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18251c]">Pembayaran Berhasil!</h3>
                <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto leading-relaxed">
                  {waNotice?.summary}
                </p>
              </div>

              <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-4 sm:p-5 text-left space-y-4 text-xs sm:text-sm">
                <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-[#dce4dd]">
                  <span className="text-[#5d6a61]">Kode Reservasi</span>
                  <span className="text-base sm:text-lg font-mono font-bold text-[#247844]">{reservationResult.reservation_code}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Nama Pemesan</span>
                    <p className="font-semibold text-[#18251c]">{reservationResult.name}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Jumlah Peserta</span>
                    <p className="font-semibold text-[#18251c]">{reservationResult.participant_count} Orang</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Tanggal Keberangkatan</span>
                    <p className="font-semibold text-[#18251c]">{reservationResult.schedule?.date || '-'}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Jam Keberangkatan</span>
                    <p className="font-semibold text-[#18251c]">{String(reservationResult.schedule?.time || '').slice(0, 5)} WIB</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Total Pembayaran</span>
                    <p className="font-bold text-[#247844]">Rp {Number(reservationResult.total_price).toLocaleString('id-ID')}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Metode Pembayaran</span>
                    <p className="font-semibold text-[#18251c]">{formatMethodLabel(reservationResult)}</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Waktu Pembayaran</span>
                    <p className="font-semibold text-[#18251c]">
                      {reservationResult.payment?.paid_at
                        ? new Date(reservationResult.payment.paid_at).toLocaleString('id-ID')
                        : new Date().toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Status Reservasi</span>
                    <p className="font-bold text-[#247844]">Terkonfirmasi</p>
                  </div>
                </div>

                {waNotice?.badge && (
                  <div className="pt-3 border-t border-[#dce4dd] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#5d6a61]">Notifikasi WhatsApp</span>
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${waNotice.badge.tone}`}>
                      {waNotice.badge.label}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <a
                  href={PublicService.getTicketUrl(reservationResult.reservation_code)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#1e663a] transition-all"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Unduh E-Tiket</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/cek-reservasi?code=${encodeURIComponent(reservationResult.reservation_code)}`);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#247844] bg-white py-3 px-4 text-xs sm:text-sm font-bold text-[#247844] hover:bg-[#e5f2ea] transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Lihat Detail Reservasi</span>
                </button>
                <a
                  href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Halo Admin Sukan River Tubing, reservasi saya dengan kode ${reservationResult.reservation_code} atas nama ${reservationResult.name} sudah LUNAS.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#18251c] hover:bg-[#ecf2ed] transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0 text-[#247844]" />
                  <span>Hubungi Admin via WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#5d6a61] hover:bg-[#ecf2ed] transition-colors cursor-pointer"
                >
                  <span>Kembali ke Jadwal</span>
                </button>
              </div>
            </div>
          ) : viewMode === 'CONNECTION_ERROR' ? (
            /* CONDITION E: Gangguan Koneksi Gateway Pembayaran */
            <div className="text-center py-2 sm:py-3 space-y-5">
              <div className="inline-flex p-3.5 rounded-full bg-amber-50 text-amber-600 border border-amber-200/70">
                <AlertTriangle className="w-10 h-10" />
              </div>
              <div className="space-y-2.5">
                <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-amber-100 text-amber-800">
                  GANGGUAN KONEKSI PEMBAYARAN
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18251c]">
                  Pembayaran Belum Dapat Diproses
                </h3>
                <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto leading-relaxed">
                  Maaf, sistem pembayaran sedang mengalami gangguan koneksi. Silakan coba kembali beberapa saat lagi. Reservasi Anda belum dinyatakan lunas.
                </p>
              </div>

              <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-4 text-left space-y-2 text-xs text-[#5d6a61]">
                <div className="flex justify-between items-center">
                  <span>Nama Pemesan</span>
                  <span className="font-semibold text-[#18251c]">{formData.name || '-'}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>Jumlah Peserta</span>
                  <span className="font-semibold text-[#18251c]">{formData.participant_count} Orang</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>Estimasi Total</span>
                  <span className="font-bold text-[#247844]">Rp {totalPrice.toLocaleString('id-ID')}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={submitReservation}
                  disabled={submitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-[#1e663a] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${submitting ? 'animate-spin' : ''}`} />
                  <span>{submitting ? 'Mencoba Ulang...' : 'Coba Lagi'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#5d6a61] hover:bg-[#ecf2ed] transition-colors cursor-pointer"
                >
                  <span>Kembali ke Jadwal</span>
                </button>
                <a
                  href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Halo Admin Sukan River Tubing, saya mengalami kendala koneksi saat memproses pembayaran digital atas nama ${formData.name || 'Calon Peserta'}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#247844] bg-white py-3 px-4 text-xs sm:text-sm font-bold text-[#247844] hover:bg-[#e5f2ea] transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>Hubungi Admin</span>
                </a>
              </div>
            </div>
          ) : viewMode === 'FAILED' && reservationResult ? (
            /* CONDITION C: Pembayaran gagal / dibatalkan / kedaluwarsa */
            <div className="text-center py-1 sm:py-2 space-y-5">
              <div className="inline-flex p-3.5 rounded-full bg-rose-50 text-rose-600">
                <AlertTriangle className="w-10 h-10" />
              </div>
              <div className="space-y-2">
                <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-rose-100 text-rose-800">
                  {reservationResult.latest_transaction?.payment_status || reservationResult.reservation_status}
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18251c]">
                  {reservationResult.reservation_status === 'KADALUARSA'
                    ? 'Pembayaran Kedaluwarsa'
                    : 'Pembayaran Belum Berhasil'}
                </h3>
                <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto leading-relaxed">
                  Transaksi belum diselesaikan atau telah kedaluwarsa. Slot telah dilepas agar dapat digunakan kembali.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopAutoPolling();
                    setReservationResult(null);
                    setSnapToken(null);
                    setViewMode('FORM');
                    loadSchedules(formData.schedule_id);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a] transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Buat Reservasi Ulang</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#5d6a61] hover:bg-[#ecf2ed] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : viewMode === 'COD' && reservationResult ? (
            /* CONDITION D: Pembayaran COD (Bayar di Lokasi) */
            <div className="text-center py-1 sm:py-2 space-y-5">
              <div className="inline-flex p-3.5 rounded-full bg-[#e5f2ea] text-[#247844]">
                <Banknote className="w-10 h-10" />
              </div>
              <div className="space-y-2">
                <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-amber-100 text-amber-800">
                  BELUM LUNAS · BAYAR DI LOKASI
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-[#18251c]">Reservasi Berhasil Dibuat</h3>
                <p className="text-xs sm:text-sm text-[#5d6a61] max-w-md mx-auto leading-relaxed">
                  Silakan tunjukkan kode reservasi berikut dan selesaikan pembayaran tunai di kasir basecamp Desa Panembangan saat tiba.
                </p>
              </div>

              <div className="rounded-2xl border border-[#dce4dd] bg-[#fcfefc] p-4 sm:p-5 text-left space-y-4 text-xs sm:text-sm">
                <div className="flex flex-wrap justify-between items-center gap-2 pb-3 border-b border-[#dce4dd]">
                  <span className="text-[#5d6a61]">Kode Reservasi</span>
                  <span className="text-base sm:text-lg font-mono font-bold text-[#247844]">{reservationResult.reservation_code}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Metode Pembayaran</span>
                    <p className="font-semibold text-[#18251c]">Bayar di Lokasi (COD)</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Status Pembayaran</span>
                    <p className="font-bold text-amber-700">Belum Lunas</p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Jadwal Keberangkatan</span>
                    <p className="font-semibold text-[#18251c]">
                      {reservationResult.schedule?.date} ({String(reservationResult.schedule?.time || '').slice(0, 5)} WIB)
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[11px] sm:text-xs text-[#5d6a61]">Total Dibayar di Lokasi</span>
                    <p className="font-bold text-[#247844]">Rp {Number(reservationResult.total_price).toLocaleString('id-ID')}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate(`/cek-reservasi?code=${encodeURIComponent(reservationResult.reservation_code)}`);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-[#1e663a] cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Lihat Detail Reservasi</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[#dce4dd] py-3 px-4 text-xs sm:text-sm font-semibold text-[#5d6a61] hover:bg-[#ecf2ed] cursor-pointer"
                >
                  Kembali ke Jadwal
                </button>
              </div>
            </div>
          ) : (
            /* FORM MODE */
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
                <label className="block text-xs font-semibold text-[#18251c] mb-1.5">Metode Pembayaran *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      id: 'MIDTRANS',
                      title: 'Pembayaran Digital',
                      sub: 'QRIS, Virtual Account, dan E-Wallet',
                    },
                    {
                      id: 'ONSITE',
                      title: 'Bayar di Lokasi',
                      sub: 'Pembayaran tunai saat tiba di lokasi.',
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, payment_method: m.id }))}
                      className={`p-3 rounded-xl border transition-all text-left cursor-pointer ${
                        formData.payment_method === m.id
                          ? 'border-[#247844] bg-[#e5f2ea] text-[#21432e] ring-1 ring-[#247844]'
                          : 'border-[#dce4dd] text-[#5d6a61] hover:bg-[#ecf2ed]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#18251c]">{m.title}</div>
                      <div className="text-[10px] text-[#5d6a61] mt-0.5">{m.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* WhatsApp Notification Consent */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#fcfefc] border border-[#dce4dd] cursor-pointer">
                <input
                  type="checkbox"
                  name="whatsapp_opt_in"
                  checked={formData.whatsapp_opt_in}
                  onChange={handleChange}
                  className="mt-0.5 rounded border-[#dce4dd] text-[#247844] focus:ring-[#247844]"
                />
                <span className="text-[11px] text-[#5d6a61] leading-snug">
                  Saya menyetujui menerima notifikasi konfirmasi reservasi, status pembayaran, dan tautan e-tiket secara otomatis melalui nomor WhatsApp di atas.
                </span>
              </label>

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

              {errorMsg && (
                <div className="p-3 text-xs text-[#e40014] bg-red-50 border border-red-200 rounded-lg">
                  {errorMsg}
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-[#5d6a61] hover:text-[#18251c] transition-colors cursor-pointer"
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
