import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Waves, Lock, Mail, ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';

export default function AdminLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('admin@sukanrivertubing.com');
  const [password, setPassword] = useState('admin123');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email || !password) {
      setErrorMsg('Email dan password harus diisi.');
      return;
    }

    try {
      setLoading(true);
      const res = await login(email, password);
      if (res.success) {
        navigate('/admin/dashboard');
      } else {
        setErrorMsg(res.message || 'Login gagal.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Email atau password salah.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7f4] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#247844] text-white shadow-md mb-4">
          <Waves className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-extrabold text-[#18251c]">Portal Admin Sukan Tubing</h2>
        <p className="mt-1 text-xs text-[#5d6a61]">
          Masuk untuk mengelola operasional, jadwal, pengelompokan, dan pemandu
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="rounded-2xl bg-white p-8 shadow-sm border border-[#dce4dd] space-y-6">
          {errorMsg && (
            <div className="p-3 text-xs text-[#e40014] bg-red-50 border border-red-200 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#18251c] mb-1">Email Akun Admin</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 w-4 h-4 text-[#5d6a61]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="admin@sukanrivertubing.com"
                  className="w-full text-sm rounded-xl border border-[#dce4dd] pl-10 pr-3.5 py-2.5 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#18251c] mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 w-4 h-4 text-[#5d6a61]" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full text-sm rounded-xl border border-[#dce4dd] pl-10 pr-3.5 py-2.5 text-[#18251c] focus:outline-none focus:ring-2 focus:ring-[#247844]"
                />
              </div>
            </div>

            {/* Hint Box */}
            <div className="p-3 rounded-xl bg-[#e5f2ea]/60 border border-[#247844]/20 text-[11px] text-[#21432e] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#247844] shrink-0 mt-0.5" />
              <div>
                <strong>Kredensial Default Demo:</strong>
                <div>Email: <code className="bg-white px-1 rounded">admin@sukanrivertubing.com</code></div>
                <div>Password: <code className="bg-white px-1 rounded">admin123</code></div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#247844] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#1e663a] transition-all disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-center pt-2 border-t border-[#dce4dd]">
            <a href="#/" className="text-xs font-medium text-[#5d6a61] hover:text-[#247844]">
              ← Kembali ke Halaman Utama
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
