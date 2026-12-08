import React from 'react';
import { Clock, Waves } from 'lucide-react';

export default function GroupingSection({ settings }) {
  const pricePerPerson = Number(settings?.pricePerPerson ?? 25000);
  const idealGroupSize = Number(settings?.idealGroupSize ?? 7);
  const formattedPrice = `Rp${pricePerPerson.toLocaleString('id-ID')}`;
  const sampleWait = `Rp${(3 * pricePerPerson).toLocaleString('id-ID')}`;
  const sampleFull = `Rp${(idealGroupSize * pricePerPerson).toLocaleString('id-ID')}`;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6">
      <div className="mb-10 mx-auto max-w-2xl text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">Sistem Keberangkatan</p>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
          Aturan Kelompok {idealGroupSize} Orang
        </h2>
        <p className="mt-3 text-[#5d6a61]">
          Setiap keberangkatan dikelompokkan ideal {idealGroupSize} orang agar perjalanan lebih seru dan aman. Pesanan di bawah {idealGroupSize} orang pun tetap bisa!
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Card 1: Opsi A */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl py-6 shadow-sm border-2 border-dashed border-[#dce4dd]">
          <div className="p-7">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                <Clock className="h-5 w-5 text-amber-600" />
              </span>
              <h3 className="text-lg font-extrabold">Opsi A — Tunggu Kelompok</h3>
            </div>
            <p className="text-sm leading-relaxed text-[#5d6a61]">
              Peserta Anda akan menunggu dan dapat digabungkan dengan peserta lain pada jadwal yang sama hingga mencapai <b>{idealGroupSize} orang</b>. Anda hanya membayar sesuai jumlah peserta.
            </p>
            <div className="mt-4 rounded-xl bg-[#ecf2ed] p-4 text-sm">
              <p className="font-semibold text-[#18251c]">Contoh: memesan 3 orang</p>
              <p className="mt-1 text-[#5d6a61]">
                Bayar 3 × {formattedPrice} = <b className="text-[#18251c]">{sampleWait}</b>
              </p>
              <span className="inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap mt-2.5 border-amber-200 bg-amber-50 text-amber-700">
                Status: Menunggu Pengelompokan
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Opsi B */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl py-6 shadow-sm border-2 border-dashed border-[#dce4dd]">
          <div className="p-7">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100">
                <Waves className="h-5 w-5 text-sky-600" />
              </span>
              <h3 className="text-lg font-extrabold">Opsi B — Tetap Berangkat</h3>
            </div>
            <p className="text-sm leading-relaxed text-[#5d6a61]">
              Anda tetap dapat berangkat dengan jumlah peserta saat ini, namun pembayaran dihitung berdasarkan <b>{idealGroupSize} orang</b> (kelompok ideal).
            </p>
            <div className="mt-4 rounded-xl bg-[#ecf2ed] p-4 text-sm">
              <p className="font-semibold text-[#18251c]">Contoh: memesan 3 orang</p>
              <p className="mt-1 text-[#5d6a61]">
                Dihitung {idealGroupSize} × {formattedPrice} = <b className="text-[#18251c]">{sampleFull}</b>
              </p>
              <span className="inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap mt-2.5 border-sky-200 bg-sky-50 text-sky-700">
                Status: Siap Berangkat
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
