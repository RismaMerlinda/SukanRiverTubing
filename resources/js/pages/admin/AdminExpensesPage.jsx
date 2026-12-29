import React, { useState, useEffect, useCallback } from 'react';
import { AdminService } from '../../services/api';
import AdminGuideHonorPage from './AdminGuideHonorPage';
import {
  Coins,
  Plus,
  Search,
  RotateCcw,
  Eye,
  Edit2,
  XCircle,
  Tag,
  Wallet,
  Clock,
  CheckCircle2,
  AlertTriangle,
  X,
  Upload,
  History,
  ChevronLeft,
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

const STATUS_BADGE = {
  PAID: 'bg-[#e5f2ea] text-[#1e663a] border-[#b9dec5]',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200 line-through',
};

function formatRp(val) {
  return `Rp ${Number(val || 0).toLocaleString('id-ID')}`;
}

export default function AdminExpensesPage({ initialTab = 'expenses' }) {
  const [activeTab, setActiveTab] = useState(initialTab); // 'expenses' | 'payroll' | 'categories'
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, per_page: 20, total: 0 });
  const [summary, setSummary] = useState({
    total_paid: 0,
    total_pending: 0,
    paid_count: 0,
    pending_count: 0,
    cancelled_count: 0,
    total_records: 0,
    by_category: [],
  });
  const [guides, setGuides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    category_id: '',
    status: '',
    start_date: '',
    end_date: '',
    per_page: 20,
    page: 1,
  });

  // Modals: Add/Edit Expense
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [expForm, setExpForm] = useState({
    expense_date: new Date().toISOString().split('T')[0],
    category_id: '',
    title: '',
    description: '',
    quantity: '',
    unit_price: '',
    amount: '',
    payment_method: 'TUNAI',
    recipient_name: '',
    notes: '',
    status: 'PAID',
    guide_id: '',
    change_note: '',
  });
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  // Modal: Detail Expense
  const [detailExpense, setDetailExpense] = useState(null);
  const [detailProofUrl, setDetailProofUrl] = useState('');

  // Modal: Cancel Expense
  const [cancellingExpense, setCancellingExpense] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  // Modals: Category Add / Edit
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', description: '', is_active: true });
  const [savingCat, setSavingCat] = useState(false);

  const showToast = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [feedback]);

  const loadCategoriesAndGuides = useCallback(async () => {
    try {
      const [catRes, guideRes] = await Promise.all([
        AdminService.getExpenseCategories({ include_inactive: true }),
        AdminService.getGuides(),
      ]);
      if (catRes.data?.success) setCategories(catRes.data.data || []);
      if (guideRes.data?.success) setGuides(guideRes.data.data || []);
    } catch {
      // ignore
    }
  }, []);

  const loadExpenses = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const params = Object.fromEntries(
        Object.entries(filters).filter(([, v]) => v !== '' && v !== null && v !== undefined)
      );
      const res = await AdminService.getExpenses(params);
      if (res.data?.success) {
        setExpenses(res.data.data || []);
        if (res.data.meta) setMeta(res.data.meta);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch {
      if (!silent) showToast('error', 'Gagal memuat riwayat pengeluaran.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [filters, showToast]);

  useEffect(() => {
    loadCategoriesAndGuides();
  }, [loadCategoriesAndGuides]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const openCreateModal = () => {
    const defaultCat = categories.find((c) => c.is_active && c.code !== 'HONOR_PEMANDU') || categories.find((c) => c.is_active);
    setEditingExpense(null);
    setExpForm({
      expense_date: new Date().toISOString().split('T')[0],
      category_id: defaultCat?.id || '',
      title: '',
      description: '',
      quantity: '',
      unit_price: '',
      amount: '',
      payment_method: 'TUNAI',
      recipient_name: '',
      notes: '',
      status: 'PAID',
      guide_id: '',
      change_note: '',
    });
    setProofFile(null);
    setProofPreview('');
    setShowFormModal(true);
  };

  const openEditModal = (exp) => {
    setEditingExpense(exp);
    setExpForm({
      expense_date: exp.expense_date || new Date().toISOString().split('T')[0],
      category_id: exp.category_id || '',
      title: exp.title || '',
      description: exp.description || '',
      quantity: exp.quantity ?? '',
      unit_price: exp.unit_price ?? '',
      amount: exp.amount ?? '',
      payment_method: exp.payment_method || 'TUNAI',
      recipient_name: exp.recipient_name || '',
      notes: exp.notes || '',
      status: exp.status === 'PENDING' ? 'PENDING' : 'PAID',
      guide_id: exp.guide_id || '',
      change_note: '',
    });
    setProofFile(null);
    setProofPreview('');
    setShowFormModal(true);
  };

  const handleQtyOrPriceChange = (field, val) => {
    setExpForm((prev) => {
      const next = { ...prev, [field]: val };
      const q = Number(next.quantity);
      const u = Number(next.unit_price);
      if (q > 0 && u >= 0 && next.quantity !== '' && next.unit_price !== '') {
        next.amount = String(q * u);
      }
      return next;
    });
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Ukuran file bukti maksimal 5 MB.');
      return;
    }
    setProofFile(file);
    if (file.type.startsWith('image/')) {
      setProofPreview(URL.createObjectURL(file));
    } else {
      setProofPreview('');
    }
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    try {
      setSavingExp(true);
      const fd = new FormData();
      Object.entries(expForm).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) {
          fd.append(k, String(v));
        }
      });
      if (proofFile) {
        fd.append('proof', proofFile);
      }

      if (editingExpense) {
        await AdminService.updateExpense(editingExpense.id, fd);
        showToast('success', 'Transaksi pengeluaran berhasil diperbarui.');
      } else {
        await AdminService.createExpense(fd);
        showToast('success', 'Transaksi pengeluaran baru berhasil dicatat.');
      }

      setShowFormModal(false);
      await loadExpenses(true);
      await loadCategoriesAndGuides();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal menyimpan pengeluaran.');
    } finally {
      setSavingExp(false);
    }
  };

  const openDetailModal = async (exp) => {
    setDetailProofUrl('');
    setDetailExpense(exp);
    try {
      const res = await AdminService.getExpenseDetail(exp.id);
      if (res.data?.success) {
        const fresh = res.data.data;
        setDetailExpense(fresh);
        if (fresh.proof_path && !String(fresh.proof_file || '').toLowerCase().endsWith('.pdf')) {
          const url = await AdminService.fetchExpenseProofUrl(fresh.id).catch(() => '');
          if (url) setDetailProofUrl(url);
        }
      }
    } catch {
      // ignore
    }
  };

  const handleConfirmCancel = async (e) => {
    e.preventDefault();
    if (!cancellingExpense || !cancelReason.trim()) return;
    try {
      setCancelBusy(true);
      await AdminService.cancelExpense(cancellingExpense.id, cancelReason.trim());
      showToast('success', `Transaksi ${cancellingExpense.transaction_number} dibatalkan.`);
      setCancellingExpense(null);
      setCancelReason('');
      await loadExpenses(true);
      await loadCategoriesAndGuides();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal membatalkan pengeluaran.');
    } finally {
      setCancelBusy(false);
    }
  };

  const openCategoryModal = (cat = null) => {
    setEditingCat(cat);
    setCatForm({
      name: cat?.name || '',
      description: cat?.description || '',
      is_active: cat ? Boolean(cat.is_active) : true,
    });
    setShowCatModal(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    try {
      setSavingCat(true);
      if (editingCat) {
        await AdminService.updateExpenseCategory(editingCat.id, catForm);
        showToast('success', 'Kategori pengeluaran diperbarui.');
      } else {
        await AdminService.createExpenseCategory(catForm);
        showToast('success', 'Kategori pengeluaran baru ditambahkan.');
      }
      setShowCatModal(false);
      await loadCategoriesAndGuides();
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal menyimpan kategori.');
    } finally {
      setSavingCat(false);
    }
  };

  const activeCategories = categories.filter((c) => c.is_active);
  const selectedCatObj = categories.find((c) => c.id === expForm.category_id);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-[#18251c]">Pengeluaran</h2>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#247844] px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1e663a] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Tambah Pengeluaran</span>
        </button>
      </div>

      {/* Feedback Toast */}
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

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#dce4dd] bg-white p-1 w-fit">
        {[
          { key: 'expenses', label: 'Riwayat', icon: Wallet },
          { key: 'payroll', label: 'Honor Pemandu', icon: Users2 },
          { key: 'categories', label: 'Kategori', icon: Tag },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                active ? 'bg-[#142c1f] text-white' : 'text-[#5d6a61] hover:bg-[#f4f7f4] hover:text-[#18251c]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: RIWAYAT PENGELUARAN                                             */}
      {/* ===================================================================== */}
      {activeTab === 'expenses' && (
        <div className="space-y-3.5">
          {/* Summary KPI */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#dce4dd] bg-white px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#5d6a61]">Total Pengeluaran</p>
                <p className="text-lg font-extrabold text-[#142c1f] mt-0.5 tabular-nums whitespace-nowrap">{formatRp(summary.total_paid)}</p>
              </div>
              <span className="w-8 h-8 rounded-lg bg-[#e5f2ea] text-[#247844] flex items-center justify-center shrink-0">
                <Coins className="w-4 h-4" />
              </span>
            </div>

            <div className="rounded-xl border border-[#dce4dd] bg-white px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#5d6a61]">Belum Dibayar</p>
                <p className="text-lg font-extrabold text-amber-700 mt-0.5 tabular-nums whitespace-nowrap">{formatRp(summary.total_pending)}</p>
              </div>
              <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </span>
            </div>

            <div className="rounded-xl border border-[#dce4dd] bg-white px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#5d6a61]">Total Transaksi</p>
                <p className="text-lg font-extrabold text-[#18251c] mt-0.5 tabular-nums whitespace-nowrap">{summary.total_records}</p>
              </div>
              <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <History className="w-4 h-4" />
              </span>
            </div>
          </div>

          {/* Compact Ringkasan per Kategori */}
          {summary.by_category?.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {summary.by_category.map((cat) => (
                <button
                  key={cat.category_id}
                  type="button"
                  onClick={() =>
                    setFilters((p) => ({
                      ...p,
                      category_id: p.category_id === cat.category_id ? '' : cat.category_id,
                      page: 1,
                    }))
                  }
                  title={`${cat.name}: ${cat.transaction_count} transaksi`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition-all cursor-pointer whitespace-nowrap ${
                    filters.category_id === cat.category_id
                      ? 'border-[#247844] bg-[#e5f2ea] text-[#142c1f] font-bold'
                      : 'border-[#dce4dd] bg-white text-[#5d6a61] hover:border-[#b9dec5]'
                  }`}
                >
                  <span>{cat.name}:</span>
                  <strong className="text-[#18251c] tabular-nums">{formatRp(cat.total_amount)}</strong>
                </button>
              ))}
            </div>
          )}

          {/* Filters */}
          <div className="rounded-xl border border-[#dce4dd] bg-white p-3 flex flex-wrap items-center gap-2 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#5d6a61] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari transaksi, keperluan, penerima..."
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
                className="w-full h-9 rounded-lg border border-[#dce4dd] pl-8 pr-3 text-[#18251c]"
              />
            </div>
            <select
              value={filters.category_id}
              onChange={(e) => setFilters((p) => ({ ...p, category_id: e.target.value, page: 1 }))}
              aria-label="Filter kategori"
              className="h-9 rounded-lg border border-[#dce4dd] px-2.5 bg-white text-[#18251c]"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Dari tanggal"
              value={filters.start_date}
              onChange={(e) => setFilters((p) => ({ ...p, start_date: e.target.value, page: 1 }))}
              className="h-9 rounded-lg border border-[#dce4dd] px-2.5 text-[#18251c]"
            />
            <input
              type="date"
              aria-label="Sampai tanggal"
              value={filters.end_date}
              onChange={(e) => setFilters((p) => ({ ...p, end_date: e.target.value, page: 1 }))}
              className="h-9 rounded-lg border border-[#dce4dd] px-2.5 text-[#18251c]"
            />
            <select
              value={filters.status}
              onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
              aria-label="Filter status"
              className="h-9 rounded-lg border border-[#dce4dd] px-2.5 bg-white text-[#18251c]"
            >
              <option value="">Semua Status</option>
              <option value="PAID">Lunas</option>
              <option value="PENDING">Belum Dibayar</option>
              <option value="CANCELLED">Dibatalkan</option>
            </select>
            <button
              type="button"
              onClick={() => setFilters({ search: '', category_id: '', status: '', start_date: '', end_date: '', per_page: 20, page: 1 })}
              className="h-9 rounded-lg border border-[#dce4dd] px-2.5 text-[#5d6a61] hover:bg-[#f4f7f4] cursor-pointer whitespace-nowrap"
              title="Reset Filter"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Expenses Table */}
          <div className="rounded-2xl border border-[#dce4dd] bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#fcfefc] text-[11px] uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">No. Transaksi &amp; Tgl</th>
                    <th className="py-3 px-4 font-semibold">Kategori</th>
                    <th className="py-3 px-4 font-semibold">Nama / Keperluan</th>
                    <th className="py-3 px-4 font-semibold">Penerima &amp; Metode</th>
                    <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2ee]">
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-[#5d6a61]">Memuat data pengeluaran...</td>
                    </tr>
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-[#5d6a61]">
                        Belum ada catatan pengeluaran sesuai filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#fcfefc]">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-[#142c1f]">{exp.transaction_number}</div>
                          <div className="text-[11px] text-[#5d6a61]">{exp.expense_date}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex rounded-md bg-[#f4f7f4] border border-[#dce4dd] px-2 py-0.5 text-[11px] font-semibold text-[#18251c]">
                            {exp.category?.name || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-bold text-[#18251c]">{exp.title}</div>
                          {exp.description && (
                            <div className="text-[11px] text-[#5d6a61] truncate" title={exp.description}>
                              {exp.description}
                            </div>
                          )}
                          {exp.quantity && exp.unit_price ? (
                            <div className="text-[10px] text-[#247844] font-medium">
                              {exp.quantity} × {formatRp(exp.unit_price)}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#18251c]">{exp.recipient_name || '-'}</div>
                          <div className="text-[11px] text-[#5d6a61]">{exp.payment_method}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-extrabold text-[#18251c] whitespace-nowrap tabular-nums">
                          {formatRp(exp.amount)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_BADGE[exp.status] || 'bg-gray-100'}`}>
                            {exp.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(exp)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] px-2 py-1 font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Detail
                          </button>
                          {exp.status !== 'CANCELLED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(exp)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] px-2 py-1 font-semibold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => { setCancellingExpense(exp); setCancelReason(''); }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Batal
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-[#dce4dd] bg-[#fcfefc] flex items-center justify-between text-xs text-[#5d6a61]">
              <span>
                Halaman <strong>{meta.current_page}</strong> dari <strong>{meta.last_page}</strong> ({meta.total} transaksi)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={meta.current_page <= 1}
                  onClick={() => setFilters((p) => ({ ...p, page: Math.max(1, p.page - 1) }))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] bg-white px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={meta.current_page >= meta.last_page}
                  onClick={() => setFilters((p) => ({ ...p, page: Math.min(meta.last_page, p.page + 1) }))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] bg-white px-2.5 py-1 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: INTEGRATED WEEKLY GUIDE PAYROLL                                 */}
      {/* ===================================================================== */}
      {activeTab === 'payroll' && (
        <AdminGuideHonorPage
          embedded
          onPayrollSynced={() => {
            loadExpenses(true);
            loadCategoriesAndGuides();
          }}
        />
      )}

      {/* ===================================================================== */}
      {/* TAB 3: EXPENSE CATEGORIES MANAGEMENT                                   */}
      {/* ===================================================================== */}
      {activeTab === 'categories' && (
        <div className="space-y-3">
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => openCategoryModal(null)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#247844] px-3.5 text-xs font-semibold text-white hover:bg-[#1e663a] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Kategori
            </button>
          </div>

          <div className="rounded-2xl border border-[#dce4dd] bg-white overflow-hidden shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#fcfefc] text-[11px] uppercase tracking-wider text-[#5d6a61] border-b border-[#dce4dd]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Kode</th>
                  <th className="py-3 px-4 font-semibold">Nama Kategori</th>
                  <th className="py-3 px-4 font-semibold">Keterangan</th>
                  <th className="py-3 px-4 font-semibold text-right">Realisasi</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2ee]">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#fcfefc]">
                    <td className="py-3 px-4 font-mono font-bold text-[#142c1f]">{cat.code}</td>
                    <td className="py-3 px-4 font-bold text-[#18251c]">{cat.name}</td>
                    <td className="py-3 px-4 text-[#5d6a61]">{cat.description || '-'}</td>
                    <td className="py-3 px-4 text-right font-bold text-[#18251c]">
                      {formatRp(cat.paid_total || 0)}
                      <span className="block text-[10px] font-normal text-[#8ca393]">{cat.paid_count || 0} transaksi</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${cat.is_active ? 'bg-[#e5f2ea] text-[#247844]' : 'bg-gray-100 text-gray-500'}`}>
                        {cat.is_active ? 'AKTIF' : 'NONAKTIF'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openCategoryModal(cat)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#dce4dd] px-2.5 py-1 font-semibold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT PENGELUARAN */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <div>
                <h3 className="text-sm font-bold text-[#18251c]">
                  {editingExpense ? `Edit Pengeluaran (${editingExpense.transaction_number})` : 'Catat Pengeluaran Operasional Baru'}
                </h3>
                <p className="text-[11px] text-[#5d6a61]">
                  {editingExpense ? 'Perubahan tercatat otomatis dalam riwayat audit transaksi.' : 'Nomor transaksi EXP-YYMMDD-XXX akan dibuat otomatis.'}
                </p>
              </div>
              <button onClick={() => setShowFormModal(false)} className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-6 space-y-3.5 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Tanggal Pengeluaran *</label>
                  <input
                    type="date"
                    required
                    value={expForm.expense_date}
                    onChange={(e) => setExpForm({ ...expForm, expense_date: e.target.value })}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Kategori Pengeluaran *</label>
                  <select
                    required
                    value={expForm.category_id}
                    onChange={(e) => setExpForm({ ...expForm, category_id: e.target.value })}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 bg-white text-[#18251c]"
                  >
                    <option value="">-- Pilih Kategori --</option>
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedCatObj?.code === 'HONOR_PEMANDU' && (
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Pilih Pemandu (Opsional)</label>
                  <select
                    value={expForm.guide_id}
                    onChange={(e) => {
                      const g = guides.find((x) => x.id === e.target.value);
                      setExpForm((p) => ({
                        ...p,
                        guide_id: e.target.value,
                        recipient_name: g ? g.name : p.recipient_name,
                      }));
                    }}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 bg-white text-[#18251c]"
                  >
                    <option value="">-- Pilih Pemandu --</option>
                    {guides.map((g) => (
                      <option key={g.id} value={g.id}>{g.guide_code} - {g.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Nama / Keperluan Pengeluaran *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Pembelian 5 ban dalam R14 / BBM Pickup Antar-Jemput"
                  value={expForm.title}
                  onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Keterangan Detail Barang / Jasa</label>
                <textarea
                  rows="2"
                  placeholder="Rincian barang, jasa, atau kebutuhan yang dibayarkan..."
                  value={expForm.description}
                  onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Jumlah (Opsional)</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Qty"
                    value={expForm.quantity}
                    onChange={(e) => handleQtyOrPriceChange('quantity', e.target.value)}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Harga Satuan (Opsional)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Rp"
                    value={expForm.unit_price}
                    onChange={(e) => handleQtyOrPriceChange('unit_price', e.target.value)}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Total Nominal (Rp) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="Total Rp"
                    value={expForm.amount}
                    onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                    className="w-full rounded-xl border border-[#247844] bg-[#f7faf8] px-3 py-2 font-bold text-[#142c1f]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Metode Pembayaran</label>
                  <select
                    value={expForm.payment_method}
                    onChange={(e) => setExpForm({ ...expForm, payment_method: e.target.value })}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 bg-white text-[#18251c]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Penerima / Vendor</label>
                  <input
                    type="text"
                    placeholder="Nama toko / pemandu / pihak"
                    value={expForm.recipient_name}
                    onChange={(e) => setExpForm({ ...expForm, recipient_name: e.target.value })}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Status Pembayaran</label>
                  <select
                    value={expForm.status}
                    onChange={(e) => setExpForm({ ...expForm, status: e.target.value })}
                    className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 bg-white text-[#18251c]"
                  >
                    <option value="PAID">Sudah Dibayar (PAID)</option>
                    <option value="PENDING">Belum Dibayar (PENDING)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Unggah Bukti Transaksi / Nota (Opsional)</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#dce4dd] bg-[#f7faf8] px-3 py-2 font-semibold text-[#18251c] hover:bg-[#e5f2ea] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#247844]" />
                    <span>{proofFile ? proofFile.name : 'Pilih Foto Nota / PDF (Maks 5 MB)'}</span>
                    <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" className="hidden" onChange={handleFileChange} />
                  </label>
                  {proofPreview && <img src={proofPreview} alt="Preview nota" className="h-12 w-12 object-cover rounded-lg border" />}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Catatan Tambahan</label>
                <input
                  type="text"
                  placeholder="Catatan operasional opsional..."
                  value={expForm.notes}
                  onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>

              {editingExpense && (
                <div>
                  <label className="block font-semibold text-[#18251c] mb-1">Alasan Perubahan (Audit Log)</label>
                  <input
                    type="text"
                    placeholder="Contoh: Koreksi jumlah atau tanggal nota"
                    value={expForm.change_note}
                    onChange={(e) => setExpForm({ ...expForm, change_note: e.target.value })}
                    className="w-full rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-[#18251c]"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#dce4dd]">
                <button type="button" onClick={() => setShowFormModal(false)} className="px-4 py-2 rounded-xl border border-[#dce4dd] text-[#5d6a61]">
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingExp}
                  className="px-5 py-2 rounded-xl bg-[#247844] text-white font-semibold hover:bg-[#1e663a] cursor-pointer disabled:opacity-50"
                >
                  {savingExp ? 'Menyimpan...' : editingExpense ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DETAIL PENGELUARAN & RIWAYAT */}
      {detailExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden my-8">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <div>
                <h3 className="text-sm font-bold text-[#18251c]">Detail Transaksi {detailExpense.transaction_number}</h3>
                <p className="text-[11px] text-[#5d6a61]">{detailExpense.category?.name} · {detailExpense.expense_date}</p>
              </div>
              <button onClick={() => setDetailExpense(null)} className="p-1 text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#f7faf8] border border-[#dce4dd]">
                <div>
                  <span className="text-[#5d6a61] block">Keperluan</span>
                  <strong className="text-[#18251c]">{detailExpense.title}</strong>
                </div>
                <div className="text-right">
                  <span className="text-[#5d6a61] block">Nominal</span>
                  <strong className="text-base text-[#142c1f]">{formatRp(detailExpense.amount)}</strong>
                </div>
                <div>
                  <span className="text-[#5d6a61] block">Penerima / Pihak Terkait</span>
                  <strong className="text-[#18251c]">{detailExpense.recipient_name || '-'}</strong>
                </div>
                <div className="text-right">
                  <span className="text-[#5d6a61] block">Metode &amp; Status</span>
                  <strong className="text-[#18251c]">{detailExpense.payment_method} · {detailExpense.status}</strong>
                </div>
              </div>

              {detailExpense.description && (
                <div>
                  <span className="font-bold text-[#5d6a61] block mb-1">Keterangan Detail</span>
                  <p className="p-3 rounded-xl border border-[#dce4dd] text-[#18251c]">{detailExpense.description}</p>
                </div>
              )}

              {detailProofUrl && (
                <div>
                  <span className="font-bold text-[#5d6a61] block mb-1">Bukti / Nota Transaksi</span>
                  <img src={detailProofUrl} alt="Bukti nota" className="max-h-56 rounded-xl border border-[#dce4dd] mx-auto" />
                </div>
              )}

              {detailExpense.cancel_reason && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
                  <strong>Alasan Pembatalan:</strong> {detailExpense.cancel_reason}
                </div>
              )}

              <div>
                <span className="font-bold text-[#18251c] block mb-2">Riwayat Perubahan</span>
                <div className="border border-[#dce4dd] rounded-xl divide-y divide-[#eef2ee]">
                  {(detailExpense.histories || []).map((h) => (
                    <div key={h.id} className="p-2.5 flex items-start justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#142c1f]">{h.action_type}</span>
                        <span className="text-[#5d6a61] ml-1.5">oleh {h.admin_name}</span>
                        <p className="text-[11px] text-[#5d6a61] mt-0.5">{h.note}</p>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-[#247844] shrink-0">
                        {formatRp(h.new_amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BATALKAN PENGELUARAN */}
      {cancellingExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-rose-700">Batalkan Transaksi {cancellingExpense.transaction_number}</h3>
              <button onClick={() => setCancellingExpense(null)} className="p-1 text-[#5d6a61] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmCancel} className="p-6 space-y-4 text-xs">
              <p className="text-[#5d6a61]">
                Transaksi <strong>{cancellingExpense.title}</strong> senilai <strong>{formatRp(cancellingExpense.amount)}</strong> akan ditandai dibatalkan dan dikeluarkan dari total laporan keuangan.
              </p>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Alasan Pembatalan *</label>
                <textarea
                  rows="3"
                  required
                  placeholder="Tuliskan alasan pembatalan transaksi ini..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setCancellingExpense(null)} className="px-4 py-2 rounded-xl border border-[#dce4dd]">
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={cancelBusy}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-50"
                >
                  {cancelBusy ? 'Memproses...' : 'Konfirmasi Batalkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KATEGORI */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-[#dce4dd] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#dce4dd] bg-[#fcfefc]">
              <h3 className="text-sm font-bold text-[#18251c]">
                {editingCat ? `Edit Kategori (${editingCat.name})` : 'Tambah Kategori Pengeluaran'}
              </h3>
              <button onClick={() => setShowCatModal(false)} className="p-1 text-[#5d6a61] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Nama Kategori *</label>
                <input
                  type="text"
                  required
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#18251c] mb-1">Deskripsi</label>
                <textarea
                  rows="2"
                  value={catForm.description}
                  onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                  className="w-full rounded-xl border border-[#dce4dd] px-3 py-2 text-[#18251c]"
                />
              </div>
              {editingCat?.code !== 'HONOR_PEMANDU' && (
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#18251c]">
                  <input
                    type="checkbox"
                    checked={catForm.is_active}
                    onChange={(e) => setCatForm({ ...catForm, is_active: e.target.checked })}
                  />
                  <span>Kategori Aktif</span>
                </label>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCatModal(false)} className="px-4 py-2 rounded-xl border border-[#dce4dd]">
                  Batal
                </button>
                <button type="submit" disabled={savingCat} className="px-4 py-2 rounded-xl bg-[#247844] text-white font-semibold cursor-pointer">
                  {savingCat ? 'Menyimpan...' : 'Simpan Kategori'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
