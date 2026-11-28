import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { PublicService } from '../services/api';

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

  // Selected date state
  const [selectedDate, setSelectedDate] = useState(() => {
    return searchParams.get('date') || new Date().toISOString().split('T')[0];
  });

  // Current calendar month view (YYYY-MM)
  const [viewedMonth, setViewedMonth] = useState(() => {
    return selectedDate ? selectedDate.slice(0, 7) : new Date().toISOString().slice(0, 7);
  });

  // Active filter tab: 'ALL' | 'TERSEDIA' | 'HAMPIR_PENUH' | 'PENUH'
  const [activeFilter, setActiveFilter] = useState('ALL');

  // Load all schedules on mount
  const loadSchedules = useCallback(async () => {
    try {
      setLoadingSchedules(true);
      setErrorMsg('');
      const res = await PublicService.getSchedules();
      if (res.data?.success) {
        const rawList = res.data.data || res.data.schedules || [];
        setSchedules(rawList);
        if (res.data.today) {
          setTodayStr(res.data.today);
          if (!searchParams.get('date')) {
            setSelectedDate(res.data.today);
          }
        }
      } else {
        setErrorMsg('Gagal memuat jadwal keberangkatan.');
      }
    } catch {
      setErrorMsg('Terjadi kendala saat menghubungi server. Silakan coba kembali.');
    } finally {
      setLoadingSchedules(false);
    }
  }, [searchParams]);

  // Load monthly calendar summary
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

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    loadSchedules();
  }, [loadSchedules]);

  useEffect(() => {
    if (viewedMonth) {
      loadCalendarSummary(viewedMonth);
    }
  }, [viewedMonth, loadCalendarSummary]);

  // Handle date selection
  const handleSelectDate = (newDate) => {
    setSelectedDate(newDate);
    setSearchParams({ date: newDate }, { replace: true });
    const newMonth = newDate.slice(0, 7);
    if (newMonth !== viewedMonth) {
      setViewedMonth(newMonth);
    }
  };

  // Schedules for currently selected date
  const dateSchedules = useMemo(() => {
    return schedules.filter((s) => s.date === selectedDate);
  }, [schedules, selectedDate]);

  // Filtered schedules according to active tab
  const filteredSchedules = useMemo(() => {
    if (activeFilter === 'ALL') return dateSchedules;
    return dateSchedules.filter((s) => {
      const avail = s.availability || (s.remaining <= 0 ? 'PENUH' : s.remaining <= 10 ? 'HAMPIR_PENUH' : 'TERSEDIA');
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
      {/* 1. Header Ringkas & Terfokus */}
      <ScheduleHeader
        selectedDate={selectedDate}
        sessionsCount={dateSchedules.length}
        onSelectDate={handleSelectDate}
        todayStr={todayStr}
      />

      {/* Error notification */}
      {errorMsg && (
        <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={loadSchedules}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* 2. Main Layout (Kalender di Kiri, Daftar Jadwal di Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Kolom Kiri: Kalender Bulanan & Accordion Ketentuan */}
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

        {/* Kolom Kanan: Filter & Kartu Jadwal */}
        <div className="lg:col-span-7 space-y-4">
          {/* Segmented Filter */}
          {dateSchedules.length > 0 && (
            <div className="flex items-center justify-between">
              <ScheduleFilterTabs
                activeFilter={activeFilter}
                onChangeFilter={setActiveFilter}
              />
            </div>
          )}

          {/* Schedule List / Loading / Empty State */}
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
