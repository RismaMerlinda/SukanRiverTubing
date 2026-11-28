import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Waves, Menu, X, Calendar, Search, Phone, ShieldCheck } from 'lucide-react';

export default function Navbar({ onOpenBooking }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const navLinks = [
    { name: 'Beranda', path: '/' },
    { name: 'Jadwal & Kapasitas', path: '/jadwal' },
    { name: 'Cek Reservasi', path: '/cek-reservasi' },
  ];

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#dce4dd]/80 bg-[#fcfefc]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-3 text-left">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl shadow-sm bg-[#247844] text-white">
            <Waves className="h-5.5 w-5.5" />
          </span>
          <div>
            <div className="font-bold text-base tracking-tight text-[#18251c] leading-tight">
              Sukan River Tubing
            </div>
            <div className="text-[11px] text-[#5d6a61] flex items-center gap-1">
              <span>Panembangan, Banyumas</span>
              <span className="inline-block h-1 w-1 rounded-full bg-[#247844]"></span>
              <span className="text-[#247844] font-medium">Buka Hari Ini</span>
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1.5">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
                isActive(link.path)
                  ? 'bg-[#e5f2ea] text-[#21432e] font-semibold'
                  : 'text-[#5d6a61] hover:text-[#18251c] hover:bg-[#ecf2ed]'
              }`}
            >
              {link.name}
            </Link>
          ))}
          <a
            href="https://wa.me/6281234567890?text=Halo%20Admin%20Sukan%20River%20Tubing"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 text-sm font-medium text-[#5d6a61] hover:text-[#18251c] hover:bg-[#ecf2ed] rounded-lg transition-colors flex items-center gap-1.5"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Kontak</span>
          </a>
        </nav>

        {/* Action Button & Admin Link */}
        <div className="hidden sm:flex items-center gap-3">
          <Link
            to="/admin/login"
            className="text-xs font-medium text-[#5d6a61] hover:text-[#247844] px-2.5 py-1.5 rounded-md hover:bg-[#ecf2ed] transition-colors"
          >
            Portal Admin
          </Link>
          <button
            onClick={onOpenBooking}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#1e663a] transition-all cursor-pointer"
          >
            <Calendar className="w-4 h-4" />
            <span>Reservasi Sekarang</span>
          </button>
        </div>

        {/* Mobile menu button */}
        <div className="flex md:hidden items-center gap-2">
          <button
            onClick={onOpenBooking}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#247844] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Reservasi</span>
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-[#5d6a61] hover:text-[#18251c] rounded-lg focus:outline-none"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[#dce4dd] bg-white px-4 pt-2 pb-4 space-y-1">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setMobileMenuOpen(false)}
              className={`block px-3 py-2 text-sm font-medium rounded-lg ${
                isActive(link.path)
                  ? 'bg-[#e5f2ea] text-[#21432e] font-semibold'
                  : 'text-[#5d6a61] hover:bg-[#ecf2ed]'
              }`}
            >
              {link.name}
            </Link>
          ))}
          <a
            href="https://wa.me/6281234567890?text=Halo%20Admin%20Sukan%20River%20Tubing"
            target="_blank"
            rel="noreferrer"
            className="block px-3 py-2 text-sm font-medium text-[#5d6a61] hover:bg-[#ecf2ed] rounded-lg"
          >
            Kontak WhatsApp
          </a>
          <Link
            to="/admin/login"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 text-xs font-medium text-[#247844] hover:bg-[#e5f2ea] rounded-lg"
          >
            Portal Admin
          </Link>
        </div>
      )}
    </header>
  );
}
