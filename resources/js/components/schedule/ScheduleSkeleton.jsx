import React from 'react';

export default function ScheduleSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div
          key={i}
          className="h-32 rounded-2xl border border-[#e5ebe6] bg-white p-4 animate-pulse space-y-3"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-20 rounded bg-slate-100" />
            <div className="h-5 w-14 rounded bg-slate-100" />
          </div>
          <div className="space-y-1.5 pt-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100" />
            <div className="flex justify-between">
              <div className="h-3 w-16 rounded bg-slate-100" />
              <div className="h-3 w-20 rounded bg-slate-100" />
            </div>
          </div>
          <div className="h-8 w-full rounded-xl bg-slate-100 mt-2" />
        </div>
      ))}
    </div>
  );
}
