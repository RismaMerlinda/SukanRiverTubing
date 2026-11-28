import React from 'react';
import { Calendar, Search, RotateCcw, Clock, Sparkles } from 'lucide-react';
import { formatDateFull } from '../../utils/dateHelper';

export default function DateSearchBar({
  selectedDate,
  onSelectDate,
  todayStr,
  activeSchedulesCount = 0,
  totalAvailableSlots = 0,
}) {
  const handleDateChange = (e) => {
    const val = e.target.value;
    if (val) {
      onSelectDate(val);
    }
  };

  const handleResetToday = () => {
    onSelectDate(todayStr);
  };

  return (
    <div className="mb-6 rounded-2xl border border-[#dce4dd] bg-white p-4 sm:p-5 shadow-xs">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Direct Date Search Input */}
        <div className="flex flex-1 flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <label htmlFor="search-date" className="sr-only">
              Pilih Tanggal Keberangkatan
            </label>
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#5d6a61]">
              <Calendar className="h-4 w-4 text-[#247844]" />
            </div>
            <input
              id="search-date"
              type="date"
              value={selectedDate}
              min={todayStr}
              onChange={handleDateChange}
              className="w-full rounded-xl border border-[#dce4dd] bg-slate-50/60 py-2.5 pl-10 pr-3 text-sm font-semibold text-[#18251c] transition-colors focus:border-[#247844] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#247844]/20 cursor-pointer"
            />
          </div>

          {/* Quick buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetToday}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                selectedDate === todayStr
                  ? 'border-[#247844] bg-[#247844]/10 text-[#247844]'
                  : 'border-[#dce4dd] bg-white text-[#5d6a61] hover:bg-slate-50 hover:text-[#18251c]'
              }`}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Hari Ini</span>
            </button>
          </div>
        </div>

        {/* Right: Active Date Summary Badge */}
        <div className="flex flex-wrap items-center gap-3 border-t border-[#dce4dd]/60 pt-3 lg:border-t-0 lg:pt-0">
          <div className="flex items-center gap-2 rounded-xl bg-[#247844]/5 px-3 py-2 text-xs font-medium text-[#18251c]">
            <Clock className="h-4 w-4 text-[#247844]" />
            <span>
              Tanggal Terpilih:{' '}
              <strong className="font-bold text-[#247844]">
                {formatDateFull(selectedDate)}
              </strong>
            </span>
          </div>

          {activeSchedulesCount > 0 && (
            <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 border border-emerald-200/60">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                {activeSchedulesCount} Sesi · {totalAvailableSlots} Slot Tersedia
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
