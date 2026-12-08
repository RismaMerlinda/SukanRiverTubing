import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Menu, X, User, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export default function Navbar({ onOpenBooking }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('beranda');

  useEffect(() => {
    if (location.pathname !== '/') {
      setActiveSection('');
      return;
    }

    const handleScroll = () => {
      const scrollY = window.scrollY;
      const faqEl = document.getElementById('faq');
      const paketEl = document.getElementById('paket');
      const tentangEl = document.getElementById('tentang');

      if (faqEl && scrollY >= faqEl.offsetTop - 160) {
        setActiveSection('faq');
      } else if (paketEl && scrollY >= paketEl.offsetTop - 160) {
        setActiveSection('paket');
      } else if (tentangEl && scrollY >= tentangEl.offsetTop - 160) {
        setActiveSection('tentang');
      } else {
        setActiveSection('beranda');
      }
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [location.pathname]);

  const navItems = [
    { label: 'Beranda', path: '/', sectionId: 'beranda' },
    { label: 'Tentang', path: '/', sectionId: 'tentang' },
    { label: 'Paket Wisata', path: '/', sectionId: 'paket' },
    { label: 'Jadwal', path: '/jadwal' },
    { label: 'FAQ', path: '/', sectionId: 'faq' },
    { label: 'Cek Reservasi', path: '/cek-reservasi' },
  ];

  const isActive = (item) => {
    if (item.sectionId) {
      return location.pathname === '/' && activeSection === item.sectionId;
    }
    if (item.path === '/jadwal') {
      return location.pathname.startsWith('/jadwal') || location.pathname.startsWith('/kapasitas');
    }
    return location.pathname.startsWith(item.path);
  };

  const handleNavClick = (item) => {
    setMobileMenuOpen(false);
    if (item.sectionId) {
      if (location.pathname === '/') {
        if (item.sectionId === 'beranda') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          document.getElementById(item.sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }
        setActiveSection(item.sectionId);
      } else {
        navigate('/', { state: { scrollTo: item.sectionId } });
      }
      return;
    }
    navigate(item.path);
  };

  const handleAdminClick = () => {
    setMobileMenuOpen(false);
    navigate(isAuthenticated ? '/admin/dashboard' : '/admin/login');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-[#dce4dd]/70 bg-white/90 backdrop-blur-lg">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => handleNavClick(navItems[0])}
          className="flex shrink-0 items-center gap-2.5 text-left cursor-pointer"
          aria-label="Beranda Sukan River Tubing"
        >
          <img
            src="/images/logo-sukan.png"
            alt="Logo Sukan River Tubing"
            className="h-10 w-10 object-contain shrink-0 drop-shadow-xs"
          />
          <span className="leading-tight">
            <span className="block font-extrabold tracking-tight text-[#18251c]">Sukan River Tubing</span>
            <span className="block text-[11px] font-medium text-[#5d6a61]">Panembangan · Banyumas</span>
          </span>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
          {navItems.map((item) => {
            const active = isActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#247844]/10 text-[#247844]'
                    : 'text-[#18251c]/75 hover:bg-[#ecf2ed] hover:text-[#18251c]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Desktop Right Actions: Reservasi + Icon Login (paling kanan) */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenBooking}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm transition-all outline-none bg-[#247844] text-white hover:bg-[#1e663a] h-9 px-4 font-semibold shadow-sm cursor-pointer"
          >
            Reservasi
          </button>

          <button
            type="button"
            onClick={handleAdminClick}
            title={isAuthenticated ? 'Dashboard' : 'Login'}
            aria-label={isAuthenticated ? 'Dashboard' : 'Login'}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-[#dce4dd] bg-white text-[#18251c]/80 hover:border-[#247844]/40 hover:bg-[#e5f2ea] hover:text-[#247844] transition-all shadow-2xs cursor-pointer"
          >
            {isAuthenticated ? (
              <LayoutDashboard className="h-4.5 w-4.5" />
            ) : (
              <User className="h-4.5 w-4.5" />
            )}
          </button>
        </div>

        {/* Tablet & Mobile Right Controls */}
        <div className="flex items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={handleAdminClick}
            title={isAuthenticated ? 'Dashboard' : 'Login'}
            aria-label={isAuthenticated ? 'Dashboard' : 'Login'}
            className="inline-flex size-9 items-center justify-center rounded-lg border border-[#dce4dd] bg-white text-[#18251c]/80 hover:border-[#247844]/40 hover:bg-[#e5f2ea] hover:text-[#247844] transition-colors shadow-2xs cursor-pointer"
          >
            {isAuthenticated ? (
              <LayoutDashboard className="h-4.5 w-4.5" />
            ) : (
              <User className="h-4.5 w-4.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="inline-flex items-center justify-center rounded-lg border border-[#dce4dd] bg-white shadow-xs hover:bg-[#ecf2ed] size-9 cursor-pointer"
            aria-label="Buka menu navigasi"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-b border-[#dce4dd] bg-white px-4 py-3 space-y-1 shadow-lg">
          {navItems.map((item) => {
            const active = isActive(item);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#247844]/10 text-[#247844]'
                    : 'text-[#18251c]/75 hover:bg-[#ecf2ed] hover:text-[#18251c]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-2.5 mt-2 border-t border-[#dce4dd]">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenBooking();
              }}
              className="w-full inline-flex items-center justify-center rounded-lg bg-[#247844] text-white py-2.5 text-sm font-bold shadow-sm hover:bg-[#1e663a] transition-colors cursor-pointer"
            >
              Reservasi
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
