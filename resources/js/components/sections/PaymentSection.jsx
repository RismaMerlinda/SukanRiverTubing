import React from 'react';
import { CreditCard, Banknote } from 'lucide-react';

export default function PaymentSection({ settings }) {
  const pricePerPerson = Number(settings?.pricePerPerson ?? 25000);
  const idealGroupSize = Number(settings?.idealGroupSize ?? 7);
  const sampleTotal = `Rp${(idealGroupSize * pricePerPerson).toLocaleString('id-ID')}`;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6">
      <div className="mb-10 mx-auto max-w-2xl text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">Cara Pembayaran</p>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
          2 Pilihan Pembayaran
        </h2>
        <p className="mt-3 text-[#5d6a61]">
          Pilih cara pembayaran yang paling nyaman untuk Anda.
        </p>
      </div>

      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        {/* Card 1: Pembayaran Digital */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl border border-[#dce4dd] py-6 shadow-sm transition-shadow hover:shadow-md">
          <div className="p-7">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CreditCard className="h-6 w-6" />
            </span>
            <h3 className="text-lg font-extrabold">Pembayaran Lunas (QRIS / Transfer BCA)</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5d6a61]">
              Scan QRIS atau transfer ke rekening Bank BCA, lalu unggah bukti pembayaran untuk verifikasi admin dan penerbitan e-tiket.
            </p>
            <p className="mt-4 rounded-lg bg-[#ecf2ed] px-3.5 py-2.5 text-xs font-medium text-[#5d6a61]">
              Contoh: {idealGroupSize} peserta × Rp{pricePerPerson.toLocaleString('id-ID')} = {sampleTotal} (Verifikasi Admin)
            </p>
          </div>
        </div>

        {/* Card 2: Bayar di Lokasi */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl border border-[#dce4dd] py-6 shadow-sm transition-shadow hover:shadow-md">
          <div className="p-7">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
              <Banknote className="h-6 w-6" />
            </span>
            <h3 className="text-lg font-extrabold">Bayar di Lokasi</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5d6a61]">
              Pembayaran tunai saat tiba di lokasi. Slot langsung dialokasikan tanpa pembayaran online di awal.
            </p>
            <p className="mt-4 rounded-lg bg-[#ecf2ed] px-3.5 py-2.5 text-xs font-medium text-[#5d6a61]">
              Contoh: total {sampleTotal} → dibayar di kasir saat kedatangan
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
