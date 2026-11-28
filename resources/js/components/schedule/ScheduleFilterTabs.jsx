import React from 'react';

export default function ScheduleFilterTabs({ activeFilter, onChangeFilter }) {
  const tabs = [
    { id: 'ALL', label: 'Semua' },
    { id: 'TERSEDIA', label: 'Tersedia' },
    { id: 'HAMPIR_PENUH', label: 'Hampir Penuh' },
    { id: 'PENUH', label: 'Penuh' },
  ];

  return (
    <div className="mb-4">
      <div className="inline-flex rounded-xl bg-slate-100 p-1">
        {tabs.map((tab) => {
          const isActive = activeFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeFilter(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-white text-[#18251c] shadow-xs'
                  : 'text-[#5d6a61] hover:text-[#18251c]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
