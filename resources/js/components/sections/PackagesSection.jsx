import React from 'react';
import { Ticket, Users, Sparkles, BadgeCheck } from 'lucide-react';

export default function PackagesSection({ onOpenBooking, settings }) {
  const pricePerPerson = Number(settings?.pricePerPerson ?? 25000);
  const idealGroupSize = Number(settings?.idealGroupSize ?? 7);
  const formattedPrice = `Rp${pricePerPerson.toLocaleString('id-ID')}`;

  const rawWa = String(settings?.whatsapp || '081234567890').replace(/[^0-9]/g, '');
  const waNumber = rawWa.startsWith('0') ? `62${rawWa.slice(1)}` : rawWa;

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 scroll-mt-16" id="paket">
      <div className="mb-10 mx-auto max-w-2xl text-center">
        <p className="mb-2 text-sm font-bold uppercase tracking-widest text-[#247844]">Paket &amp; Tiket</p>
        <h2 className="text-2xl font-extrabold tracking-tight text-[#18251c] sm:text-3xl">
          Harga Jujur, Seru Maksimal
        </h2>
        <p className="mt-3 text-[#5d6a61]">
          Satu harga untuk semua — sudah termasuk perlengkapan lengkap dan pemandu.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Card 1: Paket Reguler (Paling Populer) */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl py-6 relative border-2 border-[#247844] shadow-xl md:-translate-y-3">
          <span className="inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-medium w-fit whitespace-nowrap border-transparent absolute -top-3 left-1/2 -translate-x-1/2 bg-[#247844] text-white shadow">
            Paling Populer
          </span>
          <div className="p-7">
            <div className="mb-1 flex items-center gap-2">
              <Ticket className="h-5 w-5 text-[#247844]" />
              <h3 className="text-lg font-extrabold">Paket Reguler</h3>
            </div>
            <p className="text-sm text-[#5d6a61]">Per orang · semua umur</p>
            <p className="mt-4 text-4xl font-extrabold text-[#247844]">
              {formattedPrice}<span className="text-base font-semibold text-[#5d6a61]"> /orang</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {[
                'Ban tubing & pelampung',
                'Helm pelindung',
                'Pemandu berpengalaman',
                'Penitipan barang',
                'Air mineral',
              ].map((fac, i) => (
                <li key={i} className="flex items-center gap-2 text-[#18251c]">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#247844]" />
                  <span>{fac}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={onOpenBooking}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm transition-all bg-[#247844] text-white shadow-xs hover:bg-[#247844]/90 h-9 px-4 py-2 mt-6 w-full font-bold cursor-pointer"
            >
              Reservasi Paket Ini
            </button>
          </div>
        </div>

        {/* Card 2: Rombongan & Keluarga */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl border border-[#dce4dd] py-6 shadow-sm">
          <div className="p-7">
            <div className="mb-1 flex items-center gap-2">
              <Users className="h-5 w-5 text-[#247844]" />
              <h3 className="text-lg font-extrabold">Rombongan &amp; Keluarga</h3>
            </div>
            <p className="text-sm text-[#5d6a61]">{idealGroupSize} orang (1 kloter penuh)</p>
            <p className="mt-4 text-4xl font-extrabold text-[#18251c]">
              {formattedPrice}<span className="text-base font-semibold text-[#5d6a61]"> /orang</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {[
                'Semua fasilitas paket reguler',
                'Prioritas pengelompokan keberangkatan',
                'Pendampingan khusus rombongan',
                'Fleksibel ubah jadwal (H-2)',
              ].map((fac, i) => (
                <li key={i} className="flex items-center gap-2 text-[#18251c]">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#247844]" />
                  <span>{fac}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={onOpenBooking}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm transition-all border border-[#dce4dd] bg-white shadow-xs hover:bg-[#ecf2ed] h-9 px-4 py-2 mt-6 w-full font-bold text-[#18251c] cursor-pointer"
            >
              Reservasi Rombongan
            </button>
          </div>
        </div>

        {/* Card 3: Sekolah & Instansi */}
        <div className="bg-white text-[#18251c] flex flex-col gap-6 rounded-xl border border-[#dce4dd] py-6 shadow-sm">
          <div className="p-7">
            <div className="mb-1 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#247844]" />
              <h3 className="text-lg font-extrabold">Sekolah &amp; Instansi</h3>
            </div>
            <p className="text-sm text-[#5d6a61]">Study tour · gathering</p>
            <p className="mt-4 text-4xl font-extrabold text-[#18251c]">
              Hubungi<span className="text-base font-semibold text-[#5d6a61]"> kami</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {[
                'Jadwal khusus rombongan besar',
                `Penjadwalan multi-kloter (@${idealGroupSize} org)`,
                'Pembayaran Lunas atau Bayar di Tempat',
                'Invoice & dokumen resmi',
              ].map((fac, i) => (
                <li key={i} className="flex items-center gap-2 text-[#18251c]">
                  <BadgeCheck className="h-4 w-4 shrink-0 text-[#247844]" />
                  <span>{fac}</span>
                </li>
              ))}
            </ul>
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent('Halo Admin Sukan River Tubing, saya ingin mengajukan reservasi untuk rombongan sekolah/instansi')}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm transition-all border border-[#dce4dd] bg-white shadow-xs hover:bg-[#ecf2ed] h-9 px-4 py-2 mt-6 w-full font-bold text-[#18251c] text-center"
            >
              Ajukan Reservasi
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
