import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AdminService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';
import {
  RESERVATION_TABS,
  formatCurrency,
  formatRelativeOrDate,
  formatShortDate,
  getPaymentBadgeStyle,
  getPaymentMethodLabel,
  getReadinessBadgeStyle,
  getReservationPaymentCategory,
  getReservationStatusCategory,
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
  Ban,
  Play,
  Eye,
  Compass,
  Sparkles,
  Inbox,
  AlertTriangle,
  Wallet,
  X,
  MoreHorizontal,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  ChevronRight,
} from 'lucide-react';

const INITIAL_CARD_LIMIT = 8;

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
  const [dateFilter, setDateFilter] = useState('');
  const [timeFilter, setTimeFilter] = useState('');
  const [guideFilter, setGuideFilter] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [boardAlertFilter, setBoardAlertFilter] = useState(''); // '' | 'NEW' | 'OVERDUE'
  const [showAllReservations, setShowAllReservations] = useState(false);

  // Feedback toast & card overflow menu
  const [feedback, setFeedback] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const menuContainerRef = useRef(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [detailGroupId, setDetailGroupId] = useState(null);
  const [assignGuideGroupId, setAssignGuideGroupId] = useState(null);
  const [confirmCancelRes, setConfirmCancelRes] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const showToast = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    if (!openMenuId) return;
    const onDocClick = (e) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [openMenuId]);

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

  const hasActiveFilters = Boolean(search.trim() || dateFilter || timeFilter || guideFilter || boardAlertFilter);

  const handleResetFilters = () => {
    setSearch('');
    setDateFilter('');
    setTimeFilter('');
    setGuideFilter('');
    setBoardAlertFilter('');
  };

  const reservationsMatchingToolbar = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (dateFilter && r.schedule?.date !== dateFilter) return false;
      if (timeFilter && r.schedule?.time !== timeFilter) return false;
      if (q) {
        const groupCode = r.group_member?.group?.group_code || '';
        const haystack = `${r.reservation_code || ''} ${r.name || ''} ${r.phone || ''} ${groupCode}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [reservations, search, dateFilter, timeFilter]);

  const tabCounts = useMemo(() => {
    const counts = {
      All: reservationsMatchingToolbar.length,
      Terbaru: 0,
      Menunggu: 0,
      Lengkap: 0,
      Lunas: 0,
      'Belum Bayar': 0,
      'Bayar di Tempat': 0,
      Selesai: 0,
      Batal: 0,
    };

    reservationsMatchingToolbar.forEach((r) => {
      const statusCat = getReservationStatusCategory(r);
      const payCat = getReservationPaymentCategory(r);
      if (counts[statusCat] !== undefined) counts[statusCat] += 1;
      if (counts[payCat] !== undefined) counts[payCat] += 1;
    });

    return counts;
  }, [reservationsMatchingToolbar]);

  const filteredReservations = useMemo(() => {
    if (activeTab === 'All') return reservationsMatchingToolbar;
    return reservationsMatchingToolbar.filter((r) => {
      const statusCat = getReservationStatusCategory(r);
      const payCat = getReservationPaymentCategory(r);
      return statusCat === activeTab || payCat === activeTab;
    });
  }, [reservationsMatchingToolbar, activeTab]);

  const shouldTruncateList =
    activeTab === 'All' &&
    !hasActiveFilters &&
    !showAllReservations &&
    filteredReservations.length > INITIAL_CARD_LIMIT;

  const visibleReservations = shouldTruncateList
    ? filteredReservations.slice(0, INITIAL_CARD_LIMIT)
    : filteredReservations;

  const groupsMatchingToolbar = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (dateFilter && g.schedule?.date !== dateFilter) return false;
      if (timeFilter && g.schedule?.time !== timeFilter) return false;

      if (guideFilter === 'UNASSIGNED') {
        if (g.active_assignment?.guide_id) return false;
      } else if (guideFilter) {
        if (g.active_assignment?.guide_id !== guideFilter) return false;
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
    });
  }, [groups, search, dateFilter, timeFilter, guideFilter]);

  const newAlertCount = useMemo(
    () => groupsMatchingToolbar.filter((g) => g.progress_status === 'NEW').length,
    [groupsMatchingToolbar]
  );

  const overdueAlertCount = useMemo(
    () => groupsMatchingToolbar.filter((g) => g.condition_status === 'OVERDUE').length,
    [groupsMatchingToolbar]
  );

  const boardGroups = useMemo(() => {
    if (boardAlertFilter === 'NEW') {
      return groupsMatchingToolbar.filter((g) => g.progress_status === 'NEW');
    }
    if (boardAlertFilter === 'OVERDUE') {
      return groupsMatchingToolbar.filter((g) => g.condition_status === 'OVERDUE');
    }
    return groupsMatchingToolbar;
  }, [groupsMatchingToolbar, boardAlertFilter]);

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

  const handleReservationStatusAction = async (res, targetStatus, successMessage) => {
    if (busyId) return;
    try {
      setBusyId(res.id);
      setOpenMenuId(null);
      await AdminService.updateReservationStatus(res.id, targetStatus);
      showToast('success', successMessage);
      setConfirmCancelRes(null);
      await loadAll(true);
    } catch (err) {
      showToast('error', err.response?.data?.message || 'Gagal memperbarui status reservasi.');
    } finally {
      setBusyId(null);
    }
  };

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

  const statusTabs = RESERVATION_TABS.filter((t) => t.group === 'all' || t.group === 'status');
  const paymentTabs = RESERVATION_TABS.filter((t) => t.group === 'payment');

  return (
    <div className="space-y-5">
      {/* 1. COMPACT PAGE HEADER */}
      <header className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between border-b border-[#e6ece7] pb-3.5">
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
          <h2 className="text-xl sm:text-[22px] font-bold tracking-tight text-[#18251c] leading-tight">
            Pengelompokan Peserta
          </h2>
          <p className="text-xs text-[#5d6a61] mt-0.5">
            Kelola dan pantau proses pengelompokan peserta berdasarkan jadwal keberangkatan.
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
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-3 border ${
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

      {/* 2. COMPACT SINGLE-ROW FILTER TOOLBAR */}
      <section className="rounded-xl border border-[#dce4dd] bg-white p-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2">
          <div className="relative sm:col-span-2 lg:flex-1 lg:min-w-[130px]">
            <Search className="w-3.5 h-3.5 text-[#5d6a61] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode reservasi, nama pemesan, atau kode grup..."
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

          <input
            type="date"
            aria-label="Filter tanggal"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className={`w-full lg:w-[126px] xl:w-[138px] shrink-0 h-9 px-2.5 text-xs rounded-lg border bg-[#fcfefc] text-[#18251c] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 focus:border-[#247844] transition-colors ${
              dateFilter ? 'border-[#247844] bg-[#f4faf6]' : 'border-[#dce4dd]'
            }`}
          />

          <SelectDropdown
            ariaLabel="Filter jam keberangkatan"
            value={timeFilter}
            onChange={setTimeFilter}
            active={Boolean(timeFilter)}
            placeholder="Semua Jam"
            className="w-full lg:w-[116px] xl:w-[130px] shrink-0"
            options={[
              { value: '', label: 'Semua Jam' },
              ...timeOptions.map((t) => ({ value: t, label: `${t} WIB` })),
            ]}
          />

          <SelectDropdown
            ariaLabel="Filter pemandu"
            value={guideFilter}
            onChange={setGuideFilter}
            active={Boolean(guideFilter)}
            placeholder="Semua Pemandu"
            className="w-full lg:w-[134px] xl:w-[155px] shrink-0"
            options={[
              { value: '', label: 'Semua Pemandu' },
              { value: 'UNASSIGNED', label: 'Tanpa Pemandu' },
              ...guides.map((g) => ({ value: g.id, label: g.name })),
            ]}
          />

          <button
            type="button"
            onClick={handleResetFilters}
            disabled={!hasActiveFilters}
            className="sm:col-span-2 lg:w-auto shrink-0 inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-2.5 xl:px-3 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#5d6a61]" />
            <span>Reset</span>
          </button>
        </div>
      </section>

      {/* 3. DATA RESERVASI */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users2 className="w-4 h-4 text-[#247844]" />
            <h3 className="text-base font-bold text-[#18251c]">Data Reservasi</h3>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ecf2ed] text-[#18251c]">
              {activeTab === 'All'
                ? reservationsMatchingToolbar.length
                : `${filteredReservations.length} / ${reservationsMatchingToolbar.length}`}
            </span>
          </div>
        </div>

        {/* Modern Single-Row Segmented Tabs */}
        <div className="max-w-full overflow-x-auto no-scrollbar">
          <div
            role="tablist"
            aria-label="Filter kategori reservasi"
            className="inline-flex min-w-max items-center gap-0.5 rounded-xl border border-[#dce4dd] bg-[#f4f7f4] p-1"
          >
            {statusTabs.map((tab) => {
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
                  className={`inline-flex h-7 shrink-0 items-center gap-1 xl:gap-1.5 rounded-lg px-1.5 xl:px-2 text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#247844] text-white shadow-2xs font-semibold'
                      : 'text-[#5d6a61] hover:text-[#18251c] hover:bg-white/70'
                  }`}
                >
                  <span className={`hidden xl:inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isActive ? 'bg-white' : tab.dotClass}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1 rounded text-[10px] font-semibold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white/80 text-[#5d6a61]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            <span aria-hidden="true" className="h-4 w-px bg-[#dce4dd] mx-0.5 xl:mx-1 shrink-0" />

            {paymentTabs.map((tab) => {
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
                  className={`inline-flex h-7 shrink-0 items-center gap-1 xl:gap-1.5 rounded-lg px-1.5 xl:px-2 text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#247844] text-white shadow-2xs font-semibold'
                      : 'text-[#5d6a61] hover:text-[#18251c] hover:bg-white/70'
                  }`}
                >
                  <span className={`hidden xl:inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isActive ? 'bg-white' : tab.dotClass}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`px-1 rounded text-[10px] font-semibold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white/80 text-[#5d6a61]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reservations Grid */}
        {loading ? (
          <div className="rounded-xl border border-[#dce4dd] bg-white p-10 text-center text-xs text-[#5d6a61]">
            Memuat data reservasi &amp; pengelompokan...
          </div>
        ) : filteredReservations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dce4dd] bg-white p-8 text-center space-y-1">
            <p className="text-xs font-semibold text-[#18251c]">Tidak ada reservasi ditemukan</p>
            <p className="text-[11px] text-[#5d6a61]">
              Coba ubah kategori tab atau reset filter yang sedang aktif.
            </p>
          </div>
        ) : (
          <div className="space-y-3" ref={menuContainerRef}>
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-3">
              {visibleReservations.map((res) => {
                const statusCat = getReservationStatusCategory(res);
                const payCat = getReservationPaymentCategory(res);
                const methodLabel = getPaymentMethodLabel(res.payment?.payment_method);
                const groupObj = res.group_member?.group;
                const pax = Number(res.participant_count || 0);
                const fillPercent = Math.min(100, Math.round((pax / 7) * 100));
                const amountPaid = Number(res.payment?.amount_paid || 0);
                const totalPrice = Number(res.payment?.total_amount ?? res.total_price ?? 0);
                const canMutate = statusCat === 'Terbaru' || statusCat === 'Menunggu' || statusCat === 'Lengkap';
                const isMenuOpen = openMenuId === res.id;

                let capacityHint = pax >= 7 ? '7+ org' : `${pax}/7`;
                let capacityBarColor = 'bg-[#8ca393]';
                if (statusCat === 'Menunggu') {
                  capacityHint = `Kurang ${Math.max(1, 7 - pax)}`;
                  capacityBarColor = 'bg-amber-500';
                } else if (statusCat === 'Lengkap') {
                  capacityHint = 'Ideal';
                  capacityBarColor = 'bg-[#247844]';
                } else if (statusCat === 'Terbaru') {
                  capacityBarColor = 'bg-sky-500';
                } else if (statusCat === 'Selesai') {
                  capacityBarColor = 'bg-[#247844]';
                } else if (statusCat === 'Batal') {
                  capacityBarColor = 'bg-rose-300';
                }

                return (
                  <article
                    key={res.id}
                    className="rounded-xl border border-[#dce4dd] bg-white p-3.5 hover:border-[#b9dec5] transition-colors flex flex-col justify-between gap-2.5 relative"
                  >
                    <div className="space-y-2.5">
                      {/* Header: Name & Code + Compact Badges */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-[#18251c] truncate" title={res.name}>
                            {res.name}
                          </h4>
                          <p className="font-mono text-[11px] text-[#5d6a61] truncate">
                            {res.reservation_code}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none ${getStatusBadgeStyle(statusCat)}`}>
                            {statusCat}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none ${getPaymentBadgeStyle(payCat)}`}>
                            {payCat}
                          </span>
                        </div>
                      </div>

                      {/* Schedule & Minimalist Capacity Bar (borderless, no nested card) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1 text-[#5d6a61] truncate">
                            <Calendar className="w-3 h-3 shrink-0" />
                            <span>{formatShortDate(res.schedule?.date)}</span>
                            <span className="text-[#8ca393]">·</span>
                            <span>{res.schedule?.time || '-'} WIB</span>
                          </span>
                          <span className="font-semibold text-[#18251c] shrink-0">
                            {pax} org <span className="text-[#5d6a61] font-normal">({capacityHint})</span>
                          </span>
                        </div>
                        <div className="h-1 w-full rounded-full bg-[#ecf2ed] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${capacityBarColor}`}
                            style={{ width: `${fillPercent}%` }}
                          />
                        </div>
                      </div>

                      {/* Payment & Group */}
                      <div className="space-y-1 text-xs pt-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#5d6a61] text-[11px]">{methodLabel}</span>
                          <span className="font-semibold text-[#18251c] tabular-nums">
                            {formatCurrency(amountPaid)}
                            <span className="text-[#8ca393] font-normal"> / {formatCurrency(totalPrice)}</span>
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#5d6a61] text-[11px]">Kelompok</span>
                          {groupObj ? (
                            <button
                              type="button"
                              onClick={() => setDetailGroupId(groupObj.id)}
                              className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold text-[#247844] hover:underline cursor-pointer"
                            >
                              <span>{groupObj.group_code}</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#8ca393]">Belum tergabung</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-2 border-t border-[#eef2ee] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8ca393]">
                        {formatRelativeOrDate(res.created_at)}
                      </span>

                      {canMutate ? (
                        <div className="flex items-center gap-1.5 relative">
                          {statusCat === 'Terbaru' ? (
                            <button
                              type="button"
                              disabled={busyId === res.id}
                              onClick={() =>
                                handleReservationStatusAction(
                                  res,
                                  'TERKONFIRMASI',
                                  `Reservasi ${res.reservation_code} dikonfirmasi.`
                                )
                              }
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#b9dec5] bg-[#f4faf6] px-2.5 text-[11px] font-semibold text-[#247844] hover:bg-[#e5f2ea] disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Konfirmasi</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === res.id}
                              onClick={() =>
                                handleReservationStatusAction(
                                  res,
                                  'SELESAI',
                                  `Reservasi ${res.reservation_code} ditandai selesai.`
                                )
                              }
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#b9dec5] bg-[#f4faf6] px-2.5 text-[11px] font-semibold text-[#247844] hover:bg-[#e5f2ea] disabled:opacity-50 cursor-pointer transition-colors"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Selesaikan</span>
                            </button>
                          )}

                          <button
                            type="button"
                            aria-label={`Aksi lainnya untuk ${res.reservation_code}`}
                            aria-expanded={isMenuOpen}
                            onClick={() => setOpenMenuId((prev) => (prev === res.id ? null : res.id))}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#dce4dd] bg-white text-[#5d6a61] hover:text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {isMenuOpen && (
                            <div className="absolute right-0 bottom-8 z-20 w-44 rounded-xl border border-[#dce4dd] bg-white p-1 shadow-lg">
                              {groupObj && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setDetailGroupId(groupObj.id);
                                  }}
                                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#5d6a61]" />
                                  <span>Lihat Kelompok</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmCancelRes(res);
                                }}
                                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>Batalkan Reservasi</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-medium text-[#8ca393]">
                          {statusCat === 'Batal' ? 'Dibatalkan' : 'Selesai'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {activeTab === 'All' && !hasActiveFilters && filteredReservations.length > INITIAL_CARD_LIMIT && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllReservations((prev) => !prev)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#dce4dd] bg-white px-3.5 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                >
                  {showAllReservations ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5 text-[#5d6a61]" />
                      <span>Tampilkan ringkas ({INITIAL_CARD_LIMIT} terbaru)</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5 text-[#5d6a61]" />
                      <span>Tampilkan semua ({filteredReservations.length}) reservasi</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. PAPAN PROGRESS PENGELOMPOKAN & COMPACT ALERT STRIP */}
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

        {/* 3-Column Kanban Board */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5 items-stretch">
          {columns.map((col) => (
            <div
              key={col.key}
              className="rounded-xl border border-[#dce4dd] bg-[#f6f9f7] p-3 flex flex-col gap-2.5"
            >
              {/* Column Header */}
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

              {/* Column Body */}
              {col.items.length === 0 ? (
                <div className="flex-1 min-h-[112px] rounded-lg border border-dashed border-[#dce4dd] bg-white/70 p-5 flex flex-col items-center justify-center text-center">
                  <p className="text-xs font-medium text-[#5d6a61]">Belum ada kelompok</p>
                  <p className="text-[11px] text-[#8ca393] mt-0.5">
                    Kloter pada tahap {col.title.toLowerCase()} akan tampil di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-0.5">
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

                        {/* Borderless Schedule & Thin Progress Bar */}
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

                        {/* Clean Typographic Payment & Guide Row (no nested boxes) */}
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

                        {/* Footer */}
                        <div className="pt-2 border-t border-[#eef2ee] space-y-2">
                          <div className="flex items-center justify-between text-[10px] text-[#8ca393]">
                            <span>Dibuat {formatRelativeOrDate(group.created_at)}</span>
                            <span>Diperbarui {formatRelativeOrDate(group.last_activity || group.updated_at)}</span>
                          </div>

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
                            <div className="space-y-1.5">
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setDetailGroupId(group.id)}
                                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[#dce4dd] bg-white px-2.5 text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-[#5d6a61]" />
                                  <span>Lanjutkan</span>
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
                                  className="inline-flex h-8 items-center justify-center gap-1 rounded-lg bg-[#247844] px-2.5 text-xs font-semibold text-white hover:bg-[#1e663a] disabled:opacity-50 cursor-pointer transition-colors"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Selesaikan</span>
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setDetailGroupId(group.id)}
                                className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[#dce4dd] bg-[#fcfefc] px-2.5 text-xs font-medium text-[#5d6a61] hover:text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Lihat Detail</span>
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

      {/* 5. REKOMENDASI SISTEM */}
      <section className="space-y-3 pt-1">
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
          <div className="rounded-xl border border-dashed border-[#dce4dd] bg-white p-8 text-center space-y-1.5">
            <div className="w-9 h-9 rounded-lg bg-[#f4f7f4] text-[#5d6a61] flex items-center justify-center mx-auto">
              <Sparkles className="w-4 h-4" />
            </div>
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

      {/* Cancel Reservation Confirmation Dialog */}
      {confirmCancelRes && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl border border-[#dce4dd] space-y-4">
            <div className="flex items-start gap-3">
              <span className="p-2 rounded-lg bg-rose-50 text-rose-600 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#18251c]">Batalkan Reservasi?</h3>
                <p className="text-xs text-[#5d6a61] mt-1 leading-relaxed">
                  Reservasi <strong className="font-mono text-[#18251c]">{confirmCancelRes.reservation_code}</strong> ({confirmCancelRes.name}) akan diubah statusnya menjadi <strong>Batal</strong> dan slot peserta akan dilepas kembali.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#eef2ee]">
              <button
                type="button"
                onClick={() => setConfirmCancelRes(null)}
                className="inline-flex h-8 items-center px-3.5 rounded-lg border border-[#dce4dd] bg-white text-xs font-semibold text-[#18251c] hover:bg-[#f4f7f4] cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={busyId === confirmCancelRes.id}
                onClick={() =>
                  handleReservationStatusAction(
                    confirmCancelRes,
                    'BATAL',
                    `Reservasi ${confirmCancelRes.reservation_code} dibatalkan.`
                  )
                }
                className="inline-flex h-8 items-center px-3.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {busyId === confirmCancelRes.id ? 'Membatalkan...' : 'Ya, Batalkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
