import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AdminService } from '../../services/api';
import SelectDropdown from '../../components/admin/grouping/SelectDropdown';
import {
  formatCurrency,
  formatShortDate,
  formatTimestampWib,
} from '../../components/admin/grouping/groupingUtils';
import {
  Wallet,
  CheckCircle2,
  Clock,
  Calendar,
  RefreshCw,
  Search,
  RotateCcw,
  CreditCard,
  Plus,
  History,
  Edit3,
  X,
  AlertTriangle,
  ChevronRight,
  Users2,
} from 'lucide-react';

const PAYMENT_METHODS = [
  { value: 'TUNAI', label: 'Tunai (Kas Basecamp)' },
  { value: 'TRANSFER_BCA', label: 'Transfer Bank BCA' },
  { value: 'TRANSFER_BANK', label: 'Transfer Bank Lainnya' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'E_WALLET', label: 'E-Wallet' },
];

function getMethodLabel(code) {
  return PAYMENT_METHODS.find((m) => m.value === code)?.label || code || '-';
}

function getIsoWeekInfo(dateObj = new Date()) {
  const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return { year: d.getUTCFullYear(), week: weekNo };
}

function getActionLabel(actionType) {
  switch (actionType) {
    case 'CREATED':
      return 'Periode Dibuat';
    case 'AMOUNT_UPDATED':
      return 'Input / Ubah Honor';
    case 'PAYMENT_CONFIRMED':
      return 'Pembayaran Dikonfirmasi';
    case 'CORRECTION':
      return 'Koreksi Tercatat';
    default:
      return actionType;
  }
}

export default function AdminGuideHonorPage({ embedded = false, onPayrollSynced = null }) {
  const [periods, setPeriods] = useState([]);
  const [selectedPeriod, setSelectedPeriod] = useState(null);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [payrolls, setPayrolls] = useState([]);
  const [summary, setSummary] = useState({
    total_honor: 0,
    total_unpaid: 0,
    total_paid: 0,
    guide_count: 0,
    unpaid_count: 0,
    paid_count: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Feedback
  const [feedback, setFeedback] = useState(null);

  // Inline Period Date Adjustment
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [savingDates, setSavingDates] = useState(false);

  // Modal: Create Period
  const [showCreatePeriodModal, setShowCreatePeriodModal] = useState(false);
  const [periodForm, setPeriodForm] = useState(() => {
    const today = new Date().toISOString().split('T')[0];
    const end = new Date(Date.now() + 6 * 86400000).toISOString().split('T')[0];
    return {
      start_date: today,
      end_date: end,
      label: '',
      notes: '',
    };
  });
  const [creatingPeriod, setCreatingPeriod] = useState(false);

  // Modal: Input / Edit / Correction Amount
  const [editingPayroll, setEditingPayroll] = useState(null);
  const [amountForm, setAmountForm] = useState({
    honor_amount: '',
    notes: '',
    is_correction: false,
    correction_reason: '',
  });
  const [savingAmount, setSavingAmount] = useState(false);

  // Modal: Confirm Payment
  const [payingPayroll, setPayingPayroll] = useState(null);
  const [payForm, setPayForm] = useState({
    honor_amount: '',
    payment_date: new Date().toISOString().split('T')[0],
    payment_method: 'TUNAI',
    notes: '',
  });
  const [confirmingPay, setConfirmingPay] = useState(false);

  // Modal: Guide History
  const [historyData, setHistoryData] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const showToast = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  const loadPayrolls = useCallback(async (periodIdOverride = null, silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const targetId = periodIdOverride !== null ? periodIdOverride : selectedPeriodId;
      const params = targetId ? { period_id: targetId } : undefined;
      const res = await AdminService.getGuidePayrolls(params);

      if (res.data?.success) {
        setPeriods(res.data.periods || []);
        const period = res.data.selected_period || null;
        setSelectedPeriod(period);
        if (period) {
          setEditStartDate(period.start_date || '');
          setEditEndDate(period.end_date || '');
        }
        if (period?.id && period.id !== targetId) {
          setSelectedPeriodId(period.id);
        }
        setSummary(
          res.data.summary || {
            total_honor: 0,
            total_unpaid: 0,
            total_paid: 0,
            guide_count: 0,
            unpaid_count: 0,
            paid_count: 0,
          }
        );
        setPayrolls(res.data.data || []);
      }
    } catch {
      if (!silent) showToast('error', 'Gagal memuat data penggajian mingguan pemandu.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedPeriodId, showToast]);

  useEffect(() => {
    loadPayrolls(selectedPeriodId || '');
  }, [selectedPeriodId]);

  const filteredPayrolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payrolls.filter((p) => {
      if (statusFilter && p.payment_status !== statusFilter) return false;
      if (q) {
        const hay = `${p.guide?.name || ''} ${p.guide?.guide_code || ''} ${p.guide?.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payrolls, search, statusFilter]);

  const handleOpenCreatePeriod = () => {
    const today = new Date().toISOString().split('T')[0];
    const end = new Date(Date.now() + 6 * 86400000).toISOString().split('T')[0];
    setPeriodForm({
      start_date: today,
      end_date: end,
      label: '',
      notes: '',
    });
    setShowCreatePeriodModal(true);
  };

  const handleSavePeriodDates = async () => {
    if (!selectedPeriod?.id || !editStartDate || !editEndDate || savingDates) return;
    try {
      setSavingDates(true);
      const res = await AdminService.updatePayrollPeriod(selectedPeriod.id, {
        start_date: editStartDate,
        end_date: editEndDate,
      });
      showToast('success', res.data?.message || 'Tanggal periode penggajian berhasil diperbarui.');
      await loadPayrolls(selectedPeriod.id, true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal memperbarui tanggal periode.');
    } finally {
      setSavingDates(false);
    }
  };

  const handleCreatePeriod = async (e) => {
    e.preventDefault();
    if (creatingPeriod) return;
    try {
      setCreatingPeriod(true);
      const payload = {
        start_date: periodForm.start_date,
        end_date: periodForm.end_date,
        label: periodForm.label.trim() || null,
        notes: periodForm.notes.trim() || null,
      };
      const res = await AdminService.createPayrollPeriod(payload);
      const newPeriod = res.data?.data;
      showToast('success', res.data?.message || 'Periode penggajian baru berhasil dibuat.');
      setShowCreatePeriodModal(false);
      if (newPeriod?.id) {
        setSelectedPeriodId(newPeriod.id);
        await loadPayrolls(newPeriod.id, true);
      } else {
        await loadPayrolls(null, true);
      }
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal membuat periode penggajian baru.');
    } finally {
      setCreatingPeriod(false);
    }
  };

  const handleSyncGuides = async () => {
    if (!selectedPeriod?.id) return;
    try {
      setRefreshing(true);
      const res = await AdminService.syncPayrollGuides(selectedPeriod.id);
      showToast('success', res.data?.message || 'Daftar pemandu disinkronkan.');
      await loadPayrolls(selectedPeriod.id, true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal menyinkronkan data pemandu.');
    } finally {
      setRefreshing(false);
    }
  };

  const openAmountModal = (payroll, isCorrection = false) => {
    setEditingPayroll(payroll);
    setAmountForm({
      honor_amount: String(payroll.honor_amount ?? 0),
      notes: payroll.notes || '',
      is_correction: isCorrection,
      correction_reason: '',
    });
  };

  const handleSaveAmount = async (e) => {
    e.preventDefault();
    if (!editingPayroll || savingAmount) return;
    try {
      setSavingAmount(true);
      const res = await AdminService.updatePayrollAmount(editingPayroll.id, {
        honor_amount: Number(amountForm.honor_amount || 0),
        notes: amountForm.notes.trim() || null,
        is_correction: amountForm.is_correction,
        correction_reason: amountForm.is_correction ? amountForm.correction_reason.trim() : undefined,
      });
      showToast('success', res.data?.message || 'Nominal honor berhasil disimpan.');
      setEditingPayroll(null);
      await loadPayrolls(selectedPeriod?.id || '', true);
      if (onPayrollSynced) onPayrollSynced();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal menyimpan nominal honor.');
    } finally {
      setSavingAmount(false);
    }
  };

  const openPayModal = (payroll) => {
    setPayingPayroll(payroll);
    setPayForm({
      honor_amount: payroll.honor_amount > 0 ? String(payroll.honor_amount) : '',
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: 'TUNAI',
      notes: payroll.notes || '',
    });
  };

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!payingPayroll || confirmingPay) return;
    try {
      setConfirmingPay(true);
      const res = await AdminService.confirmPayrollPayment(payingPayroll.id, {
        honor_amount: payForm.honor_amount !== '' ? Number(payForm.honor_amount) : null,
        payment_date: payForm.payment_date,
        payment_method: payForm.payment_method,
        notes: payForm.notes.trim() || null,
      });
      showToast('success', res.data?.message || 'Pembayaran honor mingguan dikonfirmasi.');
      setPayingPayroll(null);
      await loadPayrolls(selectedPeriod?.id || '', true);
      if (onPayrollSynced) onPayrollSynced();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal mengonfirmasi pembayaran honor.');
    } finally {
      setConfirmingPay(false);
    }
  };

  const handleOpenGuideHistory = async (guideId) => {
    try {
      setLoadingHistory(true);
      setHistoryData({ loading: true });
      const res = await AdminService.getGuidePayrollHistory(guideId);
      if (res.data?.success) {
        setHistoryData(res.data.data);
      }
    } catch {
      setHistoryData(null);
      showToast('error', 'Gagal memuat riwayat penggajian pemandu.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const summaryCards = [
    {
      label: 'Total Honor Minggu Ini',
      value: formatCurrency(summary.total_honor),
      hint: selectedPeriod
        ? `Periode ${selectedPeriod.period_code} (${summary.guide_count} pemandu)`
        : 'Belum ada periode dipilih',
      icon: Wallet,
      iconBg: 'bg-[#f4f7f4] text-[#18251c]',
    },
    {
      label: 'Total Honor Belum Dibayar',
      value: formatCurrency(summary.total_unpaid),
      hint: `${summary.unpaid_count} pemandu menunggu pembayaran`,
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Total Honor Sudah Dibayar',
      value: formatCurrency(summary.total_paid),
      hint: `${summary.paid_count} pemandu sudah dibayar`,
      icon: CheckCircle2,
      iconBg: 'bg-[#e5f2ea] text-[#247844]',
    },
  ];

  const hasFilters = Boolean(search.trim() || statusFilter);

  return (
    <div className="space-y-6">
      {/* HEADER */}
      {!embedded && (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#e6ece7] pb-4">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] font-medium text-[#5d6a61] mb-1">
              <Link to="/admin/dashboard" className="hover:text-[#18251c] transition-colors">
                Admin Portal
              </Link>
              <ChevronRight className="w-3 h-3 text-[#8ca393]" />
              <span>Operasional</span>
              <ChevronRight className="w-3 h-3 text-[#8ca393]" />
              <span className="text-[#18251c] font-semibold">Pengeluaran</span>
            </nav>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#18251c] leading-tight">
              Penggajian Mingguan Pemandu
            </h2>
            <p className="text-xs text-[#5d6a61] mt-0.5">
              Kelola periode mingguan, input nominal honor pemandu sesuai kebijakan Sukan River, dan catat pembayaran resmi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadPayrolls(selectedPeriod?.id || '', true)}
              disabled={refreshing || loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-50 cursor-pointer whitespace-nowrap transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#5d6a61] ${refreshing ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreatePeriod}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#247844] px-3.5 text-xs font-semibold text-white hover:bg-[#1e663a] cursor-pointer whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Periode Baru</span>
            </button>
          </div>
        </header>
      )}

      {embedded && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => loadPayrolls(selectedPeriod?.id || '', true)}
            disabled={refreshing || loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreatePeriod}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#247844] px-3 text-xs font-semibold text-white hover:bg-[#1e663a] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Periode</span>
          </button>
        </div>
      )}

      {/* FEEDBACK TOAST */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3 border ${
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="p-1 rounded-md hover:bg-black/5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* B. PERIODE PENGGAJIAN BAR */}
      <section className="rounded-xl border border-[#dce4dd] bg-white p-4">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-end gap-3 flex-1 min-w-0">
            <div className="lg:w-72">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5d6a61] mb-1">
                Pilih Periode Penggajian
              </label>
              <SelectDropdown
                ariaLabel="Pilih periode penggajian"
                value={selectedPeriod?.id || ''}
                onChange={(val) => setSelectedPeriodId(val)}
                active={Boolean(selectedPeriod)}
                placeholder="Pilih periode..."
                options={periods.map((p) => ({
                  value: p.id,
                  label: p.label,
                }))}
              />
            </div>

            {selectedPeriod && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5d6a61] mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    aria-label="Tanggal mulai periode"
                    value={editStartDate}
                    onChange={(e) => setEditStartDate(e.target.value)}
                    className="w-full lg:w-40 h-9 px-3 text-xs rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-[#18251c] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 focus:border-[#247844]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5d6a61] mb-1">
                    Tanggal Akhir
                  </label>
                  <input
                    type="date"
                    aria-label="Tanggal akhir periode"
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="w-full lg:w-40 h-9 px-3 text-xs rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-[#18251c] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 focus:border-[#247844]"
                  />
                </div>

                {(editStartDate !== selectedPeriod.start_date || editEndDate !== selectedPeriod.end_date) && (
                  <button
                    type="button"
                    disabled={savingDates || !editStartDate || !editEndDate}
                    onClick={handleSavePeriodDates}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#247844] px-3.5 text-xs font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{savingDates ? 'Menyimpan...' : 'Simpan Tanggal'}</span>
                  </button>
                )}
              </>
            )}
          </div>

          {selectedPeriod && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSyncGuides}
                disabled={refreshing}
                title="Tambahkan pemandu aktif baru dari menu Data Pemandu ke periode ini"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-50 cursor-pointer transition-colors"
              >
                <Users2 className="w-3.5 h-3.5 text-[#247844]" />
                <span>Sinkronkan Data Pemandu</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* A. DASHBOARD RINGKASAN (3 KARTU) */}
      <section aria-label="Ringkasan penggajian mingguan" className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-[#dce4dd] bg-white p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#5d6a61]">{card.label}</p>
                <p className="text-2xl font-bold text-[#18251c] tabular-nums mt-1 leading-tight">
                  {card.value}
                </p>
                <p className="text-[11px] text-[#8ca393] mt-1">{card.hint}</p>
              </div>
              <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon className="w-4 h-4" />
              </span>
            </div>
          );
        })}
      </section>

      {/* FILTER SEARCH & STATUS */}
      <section className="rounded-xl border border-[#dce4dd] bg-white p-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#5d6a61] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pemandu atau kode pemandu..."
              className="w-full h-9 pl-8 pr-7 text-xs rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-[#18251c] placeholder:text-[#8ca393] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 focus:border-[#247844]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#8ca393] hover:text-[#18251c] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <SelectDropdown
            ariaLabel="Filter status pembayaran"
            value={statusFilter}
            onChange={setStatusFilter}
            active={Boolean(statusFilter)}
            className="sm:w-52"
            placeholder="Semua Status Pembayaran"
            options={[
              { value: '', label: 'Semua Status Pembayaran' },
              { value: 'BELUM_DIBAYAR', label: 'BELUM_DIBAYAR' },
              { value: 'SUDAH_DIBAYAR', label: 'SUDAH_DIBAYAR' },
            ]}
          />

          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('');
            }}
            disabled={!hasFilters}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#5d6a61]" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {/* C. DAFTAR PENGGAJIAN PEMANDU */}
      <section className="rounded-xl border border-[#dce4dd] bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e6ece7] bg-[#fcfefc] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#247844]" />
            <h3 className="text-sm font-bold text-[#18251c]">Daftar Penggajian Pemandu</h3>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ecf2ed] text-[#18251c]">
              {filteredPayrolls.length}
            </span>
          </div>
          <span className="text-[11px] text-[#5d6a61]">
            Sumber pemandu dari menu Data Pemandu · 1 catatan per pemandu per periode
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-[#5d6a61]">
            Memuat daftar penggajian mingguan...
          </div>
        ) : filteredPayrolls.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#18251c]">Belum ada data penggajian untuk periode ini</p>
            <p className="text-xs text-[#5d6a61]">
              Pastikan terdapat pemandu aktif di Data Pemandu atau klik Sinkronkan Data Pemandu.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#f7faf8] border-b border-[#e6ece7] text-[11px] font-semibold text-[#5d6a61]">
                    <th className="py-3 px-4 w-12">No.</th>
                    <th className="py-3 px-3 whitespace-nowrap">Nama Pemandu</th>
                    <th className="py-3 px-3 whitespace-nowrap">Periode Penggajian</th>
                    <th className="py-3 px-3 whitespace-nowrap">Total Honor</th>
                    <th className="py-3 px-3 whitespace-nowrap">Status Pembayaran</th>
                    <th className="py-3 px-3 whitespace-nowrap">Tanggal Pembayaran</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ee]">
                  {filteredPayrolls.map((p, idx) => {
                    const isPaid = p.payment_status === 'SUDAH_DIBAYAR';

                    return (
                      <tr key={p.id} className="hover:bg-[#f9fbf9] transition-colors">
                        <td className="py-3 px-4 align-middle text-[#5d6a61] font-medium">
                          {idx + 1}
                        </td>

                        <td className="py-3 px-3 align-middle">
                          <div className="font-semibold text-[#18251c]">{p.guide?.name || '-'}</div>
                          <div className="text-[11px] text-[#5d6a61] font-mono">
                            {p.guide?.guide_code || '-'} · {p.guide?.phone || '-'}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <div className="font-mono font-semibold text-[#18251c]">
                            {p.period_code}
                          </div>
                          <div className="text-[11px] text-[#5d6a61]">
                            {formatShortDate(p.start_date)} – {formatShortDate(p.end_date)}
                          </div>
                        </td>

                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <div className="font-bold text-[#18251c] tabular-nums">
                            {formatCurrency(p.honor_amount)}
                          </div>
                          {p.notes && (
                            <div className="text-[10px] text-[#5d6a61] max-w-[180px] truncate" title={p.notes}>
                              {p.notes}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              isPaid
                                ? 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]'
                                : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80'
                            }`}
                          >
                            {p.payment_status}
                          </span>
                          {isPaid && p.payment_method && (
                            <div className="text-[10px] text-[#5d6a61] mt-0.5">
                              {getMethodLabel(p.payment_method)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          {p.payment_date ? (
                            <div>
                              <span className="font-medium text-[#18251c]">
                                {formatShortDate(p.payment_date)}
                              </span>
                              {p.confirmed_by_name && (
                                <span className="block text-[10px] text-[#5d6a61]">
                                  Oleh: {p.confirmed_by_name}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#8ca393]">-</span>
                          )}
                        </td>

                        <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!isPaid ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openAmountModal(p, false)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#dce4dd] bg-white px-2.5 text-[11px] font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                                >
                                  <Edit3 className="w-3 h-3 text-[#247844]" />
                                  <span>Input Honor</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPayModal(p)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[#247844] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1e663a] cursor-pointer transition-colors"
                                >
                                  <CreditCard className="w-3 h-3" />
                                  <span>Tandai Sudah Dibayar</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openAmountModal(p, true)}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer transition-colors"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Koreksi</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenGuideHistory(p.guide_id)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#dce4dd] bg-white px-2.5 text-[11px] font-semibold text-[#5d6a61] hover:text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                            >
                              <History className="w-3 h-3" />
                              <span>Riwayat</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#eef2ee]">
              {filteredPayrolls.map((p, idx) => {
                const isPaid = p.payment_status === 'SUDAH_DIBAYAR';
                return (
                  <div key={p.id} className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] text-[#8ca393] font-mono mr-1.5">#{idx + 1}</span>
                        <span className="text-sm font-bold text-[#18251c]">{p.guide?.name || '-'}</span>
                        <p className="text-[11px] text-[#5d6a61] font-mono mt-0.5">
                          {p.period_code} ({formatShortDate(p.start_date)} – {formatShortDate(p.end_date)})
                        </p>
                      </div>
                      <span className="text-sm font-extrabold text-[#18251c] tabular-nums">
                        {formatCurrency(p.honor_amount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          isPaid
                            ? 'bg-[#e5f2ea] text-[#247844] ring-1 ring-inset ring-[#b9dec5]'
                            : 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80'
                        }`}
                      >
                        {p.payment_status}
                      </span>
                      <span className="text-[11px] text-[#5d6a61]">
                        {p.payment_date ? `Bayar: ${formatShortDate(p.payment_date)}` : 'Belum dibayar'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#eef2ee]">
                      {!isPaid ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openAmountModal(p, false)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#dce4dd] bg-white px-2.5 text-[11px] font-semibold text-[#18251c]"
                          >
                            <Edit3 className="w-3 h-3 text-[#247844]" />
                            <span>Input Honor</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openPayModal(p)}
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-[#247844] px-2.5 text-[11px] font-semibold text-white"
                          >
                            <CreditCard className="w-3 h-3" />
                            <span>Bayar</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openAmountModal(p, true)}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Koreksi</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenGuideHistory(p.guide_id)}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-[#dce4dd] bg-white px-2.5 text-[11px] font-semibold text-[#5d6a61]"
                      >
                        <History className="w-3 h-3" />
                        <span>Riwayat</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* MODAL BUAT PERIODE PENGGAJIAN BARU */}
      {showCreatePeriodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e6ece7] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844]">
                  <Calendar className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#18251c]">Buat Periode Penggajian Baru</h3>
                  <p className="text-[11px] text-[#5d6a61]">Periode mingguan (Senin – Minggu)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePeriodModal(false)}
                className="p-1.5 rounded-lg text-[#5d6a61] hover:bg-[#f4f7f4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePeriod} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Tanggal Mulai *</label>
                  <input
                    type="date"
                    required
                    value={periodForm.start_date}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPeriodForm((prev) => ({
                        ...prev,
                        start_date: val,
                        end_date: !prev.end_date || prev.end_date < val ? val : prev.end_date,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Tanggal Akhir *</label>
                  <input
                    type="date"
                    required
                    min={periodForm.start_date || undefined}
                    value={periodForm.end_date}
                    onChange={(e) => setPeriodForm((prev) => ({ ...prev, end_date: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Nama Periode (Opsional)</label>
                <input
                  type="text"
                  value={periodForm.label}
                  onChange={(e) => setPeriodForm((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="Contoh: Gaji Minggu 1 Desember"
                  className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Catatan Periode (Opsional)</label>
                <input
                  type="text"
                  value={periodForm.notes}
                  onChange={(e) => setPeriodForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Contoh: Periode liburan akhir tahun"
                  className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                />
              </div>

              <p className="text-[11px] text-[#5d6a61] leading-relaxed">
                Membuat periode baru tidak mengubah data atau riwayat pembayaran pada periode sebelumnya.
              </p>

              <div className="pt-2 border-t border-[#eef2ee] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreatePeriodModal(false)}
                  className="inline-flex h-8 items-center px-3.5 rounded-lg border border-[#dce4dd] bg-white font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingPeriod}
                  className="inline-flex h-8 items-center gap-1.5 px-4 rounded-lg bg-[#247844] font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creatingPeriod ? 'Membuat...' : 'Buat Periode'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL INPUT / KOREKSI HONOR MINGGUAN */}
      {editingPayroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e6ece7] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844]">
                  <Edit3 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#18251c]">
                    {amountForm.is_correction ? 'Koreksi Nominal Honor' : 'Input Honor Mingguan'}
                  </h3>
                  <p className="text-[11px] text-[#5d6a61]">
                    {editingPayroll.guide?.name} · {editingPayroll.period_code}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPayroll(null)}
                className="p-1.5 rounded-lg text-[#5d6a61] hover:bg-[#f4f7f4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAmount} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">
                  Nominal Honor Mingguan (Rp) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={amountForm.honor_amount}
                  onChange={(e) => setAmountForm((prev) => ({ ...prev, honor_amount: e.target.value }))}
                  placeholder="Masukkan nominal honor sesuai kebijakan"
                  className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs font-semibold text-[#18251c]"
                />
              </div>

              {amountForm.is_correction ? (
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">
                    Alasan Koreksi (Wajib Dicatat) *
                  </label>
                  <textarea
                    rows="2"
                    required
                    value={amountForm.correction_reason}
                    onChange={(e) => setAmountForm((prev) => ({ ...prev, correction_reason: e.target.value }))}
                    placeholder="Jelaskan alasan penyesuaian nominal yang tercatat pada riwayat"
                    className="w-full p-2.5 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Catatan (Opsional)</label>
                  <textarea
                    rows="2"
                    value={amountForm.notes}
                    onChange={(e) => setAmountForm((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="Catatan penggajian mingguan pemandu"
                    className="w-full p-2.5 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                  />
                </div>
              )}

              <div className="pt-2 border-t border-[#eef2ee] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPayroll(null)}
                  className="inline-flex h-8 items-center px-3.5 rounded-lg border border-[#dce4dd] bg-white font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAmount}
                  className="inline-flex h-8 items-center gap-1.5 px-4 rounded-lg bg-[#247844] font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{savingAmount ? 'Menyimpan...' : 'Simpan Nominal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI PEMBAYARAN HONOR */}
      {payingPayroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#e6ece7] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-lg bg-[#e5f2ea] text-[#247844]">
                  <CreditCard className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#18251c]">Konfirmasi Pembayaran Honor</h3>
                  <p className="text-[11px] text-[#5d6a61]">Ubah status menjadi SUDAH_DIBAYAR</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayingPayroll(null)}
                className="p-1.5 rounded-lg text-[#5d6a61] hover:bg-[#f4f7f4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayment} className="p-5 space-y-4 text-xs">
              <div className="rounded-xl border border-[#e6ece7] bg-[#f8fbf9] p-3.5 space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61]">Nama Pemandu</span>
                  <span className="font-bold text-[#18251c]">{payingPayroll.guide?.name || '-'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d6a61]">Periode</span>
                  <span className="font-mono font-semibold text-[#18251c]">
                    {payingPayroll.period_code} ({formatShortDate(payingPayroll.start_date)} – {formatShortDate(payingPayroll.end_date)})
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">
                  Nominal Honor Dibayarkan (Rp) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={payForm.honor_amount}
                  onChange={(e) => setPayForm((prev) => ({ ...prev, honor_amount: e.target.value }))}
                  placeholder="Masukkan nominal honor"
                  className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs font-bold text-[#18251c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Tanggal Pembayaran *</label>
                <input
                  type="date"
                  required
                  value={payForm.payment_date}
                  onChange={(e) => setPayForm((prev) => ({ ...prev, payment_date: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Metode Pembayaran *</label>
                <select
                  required
                  value={payForm.payment_method}
                  onChange={(e) => setPayForm((prev) => ({ ...prev, payment_method: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#dce4dd] bg-white text-xs text-[#18251c]"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Catatan Pembayaran (Opsional)</label>
                <textarea
                  rows="2"
                  value={payForm.notes}
                  onChange={(e) => setPayForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Contoh: Gaji mingguan diterima tunai"
                  className="w-full p-2.5 rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-xs text-[#18251c]"
                />
              </div>

              <div className="pt-2 border-t border-[#eef2ee] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingPayroll(null)}
                  className="inline-flex h-8 items-center px-3.5 rounded-lg border border-[#dce4dd] bg-white font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={confirmingPay}
                  className="inline-flex h-8 items-center gap-1.5 px-4 rounded-lg bg-[#247844] font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{confirmingPay ? 'Memproses...' : 'Konfirmasi Pembayaran'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RIWAYAT PENGGAJIAN MINGGUAN PEMANDU */}
      {historyData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl rounded-xl bg-white shadow-2xl border border-[#dce4dd] overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-4 border-b border-[#e6ece7] flex items-start justify-between gap-3 bg-white shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#247844]" />
                  <h3 className="text-base font-bold text-[#18251c]">
                    Riwayat Penggajian Mingguan {historyData.guide ? `— ${historyData.guide.name}` : ''}
                  </h3>
                </div>
                {historyData.guide && (
                  <p className="text-xs text-[#5d6a61] mt-0.5 font-mono">
                    {historyData.guide.guide_code} · {historyData.guide.phone}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="p-1.5 rounded-lg text-[#5d6a61] hover:bg-[#f4f7f4] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
              {loadingHistory || historyData.loading ? (
                <div className="py-10 text-center text-[#5d6a61]">Memuat riwayat penggajian...</div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-[#e6ece7] bg-[#fcfefc] p-3">
                      <span className="text-[10px] text-[#8ca393] block">Total Periode</span>
                      <span className="text-sm font-bold text-[#18251c]">
                        {historyData.summary?.periods_count || 0} Minggu
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#b9dec5] bg-[#f4faf6] p-3">
                      <span className="text-[10px] text-[#5d6a61] block">Sudah Dibayar</span>
                      <span className="text-sm font-bold text-[#247844] tabular-nums">
                        {formatCurrency(historyData.summary?.total_paid || 0)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <span className="text-[10px] text-amber-800 block">Belum Dibayar</span>
                      <span className="text-sm font-bold text-amber-800 tabular-nums">
                        {formatCurrency(historyData.summary?.total_unpaid || 0)}
                      </span>
                    </div>
                  </div>

                  {(historyData.payrolls || []).length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#dce4dd] p-6 text-center text-[#5d6a61]">
                      Belum ada catatan penggajian mingguan untuk pemandu ini.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {historyData.payrolls.map((pr) => (
                        <div key={pr.id} className="rounded-xl border border-[#dce4dd] bg-white p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-bold text-[#18251c]">{pr.period_code}</span>
                              <span className="text-[#5d6a61] ml-2">
                                ({formatShortDate(pr.start_date)} – {formatShortDate(pr.end_date)})
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-[#18251c] tabular-nums">
                                {formatCurrency(pr.honor_amount)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  pr.payment_status === 'SUDAH_DIBAYAR'
                                    ? 'bg-[#e5f2ea] text-[#247844]'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {pr.payment_status}
                              </span>
                            </div>
                          </div>

                          {pr.payment_date && (
                            <p className="text-[11px] text-[#5d6a61]">
                              Dibayar pada <strong>{formatShortDate(pr.payment_date)}</strong> via{' '}
                              <strong>{getMethodLabel(pr.payment_method)}</strong>
                              {pr.confirmed_by_name ? ` oleh ${pr.confirmed_by_name}` : ''}
                            </p>
                          )}

                          {(pr.histories || []).length > 0 && (
                            <div className="pt-2 border-t border-[#eef2ee] space-y-1.5">
                              <span className="text-[10px] uppercase tracking-wider text-[#8ca393] font-semibold block">
                                Riwayat Perubahan &amp; Pembayaran
                              </span>
                              {pr.histories.map((h) => (
                                <div key={h.id} className="text-[11px] text-[#5d6a61] flex flex-wrap justify-between gap-1 bg-[#fcfefc] px-2.5 py-1.5 rounded border border-[#eef2ee]">
                                  <div>
                                    <span className="font-semibold text-[#18251c]">{getActionLabel(h.action_type)}</span>
                                    {h.previous_amount !== null && h.new_amount !== null && h.previous_amount !== h.new_amount && (
                                      <span className="ml-1.5">
                                        ({formatCurrency(h.previous_amount)} → {formatCurrency(h.new_amount)})
                                      </span>
                                    )}
                                    {h.note && <span className="block text-[10px] text-[#5d6a61]">{h.note}</span>}
                                  </div>
                                  <span className="text-[10px] text-[#8ca393] shrink-0">
                                    {h.admin_name} · {formatTimestampWib(h.created_at)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[#e6ece7] bg-[#fcfefc] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setHistoryData(null)}
                className="inline-flex h-8 items-center px-3.5 rounded-lg border border-[#dce4dd] bg-white text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
