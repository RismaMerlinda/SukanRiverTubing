import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, ArrowRight, CalendarDays, Users, Ticket, LifeBuoy, ShieldCheck } from 'lucide-react';

export default function HeroSection({ onOpenBooking, settings, stats }) {
  const navigate = useNavigate();

  const pricePerPerson = Number(settings?.pricePerPerson ?? 25000);
  const idealGroupSize = Number(settings?.idealGroupSize ?? 7);
  const totalParticipants = stats?.total_participants;
  const totalGuides = stats?.total_guides;

  return (
    <section id="beranda" className="relative overflow-hidden">
      {/* Background Image */}
      <img
        src="/images/hero-1.jpg"
        alt="Peserta river tubing menikmati arus Sungai Sukan"
        className="absolute inset-0 h-full w-full object-cover"
      />
      {/* Dark Nature Overlay matching reference oklch gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.25_0.04_158/0.75)] via-[oklch(0.27_0.04_158/0.55)] to-[oklch(0.22_0.035_152/0.9)]"></div>

      {/* Main Container */}
      <div className="relative mx-auto flex min-h-[88vh] w-full max-w-7xl flex-col items-center justify-center px-4 py-24 text-center text-white sm:px-6">
        <div>
          {/* Location Badge */}
          <span className="inline-flex items-center justify-center rounded-md border w-fit whitespace-nowrap mb-5 border-white/25 bg-white/10 px-4 py-1.5 text-sm font-semibold text-emerald-100 backdrop-blur shadow-xs">
            <MapPin className="mr-1.5 h-3.5 w-3.5" />
            <span>{settings?.location || 'Desa Panembangan · Cilongok · Banyumas'}</span>
          </span>

          {/* Heading */}
          <h1 className="mx-auto max-w-3xl text-4xl font-extrabold leading-tight tracking-tight drop-shadow-sm sm:text-5xl lg:text-6xl">
            Saatnya Rasakan Serunya <span className="text-emerald-300">Sukan River Tubing</span>
          </h1>

          {/* Subtitle */}
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-emerald-50/85 sm:text-lg">
            Petualangan menyusuri aliran Sungai Sukan dengan suasana alam Panembangan — seru, aman, dan berkesan bersama keluarga maupun teman.
          </p>

          {/* CTA Buttons */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              onClick={onOpenBooking}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all outline-none bg-[#247844] text-white hover:bg-[#247844]/90 rounded-md h-13 px-8 text-base font-bold shadow-xl shadow-emerald-950/30 cursor-pointer"
            >
              <span>Reservasi Sekarang</span>
              <ArrowRight className="ml-1.5 h-5 w-5" />
            </button>
            <button
              onClick={() => navigate('/jadwal')}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all outline-none shadow-xs rounded-md h-13 bg-white/95 px-8 text-base font-bold text-emerald-900 hover:bg-white cursor-pointer"
            >
              <CalendarDays className="mr-1.5 h-5 w-5" />
              <span>Lihat Jadwal</span>
            </button>
          </div>
        </div>

        {/* 4 Live Database Stat Cards */}
        <div className="mt-14 grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-4 backdrop-blur-md">
            <Users className="mx-auto mb-1.5 h-5 w-5 text-emerald-300" />
            <p className="text-lg font-extrabold leading-none">
              {totalParticipants !== undefined ? `${totalParticipants} Org` : '—'}
            </p>
            <p className="mt-1 text-[11px] font-medium text-emerald-50/75">Peserta terdaftar</p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-4 backdrop-blur-md">
            <Ticket className="mx-auto mb-1.5 h-5 w-5 text-emerald-300" />
            <p className="text-lg font-extrabold leading-none">
              Rp{pricePerPerson.toLocaleString('id-ID')}
            </p>
            <p className="mt-1 text-[11px] font-medium text-emerald-50/75">Harga per orang</p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-4 backdrop-blur-md">
            <LifeBuoy className="mx-auto mb-1.5 h-5 w-5 text-emerald-300" />
            <p className="text-lg font-extrabold leading-none">{idealGroupSize} Orang</p>
            <p className="mt-1 text-[11px] font-medium text-emerald-50/75">Kuota awal per sesi</p>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-4 backdrop-blur-md">
            <ShieldCheck className="mx-auto mb-1.5 h-5 w-5 text-emerald-300" />
            <p className="text-lg font-extrabold leading-none">
              {totalGuides !== undefined ? `${totalGuides} Guide` : '—'}
            </p>
            <p className="mt-1 text-[11px] font-medium text-emerald-50/75">Pemandu lokal</p>
          </div>
        </div>
      </div>
    </section>
  );
}
