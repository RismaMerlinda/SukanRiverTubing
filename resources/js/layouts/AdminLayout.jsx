import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  LayoutDashboard,
  CalendarCheck,
  Calendar,
  Users2,
  Compass,
  Coins,
  CheckSquare,
  CreditCard,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  UserCheck
} from 'lucide-react';

export default function AdminLayout({ children }) {
  const { admin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const menuItems = [
    { name: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
    { name: 'Reservasi', path: '/admin/reservasi', icon: CalendarCheck },
    { name: 'Jadwal & Slot', path: '/admin/jadwal', icon: Calendar },
    { name: 'Pengelompokan', path: '/admin/pengelompokan', icon: Users2 },
    { name: 'Data Pemandu', path: '/admin/pemandu', icon: Compass },
    { name: 'Honor Pemandu', path: '/admin/honor-pemandu', icon: Coins },
    { name: 'Konfirmasi Perubahan', path: '/admin/konfirmasi', icon: CheckSquare },
    { name: 'Verifikasi Pembayaran', path: '/admin/pembayaran', icon: CreditCard },
    { name: 'Laporan Rekap', path: '/admin/laporan', icon: BarChart3 },
    { name: 'Pengaturan Sistem', path: '/admin/pengaturan', icon: Settings },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  const isActive = (path) => location.pathname === path;

  return (
    <div className="h-screen overflow-hidden bg-[#f4f7f4] text-[#18251c] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}

      {/* Sidebar (fixed height, never scrolls off-screen) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 h-screen bg-[#142c1f] text-[#e3eae4] transform transition-transform duration-200 ease-in-out md:translate-x-0 md:static flex flex-col ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between px-5 border-b border-[#284434]">
          <Link to="/admin/dashboard" className="flex items-center gap-3">
            <img
              src="/images/logo-sukan.png"
              alt="Logo Sukan River Tubing"
              className="h-10 w-10 object-contain shrink-0 drop-shadow-xs"
            />
            <div>
              <span className="font-bold text-base tracking-tight text-white block leading-tight">Sukan Tubing</span>
              <span className="text-xs text-[#8ca393] block">Admin Portal</span>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-[#a2b5a7] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto no-scrollbar px-3 py-3 space-y-0.5">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2 text-sm font-medium rounded-xl transition-all ${
                  active
                    ? 'bg-[#203c2c] text-white font-semibold shadow-xs'
                    : 'text-[#a2b5a7] hover:bg-[#1a3828] hover:text-white'
                }`}
              >
                <Icon className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-[#3b9555]' : 'text-[#8ca393]'}`} />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* User & Public Link Footer */}
        <div className="p-4 border-t border-[#284434] space-y-3">
          <Link
            to="/"
            target="_blank"
            className="block text-center text-xs font-medium py-2 px-3 rounded-lg bg-[#203c2c] text-[#a2b5a7] hover:text-white hover:bg-[#274836] transition-colors"
          >
            Lihat Website Publik ↗
          </Link>
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2.5 truncate">
              <div className="w-8 h-8 rounded-full bg-[#3b9555] flex items-center justify-center text-sm font-bold text-white shrink-0">
                {admin?.name?.charAt(0) || 'A'}
              </div>
              <div className="truncate">
                <p className="text-sm font-semibold text-white truncate">{admin?.name || 'Admin'}</p>
                <p className="text-xs text-[#8ca393] truncate">{admin?.email || ''}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              className="p-2 rounded-lg text-[#8ca393] hover:text-[#e40014] hover:bg-[#203c2c] transition-colors cursor-pointer"
            >
              <LogOut className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Top Header */}
        <header className="h-16 border-b border-[#dce4dd] bg-white flex items-center justify-between px-4 sm:px-6 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 rounded-lg text-[#5d6a61] hover:bg-[#ecf2ed]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold text-[#18251c]">
              Panel Manajemen Operasional
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-[#e5f2ea] text-[#21432e]">
              <span className="w-2 h-2 rounded-full bg-[#247844] animate-pulse"></span>
              Sistem Aktif (JWT Protected)
            </span>
            <button
              onClick={handleLogout}
              className="text-sm font-medium text-[#5d6a61] hover:text-[#e40014] flex items-center gap-1.5 py-1.5 px-3 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto p-5 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1400px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
