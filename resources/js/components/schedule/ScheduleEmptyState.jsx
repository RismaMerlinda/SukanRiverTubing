import React from 'react';
import { CalendarX } from 'lucide-react';

export default function ScheduleEmptyState({
  filterType = 'ALL',
  onResetFilter,
  onPickToday,
}) {
  const isFilterEmpty = filterType !== 'ALL';

  return (
    <div className="rounded-2xl border border-dashed border-[#dce4dd] bg-white p-8 text-center">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-[#5d6a61]">
        <CalendarX className="h-5 w-5" />
      </div>

      <h3 className="mt-3 text-sm font-bold text-[#18251c]">
        {isFilterEmpty
          ? 'Tidak ada jadwal yang sesuai filter'
          : 'Belum ada jadwal keberangkatan pada tanggal ini'}
      </h3>

      <p className="mt-1 text-xs text-[#5d6a61] max-w-sm mx-auto">
        {isFilterEmpty
          ? 'Pilih opsi filter lain atau tampilkan semua sesi jadwal.'
          : 'Silakan pilih tanggal lain yang bertanda titik pada kalender.'}
      </p>

      <div className="mt-4">
        {isFilterEmpty ? (
          <button
            type="button"
            onClick={onResetFilter}
            className="rounded-xl border border-[#dce4dd] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#18251c] hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Tampilkan Semua
          </button>
        ) : (
          <button
            type="button"
            onClick={onPickToday}
            className="rounded-xl bg-[#247844] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1b5c33] transition-colors cursor-pointer"
          >
            Pilih Hari Ini
          </button>
        )}
      </div>
    </div>
  );
}
