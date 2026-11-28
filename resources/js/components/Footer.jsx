import React from 'react';
import { Link } from 'react-router-dom';
import { Waves, MapPin, Phone, Mail, Clock, ShieldCheck, Heart } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-[#dce4dd] bg-[#142c1f] text-[#e3eae4]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          {/* Brand & Bio */}
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3b9555] text-white">
                <Waves className="h-5 w-5" />
              </span>
              <span className="text-lg font-bold text-white tracking-tight">Sukan River Tubing</span>
            </div>
            <p className="text-sm text-[#a2b5a7] leading-relaxed">
              Wahana petualangan river tubing resmi menyusuri aliran Sungai Sukan dengan suasana alam Desa Panembangan, Cilongok, Banyumas yang asri dan aman.
            </p>
            <div className="flex items-center gap-2 text-xs text-[#a2b5a7]">
              <ShieldCheck className="w-4 h-4 text-[#3b9555]" />
              <span>Standar Keamanan Internasional & Pemandu Rescue</span>
            </div>
          </div>

          {/* Nav Links */}
          <div>
            <h3 className="text-sm font-semibold text-white tracking-wider uppercase mb-4">Navigasi Cepat</h3>
            <ul className="space-y-2.5 text-sm text-[#a2b5a7]">
              <li>
                <Link to="/" className="hover:text-white transition-colors">Beranda</Link>
              </li>
              <li>
                <Link to="/jadwal" className="hover:text-white transition-colors">Jadwal & Ketersediaan</Link>
              </li>
              <li>
                <Link to="/cek-reservasi" className="hover:text-white transition-colors">Cek Status Reservasi</Link>
              </li>
              <li>
                <Link to="/admin/login" className="hover:text-white transition-colors">Login Admin</Link>
              </li>
            </ul>
          </div>

          {/* Jam Operasional */}
          <div>
            <h3 className="text-sm font-semibold text-white tracking-wider uppercase mb-4">Jam Operasional</h3>
            <ul className="space-y-2.5 text-sm text-[#a2b5a7]">
              <li className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-[#3b9555] mt-0.5 shrink-0" />
                <div>
                  <div className="text-white font-medium">Setiap Hari</div>
                  <div className="text-xs">08:00 - 16:30 WIB</div>
                </div>
              </li>
              <li className="text-xs text-[#8ca393]">
                Slot Keberangkatan: 08:30, 10:00, 13:00, 14:30 WIB
              </li>
              <li className="text-xs text-[#8ca393]">
                Disarankan reservasi minimal H-1 untuk memastikan slot pelampung & pemandu.
              </li>
            </ul>
          </div>

          {/* Lokasi & Kontak */}
          <div>
            <h3 className="text-sm font-semibold text-white tracking-wider uppercase mb-4">Kontak & Lokasi</h3>
            <ul className="space-y-3 text-sm text-[#a2b5a7]">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#3b9555] mt-0.5 shrink-0" />
                <span>Desa Panembangan, Kec. Cilongok, Kabupaten Banyumas, Jawa Tengah 53162</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#3b9555] shrink-0" />
                <a href="https://wa.me/6281234567890" target="_blank" rel="noreferrer" className="hover:text-white">
                  +62 812-3456-7890
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#3b9555] shrink-0" />
                <span>info@sukanrivertubing.com</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-[#284434] pt-6 flex flex-col md:flex-row items-center justify-between text-xs text-[#8ca393] gap-4">
          <p>© {new Date().getFullYear()} Sukan River Tubing. Seluruh hak cipta dilindungi undang-undang.</p>
          <p className="flex items-center gap-1">
            Dibangun dengan rasa bangga untuk pariwisata Desa Panembangan
          </p>
        </div>
      </div>
    </footer>
  );
}
