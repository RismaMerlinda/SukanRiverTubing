import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthYear, getMonthCalendarMatrix } from '../../utils/dateHelper';

export default function MonthlyCalendar({
  selectedDate,
  onSelectDate,
  todayStr,
  calendarSummary = {},
  onMonthChange,
}) {
  const initialDate = selectedDate ? new Date(selectedDate + 'T00:00:00Z') : new Date();
  const [currentYear, setCurrentYear] = useState(() => initialDate.getUTCFullYear());
  const [currentMonthIndex, setCurrentMonthIndex] = useState(() => initialDate.getUTCMonth());

  // Keep month view in sync if selectedDate changes
  useEffect(() => {
    if (selectedDate) {
      const d = new Date(selectedDate + 'T00:00:00Z');
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      if (y !== currentYear || m !== currentMonthIndex) {
        setCurrentYear(y);
        setCurrentMonthIndex(m);
      }
    }
  }, [selectedDate]);

  // Notify parent of month change to fetch summary
  useEffect(() => {
    const monthStr = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}`;
    if (onMonthChange) {
      onMonthChange(monthStr);
    }
  }, [currentYear, currentMonthIndex]);

  const handlePrevMonth = () => {
    if (currentMonthIndex === 0) {
      setCurrentMonthIndex(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIndex === 11) {
      setCurrentMonthIndex(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonthIndex((m) => m + 1);
    }
  };

  const matrix = getMonthCalendarMatrix(currentYear, currentMonthIndex, todayStr);
  const dayHeaders = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

  return (
    <div className="rounded-2xl border border-[#e5ebe6] bg-white p-5 shadow-xs">
      {/* Month Navigation Header */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold text-[#18251c]">
          {formatMonthYear(currentYear, currentMonthIndex)}
        </h2>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e5ebe6] text-[#5d6a61] hover:bg-slate-50 hover:text-[#18251c] transition-colors cursor-pointer"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#e5ebe6] text-[#5d6a61] hover:bg-slate-50 hover:text-[#18251c] transition-colors cursor-pointer"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Day of Week Headers */}
      <div className="grid grid-cols-7 gap-1 text-center mb-1">
        {dayHeaders.map((dh, idx) => (
          <div
            key={dh}
            className={`py-1 text-[11px] font-semibold uppercase tracking-wider ${
              idx === 0 || idx === 6 ? 'text-amber-700/80' : 'text-[#8a988e]'
            }`}
          >
            {dh}
          </div>
        ))}
      </div>

      {/* Monthly Days Grid */}
      <div className="grid grid-cols-7 gap-1 text-center">
        {matrix.map((item, idx) => {
          const { day, dateStr, isCurrentMonth, isPast } = item;
          const isSelected = selectedDate === dateStr;
          const isToday = todayStr === dateStr;

          const dateSummary = calendarSummary[dateStr];
          const hasSchedule = dateSummary && dateSummary.schedule_count > 0;
          const status = dateSummary ? dateSummary.status : 'TIDAK_ADA';

          let dotClass = 'bg-transparent';
          if (hasSchedule && !isPast) {
            if (status === 'PENUH') {
              dotClass = 'bg-rose-500';
            } else if (status === 'HAMPIR_PENUH') {
              dotClass = 'bg-amber-400';
            } else {
              dotClass = 'bg-[#247844]';
            }
          }

          const isDisabled = isPast || !isCurrentMonth;

          return (
            <button
              key={`${dateStr}-${idx}`}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectDate(dateStr)}
              className={`relative flex h-10 sm:h-11 w-full flex-col items-center justify-center rounded-xl transition-all ${
                isSelected
                  ? 'bg-[#247844] text-white shadow-xs font-bold'
                  : isToday
                  ? 'border border-[#247844]/40 font-bold text-[#247844] hover:bg-[#247844]/5'
                  : !isCurrentMonth
                  ? 'text-slate-300 opacity-30 cursor-default'
                  : isPast
                  ? 'text-slate-300 opacity-40 cursor-not-allowed'
                  : hasSchedule
                  ? 'text-[#18251c] font-semibold hover:bg-slate-50 cursor-pointer'
                  : 'text-slate-400 hover:bg-slate-50 cursor-pointer'
              }`}
            >
              <span className="text-xs sm:text-sm leading-none">{day}</span>

              {/* Status Indicator Dot */}
              <div className="mt-1 flex items-center justify-center h-1 w-full">
                {isSelected ? (
                  <span className="h-1 w-1 rounded-full bg-white" />
                ) : hasSchedule && !isPast ? (
                  <span className={`h-1 w-1 rounded-full ${dotClass}`} />
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Minimalist Inline Legend */}
      <div className="mt-4 pt-3 border-t border-[#f0f4f1] flex items-center justify-center gap-4 text-[11px] text-[#5d6a61]">
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#247844]" />
          <span>Tersedia</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
          <span>Hampir Penuh</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          <span>Penuh</span>
        </div>
      </div>
    </div>
  );
}
