import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Waves, MapPin, Phone, Clock, ShieldCheck } from 'lucide-react';

export default function Footer({ onOpenBooking }) {
  const navigate = useNavigate();

  return (
    <footer className="mt-auto bg-[#183625] text-emerald-50/90">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3">
        {/* Column 1: Brand & About */}
        <div>
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
            aria-label="Beranda Sukan River Tubing"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl shadow-sm bg-emerald-400/20 text-emerald-200">
              <Waves className="h-5.5 w-5.5" />
            </span>
            <span className="leading-tight">
              <span className="block font-extrabold tracking-tight text-white">Sukan River Tubing</span>
              <span className="block text-[11px] font-medium text-emerald-200/80">Panembangan · Banyumas</span>
            </span>
          </button>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-emerald-100/70">
            Petualangan menyusuri aliran Sungai Sukan dengan suasana alam Desa Panembangan. Aman, seru, dan berkesan bersama pemandu berpengalaman.
          </p>
          <div className="mt-4 flex gap-2">
            <span
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              role="button"
              aria-label="Instagram"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5"></rect>
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"></line>
              </svg>
            </span>
            <span
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              role="button"
              aria-label="Facebook"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
              </svg>
            </span>
            <span
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
              role="button"
              aria-label="YouTube"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"></path>
                <path d="m10 15 5-3-5-3z"></path>
              </svg>
            </span>
          </div>
        </div>

        {/* Column 2: Kontak & Lokasi */}
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-emerald-200">Kontak &amp; Lokasi</h3>
          <ul className="space-y-3 text-sm text-emerald-100/80">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>Desa Panembangan, Kec. Cilongok, Kab. Banyumas, Jawa Tengah</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>0812-2710-8910 (WhatsApp)</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>Setiap hari, 07.00 – 16.00 WIB</span>
            </li>
          </ul>
        </div>

        {/* Column 3: Tautan Cepat */}
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-emerald-200">Tautan Cepat</h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button onClick={() => navigate('/')} className="text-emerald-100/80 transition-colors hover:text-white cursor-pointer">
                Beranda
              </button>
            </li>
            <li>
              <button onClick={() => navigate('/jadwal')} className="text-emerald-100/80 transition-colors hover:text-white cursor-pointer">
                Jadwal
              </button>
            </li>
            <li>
              <button onClick={() => navigate('/kapasitas')} className="text-emerald-100/80 transition-colors hover:text-white cursor-pointer">
                Kapasitas
              </button>
            </li>
            <li>
              <button onClick={() => navigate('/cek-reservasi')} className="text-emerald-100/80 transition-colors hover:text-white cursor-pointer">
                Cek Reservasi
              </button>
            </li>
            <li>
              <button onClick={onOpenBooking} className="font-semibold text-emerald-200 transition-colors hover:text-white cursor-pointer">
                Reservasi Sekarang
              </button>
            </li>
          </ul>
          <button
            onClick={() => navigate('/admin/login')}
            className="mt-6 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-emerald-100/70 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Login Admin</span>
          </button>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-emerald-100/50 sm:flex-row sm:px-6">
          <p>© 2026 Sukan River Tubing · Desa Panembangan, Banyumas</p>
          <p className="flex items-center gap-1.5">
            <Waves className="h-3.5 w-3.5" />
            <span>Prototipe Sistem Reservasi</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
