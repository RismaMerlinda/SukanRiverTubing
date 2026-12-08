import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Info } from 'lucide-react';

export default function CTASection({ onOpenBooking }) {
  const navigate = useNavigate();

  return (
    <section className="relative overflow-hidden">
      {/* Background Image */}
      <img
        src="/images/banner-wide.jpg"
        alt="Keberangkatan river tubing di Sungai Sukan"
        className="absolute inset-0 h-full w-full object-cover"
      />
      {/* Dark Forest Gradient */}
      <div className="absolute inset-0 bg-gradient-to-r from-[oklch(0.25_0.04_158/0.92)] to-[oklch(0.30_0.05_152/0.65)]"></div>

      <div className="relative mx-auto flex w-full max-w-7xl flex-col items-start gap-6 px-4 py-20 text-white sm:px-6">
        <div className="max-w-xl">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Siap Berpetualang di Sungai Sukan?
          </h2>
          <p className="mt-3 text-emerald-50/85">
            Slot keberangkatan terbatas setiap jadwalnya. Amankan tempat Anda sekarang — bayar lunas online atau bayar penuh di lokasi.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            onClick={onOpenBooking}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md h-13 bg-emerald-400 px-8 text-base font-bold text-emerald-950 shadow-xl hover:bg-emerald-300 transition-all cursor-pointer"
          >
            <span>Reservasi Sekarang</span>
            <ArrowRight className="ml-1.5 h-5 w-5" />
          </button>
          <button
            onClick={() => navigate('/cek-reservasi')}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md h-13 border border-white/40 bg-transparent px-8 text-base font-bold text-white hover:bg-white/10 hover:text-white transition-all cursor-pointer"
          >
            <span>Cek Reservasi Saya</span>
          </button>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-emerald-100/75">
          <Info className="h-3.5 w-3.5" />
          <span>Pembayaran tersedia via transfer bank resmi atau bayar langsung di lokasi.</span>
        </p>
      </div>
    </section>
  );
}
