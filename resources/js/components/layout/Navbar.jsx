import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Waves, ArrowRight, Menu, X } from 'lucide-react';

export default function Navbar({ onOpenBooking }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const navItems = [
    { label: 'Beranda', path: '/' },
    { label: 'Jadwal', path: '/jadwal' },
    { label: 'Kapasitas', path: '/kapasitas' },
    { label: 'Cek Reservasi', path: '/cek-reservasi' },
  ];

  const handleNavClick = (path) => {
    navigate(path);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#dce4dd]/60 bg-white/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Logo & Brand */}
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
          aria-label="Beranda Sukan River Tubing"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl shadow-sm bg-[#247844] text-white">
            <Waves className="h-5.5 w-5.5" />
          </span>
          <span className="leading-tight">
            <span className="block font-extrabold tracking-tight text-[#18251c]">Sukan River Tubing</span>
            <span className="block text-[11px] font-medium text-[#5d6a61]">Panembangan · Banyumas</span>
          </span>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Navigasi utama">
          {navItems.map((item) => (
            <button
              key={item.path}
              onClick={() => handleNavClick(item.path)}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                isActive(item.path)
                  ? 'bg-[#247844]/10 text-[#247844]'
                  : 'text-[#18251c]/70 hover:bg-[#ecf2ed] hover:text-[#18251c]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Desktop CTA Button */}
        <div className="hidden md:block">
          <button
            onClick={onOpenBooking}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm transition-all outline-none bg-[#247844] text-white hover:bg-[#247844]/90 h-9 px-4 py-2 font-semibold shadow-sm cursor-pointer"
          >
            <span>Reservasi Sekarang</span>
            <ArrowRight className="ml-1 h-4 w-4" />
          </button>
        </div>

        {/* Mobile menu button */}
        <div className="md:hidden">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium border border-[#dce4dd] bg-white shadow-xs hover:bg-[#ecf2ed] size-9 cursor-pointer"
            aria-label="Buka menu navigasi"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[#dce4dd] bg-white px-4 py-3 space-y-1 shadow-lg animate-in slide-in-from-top-2 duration-150">
          {navItems.map((item) => (
            <button
              key={item.path}
              onClick={() => handleNavClick(item.path)}
              className={`block w-full text-left rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                isActive(item.path)
                  ? 'bg-[#247844]/10 text-[#247844]'
                  : 'text-[#18251c]/70 hover:bg-[#ecf2ed] hover:text-[#18251c]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenBooking();
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#247844] text-white py-2.5 text-sm font-bold shadow-sm"
            >
              <span>Reservasi Sekarang</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
