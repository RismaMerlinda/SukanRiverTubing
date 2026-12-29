import React from 'react';
import { Info } from 'lucide-react';

export default function ScheduleInfoBox({ idealGroupSize = 7 }) {
  return (
    <div className="mt-8 flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-5">
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
      <div className="text-sm text-sky-900">
        <p className="font-bold">Informasi Pengelompokan Peserta</p>
        <p className="mt-1 leading-relaxed text-sky-800/90">
          Pengelompokan kloter ideal adalah <b>{idealGroupSize} orang per kloter</b> — jika pesanan kurang dari {idealGroupSize} orang, Anda tetap dapat memilih opsi <b>Tunggu Kelompok</b> atau <b>Tetap Berangkat</b>.
        </p>
      </div>
    </div>
  );
}
