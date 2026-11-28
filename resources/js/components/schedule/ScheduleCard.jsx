import React from 'react';

export default function ScheduleCard({ schedule, onSelect }) {
  const currentParticipants = schedule.currentParticipants ?? schedule.booked ?? 0;
  const capacity = schedule.capacity ?? 7;
  const remaining = schedule.remaining ?? schedule.available ?? Math.max(0, capacity - currentParticipants);
  const percentage = capacity > 0 ? Math.min(100, Math.round((currentParticipants / capacity) * 100)) : 0;

  const availability = schedule.availability || (
    remaining <= 0 ? 'PENUH' : (remaining <= 2 || percentage >= 70 ? 'HAMPIR_PENUH' : 'TERSEDIA')
  );

  const isAvailable = availability === 'TERSEDIA' || availability === 'HAMPIR_PENUH';

  const badgeConfig = {
    TERSEDIA: {
      text: 'Tersedia',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
    },
    HAMPIR_PENUH: {
      text: 'Hampir Penuh',
      className: 'bg-amber-50 text-amber-700 border-amber-200/70',
    },
    PENUH: {
      text: 'Penuh',
      className: 'bg-rose-50 text-rose-700 border-rose-200/70',
    },
  };

  const badge = badgeConfig[availability] || badgeConfig.TERSEDIA;

  const progressColor =
    percentage >= 100
      ? 'bg-rose-500'
      : percentage >= 80
      ? 'bg-orange-500'
      : percentage >= 50
      ? 'bg-amber-400'
      : 'bg-[#247844]';

  return (
    <div
      className={`rounded-2xl border bg-white p-4 sm:p-5 transition-all ${
        isAvailable
          ? 'border-[#e5ebe6] hover:border-[#247844]/40 hover:shadow-xs'
          : 'border-slate-200/80 bg-slate-50/40 opacity-80'
      }`}
    >
      {/* 1. Bagian Utama: Jam & Status */}
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-1">
          <span className="text-xl font-extrabold text-[#18251c] tracking-tight">
            {schedule.time}
          </span>
          <span className="text-xs font-semibold text-[#5d6a61]">WIB</span>
        </div>

        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${badge.className}`}
        >
          {badge.text}
        </span>
      </div>

      {/* 2. Bagian Kapasitas & Progress Bar */}
      <div className="my-3.5 space-y-1.5">
        <div
          className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden"
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${progressColor}`}
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[#5d6a61]">
          <span>{currentParticipants}/{capacity} orang</span>
          <span
            className={`font-semibold ${
              availability === 'PENUH'
                ? 'text-rose-600'
                : remaining <= 2
                ? 'text-orange-600'
                : 'text-[#247844]'
            }`}
          >
            {availability === 'PENUH' ? 'Slot habis' : `${remaining} slot tersisa`}
          </span>
        </div>
      </div>

      {/* 3. Bagian Tindakan */}
      <div>
        {isAvailable ? (
          <button
            type="button"
            onClick={() => onSelect(schedule)}
            className="w-full inline-flex items-center justify-center rounded-xl bg-[#247844] py-2 px-3 text-xs font-bold text-white shadow-2xs hover:bg-[#1b5c33] transition-colors cursor-pointer active:scale-98"
          >
            Pilih Jadwal
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="w-full inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-100 py-2 px-3 text-xs font-medium text-slate-400 cursor-not-allowed"
          >
            Jadwal Penuh
          </button>
        )}
      </div>
    </div>
  );
}
