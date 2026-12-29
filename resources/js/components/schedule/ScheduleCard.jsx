import React from 'react';

export default function ScheduleCard({ schedule, onSelect }) {
  const currentParticipants = schedule.currentParticipants ?? schedule.booked ?? 0;
  const capacity = schedule.capacity ?? 7;
  const remaining = schedule.remaining ?? schedule.available ?? Math.max(0, capacity - currentParticipants);
  const availability = schedule.availability || (remaining <= 0 ? 'PENUH' : 'TERSEDIA');
  const isFull = availability === 'PENUH' || schedule.is_full || remaining <= 0;

  return (
    <div
      className={`rounded-2xl border bg-white p-4 sm:p-5 transition-all ${
        !isFull
          ? 'border-[#e5ebe6] hover:border-[#247844]/40 hover:shadow-xs'
          : 'border-slate-200/80 bg-slate-50/40 opacity-80'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-1">
          <span className="text-xl font-extrabold text-[#18251c] tracking-tight">
            {schedule.time}
          </span>
          <span className="text-xs font-semibold text-[#5d6a61]">WIB</span>
        </div>

        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
            isFull
              ? 'bg-rose-50 text-rose-700 border-rose-200/70'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
          }`}
        >
          {isFull ? 'Penuh' : 'Tersedia'}
        </span>
      </div>

      <div className="my-3.5 flex items-center justify-between text-xs text-[#5d6a61]">
        <span>Kuota {capacity} Peserta</span>
        <span className={`font-semibold ${isFull ? 'text-rose-600' : 'text-[#247844]'}`}>
          {isFull ? 'Penuh' : `Sisa ${remaining} slot`}
        </span>
      </div>

      <div>
        {!isFull ? (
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
