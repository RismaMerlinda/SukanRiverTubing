import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowLeft,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

export default function AdminLoginPage() {
  const { login, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ identifier: '', password: '' });

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [authLoading, isAuthenticated, navigate]);

  const handleIdentifierChange = (e) => {
    setIdentifier(e.target.value);
    if (fieldErrors.identifier) {
      setFieldErrors((prev) => ({ ...prev, identifier: '' }));
    }
    if (errorMsg) setErrorMsg('');
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: '' }));
    }
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const trimmedIdentifier = identifier.trim();
    const nextErrors = {
      identifier: trimmedIdentifier ? '' : 'Username atau email wajib diisi.',
      password: password ? '' : 'Password wajib diisi.',
    };

    if (nextErrors.identifier || nextErrors.password) {
      setFieldErrors(nextErrors);
      setErrorMsg('Mohon lengkapi username/email dan password terlebih dahulu.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await login(trimmedIdentifier, password);
      if (res.success) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        setErrorMsg(res.message || 'Login gagal. Periksa kembali kredensial Anda.');
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Username/email atau password tidak valid.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[oklch(0.24_0.035_155)] p-4 sm:p-6">
      {/* Subtle River Background & Forest Gradient Overlay matching reference */}
      <img
        src="/images/river-1.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-25"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.24_0.035_155/0.8)] to-[oklch(0.20_0.03_155/0.95)]" />

      <div className="relative w-full max-w-md">
        {/* Brand Identity Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <Link
            to="/"
            className="mb-3 inline-flex items-center justify-center transition-transform hover:scale-105"
            aria-label="Kembali ke Beranda Sukan River Tubing"
          >
            <img
              src="/images/logo-sukan.png"
              alt="Logo Sukan River Tubing"
              className="h-20 w-20 object-contain drop-shadow-lg"
            />
          </Link>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-emerald-200 mb-3 backdrop-blur">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            <span>Akses Khusus Administrator</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            Admin Sukan River Tubing
          </h1>
          <p className="mt-1.5 text-sm text-emerald-100/70">
            Kelola reservasi, jadwal, kapasitas, dan operasional wisata.
          </p>
        </div>

        {/* Centered Login Card */}
        <div className="rounded-3xl border border-white/10 bg-white p-7 shadow-2xl sm:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Username or Email Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-identifier"
                className="block text-sm font-bold text-[#18251c]"
              >
                Username atau Email
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6a61]" />
                <input
                  id="admin-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="Masukkan username atau email admin"
                  value={identifier}
                  onChange={handleIdentifierChange}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.identifier)}
                  className={`flex h-11 w-full rounded-xl border bg-[#fcfefc] pl-10 pr-4 text-sm text-[#18251c] shadow-xs outline-none transition-colors placeholder:text-[#5d6a61]/60 focus-visible:ring-2 ${
                    fieldErrors.identifier
                      ? 'border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-500/20'
                      : 'border-[#dce4dd] focus-visible:border-[#247844] focus-visible:ring-[#247844]/20'
                  }`}
                />
              </div>
              {fieldErrors.identifier && (
                <p className="text-xs font-medium text-rose-600">{fieldErrors.identifier}</p>
              )}
            </div>

            {/* Password Field with Visibility Toggle */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-sm font-bold text-[#18251c]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6a61]" />
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={handlePasswordChange}
                  disabled={submitting}
                  aria-invalid={Boolean(fieldErrors.password)}
                  className={`flex h-11 w-full rounded-xl border bg-[#fcfefc] pl-10 pr-11 text-sm text-[#18251c] shadow-xs outline-none transition-colors placeholder:text-[#5d6a61]/60 focus-visible:ring-2 ${
                    fieldErrors.password
                      ? 'border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-500/20'
                      : 'border-[#dce4dd] focus-visible:border-[#247844] focus-visible:ring-[#247844]/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#5d6a61] hover:bg-[#ecf2ed] hover:text-[#18251c] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs font-medium text-rose-600">{fieldErrors.password}</p>
              )}
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#247844] px-4 text-base font-bold text-white shadow-sm transition-all hover:bg-[#1e663a] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Login</span>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-[#dce4dd] pt-4 text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5d6a61] hover:text-[#247844] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Halaman Utama</span>
            </Link>
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-emerald-100/55">
          Area khusus pengelola Sukan River Tubing. Pengunjung umum dapat mengakses layanan wisata tanpa login.
        </p>
      </div>
    </div>
  );
}
