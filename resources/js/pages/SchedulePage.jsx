import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { PublicService } from '../services/api';
import { useRealtime } from '../contexts/RealtimeContext';

import ScheduleHeader from '../components/schedule/ScheduleHeader';
import MonthlyCalendar from '../components/schedule/MonthlyCalendar';
import ScheduleFilterTabs from '../components/schedule/ScheduleFilterTabs';
import ScheduleCard from '../components/schedule/ScheduleCard';
import ScheduleAccordionInfo from '../components/schedule/ScheduleAccordionInfo';
import ScheduleSkeleton from '../components/schedule/ScheduleSkeleton';
import ScheduleEmptyState from '../components/schedule/ScheduleEmptyState';

export default function SchedulePage({ onOpenBooking }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [schedules, setSchedules] = useState([]);
  const [calendarSummary, setCalendarSummary] = useState({});
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [todayStr, setTodayStr] = useState(() => new Date().toISOString().split('T')[0]);

  const [selectedDate, setSelectedDate] = useState(() => {
    return searchParams.get('date') || new Date().toISOString().split('T')[0];
  });

  const [viewedMonth, setViewedMonth] = useState(() => {
    return selectedDate ? selectedDate.slice(0, 7) : new Date().toISOString().slice(0, 7);
  });

  const [activeFilter, setActiveFilter] = useState('ALL');

  const loadSchedules = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoadingSchedules(true);
      setErrorMsg('');
      const res = await PublicService.getSchedules();
      if (res.data?.success) {
        const rawList = res.data.data || res.data.schedules || [];
        setSchedules(rawList);
        if (res.data.today) {
          setTodayStr(res.data.today);
          if (!searchParams.get('date') && !silent) {
            setSelectedDate(res.data.today);
          }
        }
      } else {
        if (!silent) setErrorMsg('Gagal memuat jadwal keberangkatan.');
      }
    } catch {
      if (!silent) setErrorMsg('Terjadi kendala saat menghubungi server. Silakan coba kembali.');
    } finally {
      if (!silent) setLoadingSchedules(false);
    }
  }, [searchParams]);

  const loadCalendarSummary = useCallback(async (monthStr) => {
    try {
      const res = await PublicService.getCalendarSummary(monthStr);
      if (res.data?.success && res.data.data) {
        setCalendarSummary(res.data.data);
      }
    } catch {
      // Non-critical fallback
    }
  }, []);

  // Subscribe to realtime capacity & reservation events (no window.location.reload!)
  const { status: realtimeStatus } = useRealtime(
    ['schedule.capacity.updated', 'payment.updated', 'reservation.confirmed', 'reservation.expired'],
    (eventName, payload) => {
      if (eventName === 'schedule.capacity.updated' && payload?.schedule?.id) {
        setSchedules((prev) =>
          prev.map((s) => (s.id === payload.schedule.id ? { ...s, ...payload.schedule } : s))
        );
      } else {
        loadSchedules(true);
      }
      if (viewedMonth) {
        loadCalendarSummary(viewedMonth);
      }
    }
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    loadSchedules();
  }, [loadSchedules]);

  useEffect(() => {
    if (viewedMonth) {
      loadCalendarSummary(viewedMonth);
    }
  }, [viewedMonth, loadCalendarSummary]);

  const handleSelectDate = (newDate) => {
    setSelectedDate(newDate);
    setSearchParams({ date: newDate }, { replace: true });
    const newMonth = newDate.slice(0, 7);
    if (newMonth !== viewedMonth) {
      setViewedMonth(newMonth);
    }
  };

  const dateSchedules = useMemo(() => {
    return schedules.filter((s) => s.date === selectedDate);
  }, [schedules, selectedDate]);

  const filteredSchedules = useMemo(() => {
    if (activeFilter === 'ALL') return dateSchedules;
    return dateSchedules.filter((s) => {
      const avail = s.availability || (s.remaining <= 0 ? 'PENUH' : s.remaining <= 2 ? 'HAMPIR_PENUH' : 'TERSEDIA');
      return avail === activeFilter;
    });
  }, [dateSchedules, activeFilter]);

  const currentCapacity = dateSchedules[0]?.capacity ?? 7;

  const handleSelectSchedule = (schedule) => {
    if (onOpenBooking) {
      onOpenBooking(schedule.id);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:py-10 sm:px-6">
      <ScheduleHeader
        selectedDate={selectedDate}
        sessionsCount={dateSchedules.length}
        onSelectDate={handleSelectDate}
        todayStr={todayStr}
      />

      {errorMsg && (
        <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => loadSchedules(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-4">
          <MonthlyCalendar
            selectedDate={selectedDate}
            onSelectDate={handleSelectDate}
            todayStr={todayStr}
            calendarSummary={calendarSummary}
            onMonthChange={setViewedMonth}
          />

          <ScheduleAccordionInfo capacity={currentCapacity} />
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {dateSchedules.length > 0 && (
              <ScheduleFilterTabs
                activeFilter={activeFilter}
                onChangeFilter={setActiveFilter}
              />
            )}
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5d6a61] ml-auto"
              data-realtime-status={realtimeStatus}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  realtimeStatus === 'connected'
                    ? 'bg-emerald-500 animate-pulse'
                    : realtimeStatus === 'polling'
                    ? 'bg-sky-500'
                    : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span>
                {realtimeStatus === 'connected'
                  ? 'Update Realtime Aktif'
                  : realtimeStatus === 'polling'
                  ? 'Sinkronisasi Otomatis'
                  : 'Menghubungkan Ulang...'}
              </span>
            </span>
          </div>

          {loadingSchedules ? (
            <ScheduleSkeleton />
          ) : filteredSchedules.length === 0 ? (
            <ScheduleEmptyState
              filterType={activeFilter}
              onResetFilter={() => setActiveFilter('ALL')}
              onPickToday={() => handleSelectDate(todayStr)}
            />
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {filteredSchedules.map((schedule) => (
                <ScheduleCard
                  key={schedule.id}
                  schedule={schedule}
                  onSelect={handleSelectSchedule}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
