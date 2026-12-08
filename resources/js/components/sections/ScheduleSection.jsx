import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { PublicService } from '../../services/api';
import { useRealtime } from '../../contexts/RealtimeContext';

export default function ScheduleSection({ onOpenBooking }) {
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadNearest = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await PublicService.getSchedules();
      if (res.data?.success) {
        setSchedules(res.data.data.slice(0, 4));
      }
    } catch {
      // fallback
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNearest();
  }, [loadNearest]);

  useRealtime(
    ['schedule.capacity.updated', 'payment.updated', 'reservation.confirmed', 'reservation.expired'],
    (eventName, payload) => {
      if (eventName === 'schedule.capacity.updated' && payload?.schedule?.id) {
        setSchedules((prev) =>
          prev.map((s) => (s.id === payload.schedule.id ? { ...s, ...payload.schedule } : s))
        );
      } else {
        loadNearest(true);
      }
    }
  );

  const formatDateShort = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const formatDateID = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  return (
    <section className="bg-[oklch(0.28_0.04_158)] py-20 text-white scroll-mt-16" id="jadwal-terdekat">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="mb-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-sm font-bold uppercase tracking-widest text-emerald-300">Jadwal Terdekat</p>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Jangan Sampai Kehabisan Slot</h2>
          </div>
          <button
            onClick={() => navigate('/jadwal')}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm transition-all outline-none shadow-xs h-9 px-4 py-2 bg-white/95 font-bold text-emerald-900 hover:bg-white cursor-pointer"
          >
            <span>Lihat Semua Jadwal</span>
            <ChevronRight className="ml-1 h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/15 bg-white/5 p-8 text-center text-emerald-100/70">
            Memuat jadwal terdekat…
          </div>
        ) : schedules.length === 0 ? (
          <div className="rounded-2xl border border-white/15 bg-white/5 p-8 text-center text-emerald-100/70">
            Belum ada jadwal terdekat tersedia saat ini.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {schedules.map((s) => {
              const booked = s.currentParticipants ?? s.booked ?? 0;
              const capacity = s.capacity || 7;
              const remaining = s.remaining ?? s.available ?? Math.max(0, capacity - booked);
              const percent = capacity > 0 ? Math.min(100, Math.round((booked / capacity) * 100)) : 0;
              const isFull = s.is_full || remaining <= 0;
              const isAlmostFull = !isFull && (remaining <= 2 || percent >= 70);

              return (
                <div
                  key={s.id}
                  onClick={() => !isFull && onOpenBooking(s.id)}
                  className={`rounded-2xl border border-white/10 bg-white/10 p-5 backdrop-blur transition-all shadow-sm ${
                    isFull
                      ? 'opacity-75 cursor-not-allowed'
                      : 'cursor-pointer hover:bg-white/15 hover:border-white/25'
                  }`}
                >
                  <p className="text-sm font-semibold text-emerald-200">
                    {formatDateShort(s.date)} · {s.time}
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-100/60">
                    {formatDateID(s.date)}
                  </p>

                  {/* Capacity Bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-[11px] text-emerald-100/80 mb-1">
                      <span>Terisi {booked}/{capacity}</span>
                      <span>{percent}%</span>
                    </div>
                    <div className="w-full bg-white/20 h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isFull ? 'bg-red-400' : isAlmostFull ? 'bg-amber-400' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-xs font-medium text-emerald-100/70">
                      {isFull ? 'Slot habis' : `${remaining} slot tersisa`}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        isFull
                          ? 'bg-red-500/20 text-red-200 border border-red-400/30'
                          : isAlmostFull
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                      }`}
                    >
                      {isFull ? 'Penuh' : isAlmostFull ? 'Hampir Penuh' : 'Tersedia'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
