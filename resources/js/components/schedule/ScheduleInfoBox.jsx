import React from 'react';
import { Info } from 'lucide-react';

export default function ScheduleInfoBox({ capacity = 60 }) {
  return (
    <div className="mt-8 flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-5">
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
      <div className="text-sm text-sky-900">
        <p className="font-bold">Informasi Kapasitas & Pengelompokan</p>
        <p className="mt-1 leading-relaxed text-sky-800/90">
          Setiap jadwal melayani maksimal <b>{capacity} peserta</b>. Keberangkatan dikelompokkan ideal 7 orang — jika pesanan Anda kurang dari 7 orang, Anda dapat memilih opsi{' '}
          <b>Tunggu Kelompok</b> atau <b>Tetap Berangkat</b> saat reservasi.
        </p>
      </div>
    </div>
  );
}
