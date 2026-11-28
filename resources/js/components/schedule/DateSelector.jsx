import React from 'react';
import { dayShort, formatDateShort, isWeekend } from '../../utils/dateHelper';

export default function DateSelector({ dates, selectedDate, onSelectDate, schedulesByDate = {} }) {
  return (
    <div className="mb-8">
      <div className="grid grid-flow-col auto-cols-max gap-2 overflow-x-auto pb-2 scrollbar-thin">
        {dates.map((dateStr) => {
          const isSelected = selectedDate === dateStr;
          const weekend = isWeekend(dateStr);
          const daySchedules = schedulesByDate[dateStr] || [];
          const count = daySchedules.length;
          const isDisabled = count === 0;

          const dayLabel = dayShort(dateStr);
          const dayNumber = dateStr.slice(8, 10);
          const monthLabel = formatDateShort(dateStr).split(' ')[1];

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => onSelectDate(dateStr)}
              disabled={isDisabled}
              className={`flex w-[86px] flex-col items-center rounded-xl border px-3 py-3 transition-all cursor-pointer ${
                isSelected
                  ? 'border-[#247844] bg-[#247844] text-white shadow-md'
                  : 'border-[#dce4dd] bg-white hover:border-[#247844]/40 hover:bg-slate-50'
              } ${isDisabled ? 'cursor-not-allowed opacity-40' : ''}`}
            >
              <span
                className={`text-[11px] font-bold uppercase ${
                  isSelected ? 'text-emerald-100' : 'text-[#5d6a61]'
                }`}
              >
                {dayLabel}
              </span>
              <span className="mt-0.5 text-xl font-extrabold">{dayNumber}</span>
              <span
                className={`text-[10px] ${
                  isSelected ? 'text-emerald-100/80' : 'text-[#5d6a61]'
                }`}
              >
                {monthLabel}
              </span>

              {weekend && !isSelected && (
                <span className="mt-1 rounded-full bg-amber-100 px-1.5 text-[9px] font-bold text-amber-700">
                  POPULER
                </span>
              )}
              {weekend && isSelected && (
                <span className="mt-1 rounded-full bg-white/20 px-1.5 text-[9px] font-bold text-white">
                  POPULER
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
