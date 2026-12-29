import React from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import { formatDateFull } from '../../utils/dateHelper';

export default function ScheduleHeader({
  selectedDate,
  sessionsCount,
  onSelectDate,
  todayStr,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-6 border-b border-[#e5ebe6]">
      <div>
        <h1 className="text-2xl font-extrabold text-[#18251c] tracking-tight">
          {formatDateFull(selectedDate)}
        </h1>
        <p className="text-xs text-[#5d6a61] mt-0.5">
          {sessionsCount > 0
            ? `${sessionsCount} sesi tersedia`
            : 'Belum ada sesi pada tanggal ini'}
        </p>
      </div>

      <div className="flex items-center gap-2 self-start sm:self-auto">
        <input
          id="quick-date-picker"
          type="date"
          value={selectedDate}
          min={todayStr}
          onChange={(e) => e.target.value && onSelectDate(e.target.value)}
          className="h-9 rounded-xl border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#18251c] hover:border-[#247844]/40 focus:border-[#247844] focus:outline-none focus:ring-2 focus:ring-[#247844]/15 cursor-pointer shadow-2xs transition-colors"
          title="Pilih tanggal"
        />

        {selectedDate !== todayStr && (
          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#dce4dd] bg-white px-3 text-xs font-semibold text-[#247844] hover:bg-[#247844]/5 transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3 shrink-0" />
            <span>Hari Ini</span>
          </button>
        )}
      </div>
    </div>
  );
}
