import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  PAYMENT_FILTER_OPTIONS,
  PRIMARY_GROUPING_TABS,
  formatShortDate,
  getGroupingStatusLabel,
  getPaymentStatusCode,
  getReadinessBadgeStyle,
  getStatusBadgeStyle,
} from '../../components/admin/grouping/groupingUtils';
import GroupDetailModal from '../../components/admin/grouping/GroupDetailModal';
import AssignGuideModal from '../../components/admin/grouping/AssignGuideModal';
import CreateGroupModal from '../../components/admin/grouping/CreateGroupModal';
import SelectDropdown from '../../components/admin/grouping/SelectDropdown';
import {
  Users2,
  Plus,
  RefreshCw,
  Search,
  RotateCcw,
  Calendar,
  CheckCircle2,
  Play,
  Eye,
  Compass,
  Sparkles,
  Inbox,
  AlertTriangle,
  Wallet,
  X,
  ChevronRight,
  Clock,
  CheckSquare,
} from 'lucide-react';

function resolveGroupStatusCode(group) {
  if (!group) return 'MENUNGGU_PENGELOMPOKAN';
  if (group.status === 'BATAL') return 'BATAL';
  if (group.progress_status === 'DONE' || group.status === 'SELESAI') return 'SELESAI';
  const total = Number(group.total_participants || 0);
  if (total >= 7 || group.status === 'KELOMPOK_LENGKAP' || group.status === 'LENGKAP') {
    return 'KELOMPOK_LENGKAP';
  }
  return 'MENUNGGU_PENGELOMPOKAN';
}

function resolveGroupCategory(code) {
  if (code === 'BATAL') return 'Batal';
  if (code === 'SELESAI') return 'Selesai';
  if (code === 'KELOMPOK_LENGKAP') return 'Lengkap';
  return 'Menunggu';
}

export default function AdminGroupingPage() {
  const [groups, setGroups] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [guides, setGuides] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState('');
  const [guideFilter, setGuideFilter] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [boardAlertFilter, setBoardAlertFilter] = useState(''); // '' | 'NEW' | 'OVERDUE'

  // Feedback toast & modals
  const [feedback, setFeedback] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [detailGroupId, setDetailGroupId] = useState(null);
  const [assignGuideGroupId, setAssignGuideGroupId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const showToast = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const loadAll = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const [groupsRes, resRes, schedRes, guidesRes, recRes] = await Promise.all([
        AdminService.getGroups(),
        AdminService.getReservations({ per_page: 500 }),
        AdminService.getSchedules(),
        AdminService.getGuides(),
        AdminService.getGroupRecommendations(),
      ]);

      if (groupsRes.data?.success) setGroups(groupsRes.data.data || []);
      if (resRes.data?.success) setReservations(resRes.data.data || []);
      if (schedRes.data?.success) setSchedules(schedRes.data.data || []);
      if (guidesRes.data?.success) setGuides(guidesRes.data.data || []);
      if (recRes.data?.success) setRecommendations(recRes.data.data || []);
    } catch {
      if (!silent) showToast('error', 'Gagal memuat data pengelompokan.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtime(
    ['reservation.confirmed', 'payment.updated', 'schedule.capacity.updated', 'reservation.cancelled', 'reservation.expired'],
    () => {
      loadAll(true);
    }
  );

  const timeOptions = useMemo(() => {
    const baseTimes = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00'];
    const set = new Set(baseTimes);
    schedules.forEach((s) => {
      if (s.time) set.add(s.time);
    });
    return Array.from(set).sort();
  }, [schedules]);

  const hasActiveFilters = Boolean(
    search.trim() || paymentFilter || dateFilter || timeFilter || guideFilter || boardAlertFilter
  );

  const handleResetFilters = () => {
    setSearch('');
    setPaymentFilter('');
    setDateFilter('');
    setTimeFilter('');
    setGuideFilter('');
    setBoardAlertFilter('');
    setActiveTab('All');
  };

  // Groups matching search & secondary dropdown filters, sorted by departure date, time, and group_code
  const groupsMatchingToolbar = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups
      .filter((g) => {
        if (dateFilter && g.schedule?.date !== dateFilter) return false;
        if (timeFilter && g.schedule?.time !== timeFilter) return false;

        if (guideFilter === 'UNASSIGNED') {
          if (g.active_assignment?.guide_id) return false;
        } else if (guideFilter) {
          if (g.active_assignment?.guide_id !== guideFilter) return false;
        }

        if (paymentFilter) {
          const matchesPayment = (g.members || []).some(
            (m) => m.reservation && getPaymentStatusCode(m.reservation) === paymentFilter
          );
          if (!matchesPayment) return false;
        }

        if (q) {
          const memberText = (g.members || [])
            .map((m) => `${m.reservation?.reservation_code || ''} ${m.reservation?.name || ''}`)
            .join(' ');
          const guideName = g.active_assignment?.guide?.name || '';
          const haystack = `${g.group_code || ''} ${memberText} ${guideName}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const keyA = `${a.schedule?.date || '9999-99-99'} ${a.schedule?.time || '99:99'} ${a.group_code || ''}`;
        const keyB = `${b.schedule?.date || '9999-99-99'} ${b.schedule?.time || '99:99'} ${b.group_code || ''}`;
        return keyA.localeCompare(keyB);
      });
  }, [groups, search, paymentFilter, dateFilter, timeFilter, guideFilter]);

  const summaryStats = useMemo(() => {
    let waiting = 0;
    let complete = 0;
    let done = 0;
    let cancelled = 0;
    let activeTotal = 0;

    groupsMatchingToolbar.forEach((g) => {
      const code = resolveGroupStatusCode(g);
      if (code === 'BATAL') {
        cancelled += 1;
        return;
      }
      activeTotal += 1;
      if (code === 'MENUNGGU_PENGELOMPOKAN') waiting += 1;
      else if (code === 'KELOMPOK_LENGKAP') complete += 1;
      else if (code === 'SELESAI') done += 1;
    });

    return {
      total: activeTotal,
      allIncludingCancelled: groupsMatchingToolbar.length,
      waiting,
      complete,
      done,
      cancelled,
    };
  }, [groupsMatchingToolbar]);

  const tabCounts = useMemo(
    () => ({
      All: summaryStats.total,
      Menunggu: summaryStats.waiting,
      Lengkap: summaryStats.complete,
      Selesai: summaryStats.done,
      Batal: summaryStats.cancelled,
    }),
    [summaryStats]
  );

  // Cards list filtered by primary status tab (All shows active & done groups; Batal tab shows cancelled groups)
  const filteredGroups = useMemo(() => {
    if (activeTab === 'All') {
      return groupsMatchingToolbar.filter((g) => resolveGroupStatusCode(g) !== 'BATAL');
    }
    return groupsMatchingToolbar.filter(
      (g) => resolveGroupCategory(resolveGroupStatusCode(g)) === activeTab
    );
  }, [groupsMatchingToolbar, activeTab]);

  // Active groups (non-BATAL) for Kanban Progress Board
  const activeBoardSource = useMemo(
    () => groupsMatchingToolbar.filter((g) => resolveGroupStatusCode(g) !== 'BATAL'),
    [groupsMatchingToolbar]
  );

  const newAlertCount = useMemo(
    () => activeBoardSource.filter((g) => g.progress_status === 'NEW').length,
    [activeBoardSource]
  );

  const overdueAlertCount = useMemo(
    () => activeBoardSource.filter((g) => g.condition_status === 'OVERDUE').length,
    [activeBoardSource]
  );

  const boardGroups = useMemo(() => {
    if (boardAlertFilter === 'NEW') {
      return activeBoardSource.filter((g) => g.progress_status === 'NEW');
    }
    if (boardAlertFilter === 'OVERDUE') {
      return activeBoardSource.filter((g) => g.condition_status === 'OVERDUE');
    }
    return activeBoardSource;
  }, [activeBoardSource, boardAlertFilter]);

  const columns = useMemo(
    () => [
      {
        key: 'NEW',
        title: 'TERBARU',
        dotClass: 'bg-sky-500',
        subtitle: 'Belum diproses admin',
        items: boardGroups.filter((g) => g.progress_status === 'NEW'),
      },
      {
        key: 'IN_PROGRESS',
        title: 'SEDANG DIPROSES',
        dotClass: 'bg-amber-500',
        subtitle: 'Sedang ditangani operasional',
        items: boardGroups.filter((g) => g.progress_status === 'IN_PROGRESS'),
      },
      {
        key: 'DONE',
        title: 'SELESAI',
        dotClass: 'bg-[#247844]',
        subtitle: 'Selesai dan terkonfirmasi',
        items: boardGroups.filter((g) => g.progress_status === 'DONE'),
      },
    ],
    [boardGroups]
  );

  const filteredRecommendations = useMemo(() => {
    return recommendations.filter((rec) => {
      if (dateFilter && rec.schedule?.date !== dateFilter) return false;
      if (timeFilter && rec.schedule?.time !== timeFilter) return false;
      return true;
    });
  }, [recommendations, dateFilter, timeFilter]);

  const unassignedReservations = useMemo(
    () => reservations.filter((r) => !r.group_member),
    [reservations]
  );

  const detailGroup = useMemo(
    () => groups.find((g) => g.id === detailGroupId) || null,
    [groups, detailGroupId]
  );

  const assignGuideGroup = useMemo(
    () => groups.find((g) => g.id === assignGuideGroupId) || null,
    [groups, assignGuideGroupId]
  );

  const handleGroupProgressAction = async (group, targetProgress, successMessage) => {
    if (busyId) return;
    try {
      setBusyId(group.id);
      await AdminService.updateGroupStatus(group.id, { progress_status: targetProgress });
      showToast('success', successMessage);
      await loadAll(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal memperbarui progress kelompok.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyRecommendation = async (rec) => {
    if (busyId) return;
    try {
      setBusyId(rec.id);
      const res = await AdminService.applyGroupRecommendation({
        schedule_id: rec.schedule_id,
        target_group_id: rec.target_group_id || null,
        reservation_ids: rec.reservation_ids,
      });
      const groupCode = res.data?.data?.group_code || 'Kelompok';
      showToast('success', `Rekomendasi diterapkan ke ${groupCode}.`);
      await loadAll(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal menerapkan rekomendasi.');
    } finally {
      setBusyId(null);
    }
  };

  const statCards = [
    {
      label: 'Total Kelompok',
      value: summaryStats.total,
      hint: 'Kelompok aktif & selesai',
      icon: Users2,
      iconBg: 'bg-[#f4f7f4] text-[#18251c]',
    },
    {
      label: 'Menunggu Pengelompokan',
      value: summaryStats.waiting,
      hint: 'Belum mencapai 7 peserta',
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Kelompok Lengkap',
      value: summaryStats.complete,
      hint: 'Minimal 7 peserta terpenuhi',
      icon: CheckSquare,
      iconBg: 'bg-[#e5f2ea] text-[#247844]',
    },
    {
      label: 'Selesai',
      value: summaryStats.done,
      hint: 'Keberangkatan telah selesai',
      icon: CheckCircle2,
      iconBg: 'bg-slate-100 text-slate-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. COMPACT PAGE HEADER */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#e6ece7] pb-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11px] font-medium text-[#5d6a61] mb-1">
            <Link to="/admin/dashboard" className="hover:text-[#18251c] transition-colors">
              Admin Portal
            </Link>
            <ChevronRight className="w-3 h-3 text-[#8ca393]" />
            <span>Operasional</span>
            <ChevronRight className="w-3 h-3 text-[#8ca393]" />
            <span className="text-[#18251c] font-semibold">Pengelompokan</span>
          </nav>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#18251c] leading-tight">
            Pengelompokan Keberangkatan
          </h2>
          <p className="text-xs text-[#5d6a61] mt-0.5">
            Kelola kelompok peserta berdasarkan jadwal, kapasitas minimal 7 orang, dan penugasan pemandu.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadAll(true)}
            disabled={refreshing || loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-50 cursor-pointer whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#5d6a61] ${refreshing ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            disabled={schedules.filter((s) => s.status !== 'TIDAK_AKTIF').length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#247844] px-3.5 text-xs font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Pengelompokan</span>
          </button>
        </div>
      </header>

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

      {/* 2. FOUR SIMPLE STAT CARDS */}
      <section aria-label="Ringkasan pengelompokan" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-[#dce4dd] bg-white p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#5d6a61] leading-snug">{card.label}</p>
                <p className="text-2xl font-bold text-[#18251c] tabular-nums mt-1 leading-none">
                  {card.value}
                </p>
                <p className="text-[11px] text-[#8ca393] mt-1.5">{card.hint}</p>
              </div>
              <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}>
                <Icon className="w-4 h-4" />
              </span>
            </div>
          );
        })}
      </section>

      {/* 3. TWO-TIER CLEAN FILTER SECTION */}
      <section className="rounded-xl border border-[#dce4dd] bg-white p-3.5 space-y-3">
        {/* Row 1: Primary Grouping Status Filter Tabs + Search + Reset */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="max-w-full overflow-x-auto no-scrollbar">
            <div
              role="tablist"
              aria-label="Filter status kelompok"
              className="inline-flex min-w-max items-center gap-1 rounded-lg border border-[#dce4dd] bg-[#f6f9f7] p-1"
            >
              {PRIMARY_GROUPING_TABS.map((tab) => {
                const isActive = activeTab === tab.key;
                const count = tabCounts[tab.key] ?? 0;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    title={tab.tooltip}
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#247844] text-white font-semibold shadow-2xs'
                        : 'text-[#5d6a61] hover:text-[#18251c] hover:bg-white/80'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isActive ? 'bg-white' : tab.dotClass}`} />
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-semibold tabular-nums ${
                        isActive ? 'bg-white/20 text-white' : 'bg-white text-[#5d6a61]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 lg:w-80 xl:w-96 shrink-0">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#5d6a61] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode kelompok, pemesan, atau pemandu..."
                className="w-full h-9 pl-8 pr-7 text-xs rounded-lg border border-[#dce4dd] bg-[#fcfefc] text-[#18251c] placeholder:text-[#8ca393] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 focus:border-[#247844] transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#8ca393] hover:text-[#18251c] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters && activeTab === 'All'}
              title="Reset seluruh filter"
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#5d6a61]" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Row 2: Secondary Dropdown Filters (Payment, Date, Time, Guide) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-[#eef2ee]">
          <div>
            <SelectDropdown
              ariaLabel="Filter status pembayaran anggota"
              value={paymentFilter}
              onChange={setPaymentFilter}
              active={Boolean(paymentFilter)}
              placeholder="Semua Pembayaran"
              options={PAYMENT_FILTER_OPTIONS}
            />
          </div>

          <div>
            <input
              type="date"
              aria-label="Filter tanggal keberangkatan"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className={`w-full h-9 px-3 text-xs rounded-lg border bg-[#fcfefc] text-[#18251c] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 focus:border-[#247844] transition-colors ${
                dateFilter ? 'border-[#247844] bg-[#f4faf6]' : 'border-[#dce4dd]'
              }`}
            />
          </div>

          <div>
            <SelectDropdown
              ariaLabel="Filter jam keberangkatan"
              value={timeFilter}
              onChange={setTimeFilter}
              active={Boolean(timeFilter)}
              placeholder="Semua Jam"
              options={[
                { value: '', label: 'Semua Jam Keberangkatan' },
                ...timeOptions.map((t) => ({ value: t, label: `${t} WIB` })),
              ]}
            />
          </div>

          <div>
            <SelectDropdown
              ariaLabel="Filter pemandu"
              value={guideFilter}
              onChange={setGuideFilter}
              active={Boolean(guideFilter)}
              placeholder="Semua Pemandu"
              options={[
                { value: '', label: 'Semua Pemandu' },
                { value: 'UNASSIGNED', label: 'Tanpa Pemandu' },
                ...guides.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          </div>
        </div>
      </section>

      {/* 4. DAFTAR KELOMPOK KEBERANGKATAN (Compact Cards sorted by Schedule & Code) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users2 className="w-4 h-4 text-[#247844]" />
            <h3 className="text-base font-bold text-[#18251c]">
              Daftar Kelompok Keberangkatan
            </h3>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ecf2ed] text-[#18251c]">
              {filteredGroups.length}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[#5d6a61]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <span>Belum 7 peserta</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#247844]" />
              <span>Lengkap (&ge; 7 peserta)</span>
            </span>
          </div>
        </div>

        {loading ? (
          <div className="rounded-xl border border-[#dce4dd] bg-white p-10 text-center text-xs text-[#5d6a61]">
            Memuat data kelompok keberangkatan...
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dce4dd] bg-white p-8 text-center space-y-1.5">
            <p className="text-sm font-semibold text-[#18251c]">Belum ada kelompok pada filter ini</p>
            <p className="text-xs text-[#5d6a61]">
              Gunakan tombol <strong>Buat Pengelompokan</strong> di atas atau terapkan rekomendasi penggabungan di bawah.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredGroups.map((group) => {
              const statusCode = resolveGroupStatusCode(group);
              const statusLabel = getGroupingStatusLabel(statusCode);
              const pax = Number(group.total_participants || 0);
              const memberCount = Number(group.member_count || 0);
              const fillPct = Math.min(100, Math.round((pax / 7) * 100));
              const isWaiting = statusCode === 'MENUNGGU_PENGELOMPOKAN';
              const isComplete = statusCode === 'KELOMPOK_LENGKAP';
              const isCancelled = statusCode === 'BATAL';
              const guideName = group.active_assignment?.guide?.name || null;

              const cardAccent = isWaiting
                ? 'border-[#dce4dd] border-l-4 border-l-amber-500'
                : isComplete
                ? 'border-[#b9dec5] border-l-4 border-l-[#247844]'
                : isCancelled
                ? 'border-rose-200 border-l-4 border-l-rose-400 opacity-85'
                : 'border-[#dce4dd] border-l-4 border-l-slate-400';

              const barColor = isWaiting
                ? 'bg-amber-500'
                : isCancelled
                ? 'bg-rose-300'
                : 'bg-[#247844]';

              return (
                <article
                  key={group.id}
                  className={`rounded-xl border bg-white p-4 flex flex-col justify-between gap-3 transition-colors hover:border-[#9dc7ac] ${cardAccent}`}
                >
                  <div className="space-y-3">
                    {/* Header: Code + Status Badge */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-mono text-sm font-bold text-[#18251c]">
                            {group.group_code}
                          </h4>
                          {group.condition_status === 'OVERDUE' && !isCancelled && statusCode !== 'SELESAI' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80">
                              Overdue
                            </span>
                          )}
                        </div>
                        <p className="inline-flex items-center gap-1.5 text-xs text-[#5d6a61] mt-1">
                          <Calendar className="w-3.5 h-3.5 text-[#247844] shrink-0" />
                          <span className="font-medium text-[#18251c]">
                            {formatShortDate(group.schedule?.date)}
                          </span>
                          <span className="text-[#8ca393]">·</span>
                          <span>{group.schedule?.time || '-'} WIB</span>
                        </p>
                      </div>

                      <span
                        title={statusCode}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 whitespace-nowrap ${getStatusBadgeStyle(statusCode)}`}
                      >
                        {statusLabel}
                      </span>
                    </div>

                    {/* Capacity Progress (Minimal 7 Peserta) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#18251c] tabular-nums">
                          {pax} / 7 peserta
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            isWaiting ? 'text-amber-700' : 'text-[#247844]'
                          }`}
                        >
                          {isWaiting
                            ? `Kurang ${Math.max(1, 7 - pax)} orang`
                            : pax >= 7
                            ? 'Kapasitas terpenuhi'
                            : statusLabel}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#ecf2ed] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Member Reservation Count & Guide */}
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5 text-[#5d6a61]">
                      <span>
                        <strong className="text-[#18251c]">{memberCount}</strong> reservasi tergabung
                      </span>
                      <span className="inline-flex items-center gap-1 truncate max-w-[50%]">
                        <Compass className="w-3.5 h-3.5 text-[#247844] shrink-0" />
                        <span className="truncate">
                          {guideName || 'Tanpa pemandu'}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Footer Button */}
                  <div className="pt-2.5 border-t border-[#eef2ee] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#5d6a61]">
                      Pembayaran: <strong className="text-[#18251c]">{group.payment_summary?.label || 'BELUM LUNAS'}</strong>
                    </span>

                    <button
                      type="button"
                      onClick={() => setDetailGroupId(group.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#b9dec5] bg-[#f4faf6] px-3 text-xs font-semibold text-[#247844] hover:bg-[#e5f2ea] cursor-pointer transition-colors shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Lihat Detail</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. PAPAN PROGRESS PENGELOMPOKAN */}
      <section className="space-y-3 pt-1">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users2 className="w-4 h-4 text-[#247844]" />
            <h3 className="text-base font-bold text-[#18251c]">
              Papan Progress Pengelompokan
            </h3>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ecf2ed] text-[#18251c]">
              {boardGroups.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={boardAlertFilter === 'NEW'}
              onClick={() => setBoardAlertFilter((prev) => (prev === 'NEW' ? '' : 'NEW'))}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium border transition-all cursor-pointer ${
                boardAlertFilter === 'NEW'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : newAlertCount > 0
                  ? 'bg-sky-50/80 text-sky-800 border-sky-200 hover:bg-sky-100/70'
                  : 'bg-white text-[#5d6a61] border-[#dce4dd] hover:bg-[#f4f7f4]'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>{newAlertCount} Baru perlu diproses</span>
            </button>

            <button
              type="button"
              aria-pressed={boardAlertFilter === 'OVERDUE'}
              onClick={() => setBoardAlertFilter((prev) => (prev === 'OVERDUE' ? '' : 'OVERDUE'))}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium border transition-all cursor-pointer ${
                boardAlertFilter === 'OVERDUE'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : overdueAlertCount > 0
                  ? 'bg-rose-50/80 text-rose-800 border-rose-200 hover:bg-rose-100/70'
                  : 'bg-white text-[#5d6a61] border-[#dce4dd] hover:bg-[#f4f7f4]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{overdueAlertCount} Overdue</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5 items-stretch">
          {columns.map((col) => (
            <div
              key={col.key}
              className="rounded-xl border border-[#dce4dd] bg-[#f6f9f7] p-3 flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${col.dotClass}`} />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#18251c]">
                      {col.title}
                    </h4>
                  </div>
                  <p className="text-[11px] text-[#5d6a61] mt-0.5 truncate">{col.subtitle}</p>
                </div>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white border border-[#dce4dd] text-[#18251c] shrink-0">
                  {col.items.length}
                </span>
              </div>

              {col.items.length === 0 ? (
                <div className="flex-1 min-h-[112px] rounded-lg border border-dashed border-[#dce4dd] bg-white/70 p-5 flex flex-col items-center justify-center text-center">
                  <p className="text-xs font-medium text-[#5d6a61]">Belum ada kelompok</p>
                  <p className="text-[11px] text-[#8ca393] mt-0.5">
                    Kloter pada tahap {col.title.toLowerCase()} akan tampil di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-0.5">
                  {col.items.map((group) => {
                    const isOverdue = group.condition_status === 'OVERDUE';
                    const guideName = group.active_assignment?.guide?.name || null;
                    const payLabel = group.payment_summary?.label || 'BELUM LUNAS';
                    const pax = Number(group.total_participants || 0);
                    const fillPct = Math.min(100, Math.round((pax / 7) * 100));

                    return (
                      <div
                        key={group.id}
                        className={`rounded-xl bg-white p-3.5 space-y-2.5 border transition-colors ${
                          isOverdue
                            ? 'border-rose-300/90 hover:border-rose-400'
                            : 'border-[#dce4dd] hover:border-[#b9dec5]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h5 className="font-mono text-sm font-bold text-[#18251c]">
                                {group.group_code}
                              </h5>
                              {isOverdue && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200/80">
                                  Overdue
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#5d6a61] truncate mt-0.5">
                              {group.main_customer} · <span className="font-mono">{group.main_reservation_code}</span>
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${getReadinessBadgeStyle(group.readiness_label)}`}>
                            {group.readiness_label}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1 text-[#5d6a61] font-medium">
                              <Calendar className="w-3 h-3" />
                              <span>{formatShortDate(group.schedule?.date)}</span>
                              <span className="text-[#8ca393]">·</span>
                              <span>{group.schedule?.time || '-'} WIB</span>
                            </span>
                            <span className="font-semibold text-[#18251c]">
                              {pax}/7 peserta <span className="text-[#5d6a61] font-normal">({group.member_count} res)</span>
                            </span>
                          </div>
                          <div className="h-1 w-full rounded-full bg-[#ecf2ed] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${pax >= 7 ? 'bg-[#247844]' : 'bg-amber-500'}`}
                              style={{ width: `${fillPct}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-[11px] pt-0.5">
                          <div>
                            <span className="text-[#8ca393] block text-[10px]">Pembayaran</span>
                            <span
                              className={`inline-flex items-center gap-1 font-bold mt-0.5 ${
                                payLabel === 'LUNAS' ? 'text-[#247844]' : 'text-amber-700'
                              }`}
                            >
                              <Wallet className="w-3 h-3" />
                              <span>{payLabel}</span>
                            </span>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[#8ca393] block text-[10px]">Pemandu</span>
                            {guideName ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#18251c] mt-0.5 truncate max-w-full">
                                <Compass className="w-3 h-3 text-[#247844] shrink-0" />
                                <span className="truncate">{guideName}</span>
                              </span>
                            ) : (
                              <span className="text-[#8ca393] mt-0.5 block">Belum ditentukan</span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#eef2ee]">
                          {col.key === 'NEW' && (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                disabled={busyId === group.id}
                                onClick={() =>
                                  handleGroupProgressAction(
                                    group,
                                    'IN_PROGRESS',
                                    `${group.group_code} dipindahkan ke Sedang Diproses.`
                                  )
                                }
                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer transition-colors"
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Proses</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDetailGroupId(group.id)}
                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-2.5 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#5d6a61]" />
                                <span>Lihat Detail</span>
                              </button>
                            </div>
                          )}

                          {col.key === 'IN_PROGRESS' && (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setDetailGroupId(group.id)}
                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-2.5 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5 text-[#5d6a61]" />
                                <span>Lihat Detail</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === group.id}
                                onClick={() =>
                                  handleGroupProgressAction(
                                    group,
                                    'DONE',
                                    `${group.group_code} ditandai selesai.`
                                  )
                                }
                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#247844] px-2.5 text-xs font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Selesaikan</span>
                              </button>
                            </div>
                          )}

                          {col.key === 'DONE' && (
                            <button
                              type="button"
                              onClick={() => setDetailGroupId(group.id)}
                              className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-2.5 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#5d6a61]" />
                              <span>Lihat Detail</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 6. REKOMENDASI SISTEM */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <h3 className="text-base font-bold text-[#18251c]">
            Rekomendasi Sistem
          </h3>
          {filteredRecommendations.length > 0 && (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/80">
              {filteredRecommendations.length}
            </span>
          )}
        </div>

        {filteredRecommendations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dce4dd] bg-white p-7 text-center space-y-1">
            <h4 className="text-xs font-bold text-[#18251c]">Belum ada rekomendasi</h4>
            <p className="text-[11px] text-[#5d6a61] max-w-md mx-auto">
              Rekomendasi penggabungan muncul otomatis ketika ada peserta menunggu kelompok pada jadwal yang sama.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredRecommendations.map((rec) => {
              const pax = Number(rec.total_participants || 0);
              const pct = Math.min(100, Math.round((pax / 7) * 100));

              return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-[#dce4dd] bg-white p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#18251c]">
                        <Calendar className="w-3.5 h-3.5 text-[#247844]" />
                        <span>
                          {formatShortDate(rec.schedule?.date)} · {rec.schedule?.time} WIB
                        </span>
                        {rec.target_group_code && (
                          <span className="px-1.5 py-0.5 rounded bg-[#f4f7f4] border border-[#dce4dd] font-mono text-[10px] font-bold text-[#18251c]">
                            → {rec.target_group_code}
                          </span>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ring-1 ring-inset ${
                          rec.is_ideal_full
                            ? 'bg-[#e5f2ea] text-[#247844] ring-[#b9dec5]'
                            : 'bg-amber-50 text-amber-700 ring-amber-200/80'
                        }`}
                      >
                        {pax} / 7 Peserta
                      </span>
                    </div>

                    <div className="h-1 w-full rounded-full bg-[#ecf2ed] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${rec.is_ideal_full ? 'bg-[#247844]' : 'bg-amber-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <p className="text-xs text-[#5d6a61]">{rec.reason}</p>

                    <div className="divide-y divide-[#eef2ee] rounded-lg border border-[#eef2ee] bg-[#fcfefc]">
                      {rec.reservations.map((r) => (
                        <div
                          key={r.id}
                          className="px-3 py-1.5 flex items-center justify-between text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-semibold text-[#18251c]">
                              {r.reservation_code}
                            </span>
                            <span className="text-[#5d6a61] ml-2">{r.name}</span>
                          </div>
                          <span className="font-semibold text-[#247844] shrink-0 ml-2">
                            {r.participant_count} org
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyId === rec.id}
                    onClick={() => handleApplyRecommendation(rec)}
                    className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#247844] px-3.5 text-xs font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {busyId === rec.id
                        ? 'Menerapkan...'
                        : rec.target_group_code
                        ? `Gabungkan ke ${rec.target_group_code}`
                        : 'Buat Pengelompokan Otomatis'}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* MODALS */}
      <CreateGroupModal
        isOpen={showCreateModal}
        schedules={schedules}
        reservations={reservations}
        defaultDate={dateFilter}
        defaultTime={timeFilter}
        onClose={() => setShowCreateModal(false)}
        onSuccess={(msg) => {
          showToast('success', msg);
          loadAll(true);
        }}
        onError={(msg) => showToast('error', msg)}
      />

      <GroupDetailModal
        isOpen={Boolean(detailGroup)}
        group={detailGroup}
        unassignedReservations={unassignedReservations}
        onClose={() => setDetailGroupId(null)}
        onOpenAssignGuide={(grp) => setAssignGuideGroupId(grp.id)}
        onRefresh={() => loadAll(true)}
        onSuccess={(msg) => showToast('success', msg)}
        onError={(msg) => showToast('error', msg)}
      />

      <AssignGuideModal
        isOpen={Boolean(assignGuideGroup)}
        group={assignGuideGroup}
        onClose={() => setAssignGuideGroupId(null)}
        onSuccess={(msg) => {
          showToast('success', msg);
          loadAll(true);
        }}
        onError={(msg) => showToast('error', msg)}
      />
    </div>
  );
}
