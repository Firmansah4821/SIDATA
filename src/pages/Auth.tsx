import { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  User,
  Lock,
  ArrowRight,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import { consumeSessionExpired } from '@/hooks/useIdleTimeout';
import { useAppIdentity } from '@/hooks/useAppIdentity';
import type { AppIdentity } from '@/lib/app-identity';
import ArchiveVaultAnimation from '@/components/sidata/ArchiveVaultAnimation';
import { isSupabaseConfigured } from '@/integrations/supabase/client';

interface AuthError {
  message?: string;
  status?: number;
}

interface AuthPageProps {
  onSignIn: (username: string, password: string) => Promise<AuthError | null>;
}

// Batas waktu tunggu proses login — agar tidak pernah menggantung tanpa umpan balik.
const LOGIN_TIMEOUT_MS = 10000;
const LOGIN_TIMEOUT = '__LOGIN_TIMEOUT__';

function getQuickOperatorCredentials(identity: AppIdentity): { username: string; password: string } {
  const configuredUser = identity.quickOperatorUsername?.trim() || '';
  const configuredPass = identity.quickOperatorPassword || '';
  if (configuredUser && configuredPass) {
    return { username: configuredUser, password: configuredPass };
  }
  const envUser = (import.meta.env.VITE_OPERATOR_USERNAME || '').trim();
  const envPass = import.meta.env.VITE_OPERATOR_PASSWORD || '';
  if (envUser && envPass) {
    return { username: envUser, password: envPass };
  }
  return isSupabaseConfigured
    ? { username: 'operator', password: 'operator123' }
    : { username: 'petugas', password: 'petugas123' };
}

export default function AuthPage({ onSignIn }: AuthPageProps) {
  const { identity, logoSrc } = useAppIdentity();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'none' | 'manual' | 'quick'>('none');
  const [error, setError] = useState('');
  const [shakeCount, setShakeCount] = useState(0);
  const [sessionExpired, setSessionExpired] = useState(false);

  const isLoading = loadingMode !== 'none';

  // Pesan auto-logout 15 menit tidak aktif — tampilkan sekali di halaman login.
  useEffect(() => {
    if (consumeSessionExpired()) setSessionExpired(true);
  }, []);

  const triggerError = (msg: string) => {
    setError(msg);
    setShakeCount((c) => c + 1);
  };

  const executeLogin = async (
    targetUser: string,
    targetPass: string,
    mode: 'manual' | 'quick'
  ) => {
    setError('');
    setSessionExpired(false);
    setLoadingMode(mode);

    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const raced = await Promise.race([
        onSignIn(targetUser.trim(), targetPass),
        new Promise<typeof LOGIN_TIMEOUT>((resolve) => {
          timeoutTimer = setTimeout(() => resolve(LOGIN_TIMEOUT), LOGIN_TIMEOUT_MS);
        }),
      ]);

      if (raced === LOGIN_TIMEOUT) {
        triggerError('Server sedang sibuk, silakan coba lagi');
        return;
      }

      const err = raced;
      if (err) {
        if (err.message?.includes('Invalid login credentials')) {
          triggerError(
            mode === 'quick'
              ? 'Akun operator cepat belum diatur atau tidak cocok. Silakan atur username & kata sandi operator di Pengaturan → Identitas Aplikasi, atau masuk manual.'
              : 'Username atau kata sandi salah. Silakan coba lagi.'
          );
        } else if (err.message?.includes('Email not confirmed')) {
          triggerError('Akun belum diverifikasi. Hubungi administrator.');
        } else if (err.message?.includes('Too many requests') || err.status === 429) {
          triggerError('Terlalu banyak percobaan login. Coba lagi dalam beberapa menit.');
        } else {
          triggerError('Login gagal. Periksa koneksi internet Anda dan coba lagi.');
        }
      }
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      setLoadingMode('none');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      triggerError('Username dan kata sandi wajib diisi.');
      return;
    }
    await executeLogin(username, password, 'manual');
  };

  const handleQuickOperatorLogin = async () => {
    const creds = getQuickOperatorCredentials(identity);
    setUsername(creds.username);
    setPassword(creds.password);
    await executeLogin(creds.username, creds.password, 'quick');
  };

  return (
    <div className="login-bg min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-8">
      {/* Kartu Utama Split-Screen Modern — proporsional di zoom 90% maupun 100% */}
      <main className="w-full max-w-[820px] mx-auto animate-fade-in">
        <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-950 shadow-[0_24px_60px_-20px_rgba(6,44,28,0.22)] border border-slate-200/70 dark:border-emerald-950/60 grid grid-cols-1 lg:grid-cols-[1.16fr_0.94fr] min-h-[450px]">
          {/* ── PANEL KIRI: Identitas Instansi ATR/BPN + Animasi Gerbang Brankas Arsip ── */}
          <section className="login-hero-atr relative overflow-hidden px-6 sm:px-7 pt-6 sm:pt-7 pb-5 flex flex-col justify-between min-h-[290px] lg:min-h-[450px]">
            {/* Konten Tengah: Kolom Identitas (kiri) + Brankas Arsip (kanan) */}
            <div className="relative z-10 flex-1 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-3 my-auto py-1">
              {/* Identitas Instansi */}
              <div className="flex flex-col items-center sm:items-start text-center sm:text-left max-w-[215px] shrink-0">
                <div className="w-[52px] h-[52px] flex items-center justify-center drop-shadow-[0_6px_14px_rgba(0,0,0,0.32)]">
                  <img
                    src={logoSrc}
                    alt={`Logo ${identity.institutionFull}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                <h1 className="text-[32px] sm:text-[35px] leading-none font-black tracking-[0.02em] text-white mt-4">
                  {identity.appName}
                </h1>
                <p className="text-[13.5px] font-semibold text-white/95 mt-2 leading-snug">
                  {identity.appSubtitle}
                </p>
                <p className="text-[10.5px] font-medium tracking-[0.08em] text-white/75 uppercase mt-1">
                  {identity.institutionShort}
                </p>
              </div>

              {/* Ilustrasi Hidup Gerbang Brankas Arsip (SVG & CSS Keyframes Murni) */}
              <div className="w-full max-w-[195px] sm:max-w-[215px] lg:max-w-[235px] flex items-center justify-center shrink-0">
                <ArchiveVaultAnimation />
              </div>
            </div>

            {/* Footer Kiri Bawah */}
            <div className="relative z-10 pt-3 text-center sm:text-left">
              <p className="text-[11px] font-medium text-white/75 tracking-[0.01em]">
                {identity.institutionFull}
              </p>
            </div>
          </section>

          {/* ── PANEL KANAN: Formulir Login Bersih ── */}
          <section className="bg-white dark:bg-slate-950 px-6 sm:px-8 lg:px-9 py-7 sm:py-8 flex flex-col justify-between">
            <div className="my-auto w-full max-w-[305px] mx-auto">
              {/* Header Form */}
              <div className="text-center mb-6">
                <h2 className="text-[23px] sm:text-[25px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {identity.loginTitle}
                </h2>
                <p className="text-[12.5px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                  {identity.institutionFull}
                </p>
              </div>

              {/* Pesan Sesi Berakhir */}
              {sessionExpired && (
                <div
                  className="flex items-start gap-2 p-2.5 rounded-xl text-[12px] font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-400/25 mb-3.5"
                  role="status"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" />
                  <span>Sesi berakhir karena tidak ada aktivitas, silakan login kembali</span>
                </div>
              )}

              {/* Form dengan animasi shake halus saat error */}
              <form
                key={shakeCount}
                onSubmit={handleSubmit}
                className={`space-y-3.5 ${shakeCount > 0 ? 'animate-login-shake' : ''}`}
              >
                {/* Input Username */}
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none">
                      <User className="w-4 h-4" />
                    </span>
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="login-field w-full h-10 pl-9 pr-3.5 rounded-xl text-[13.5px]"
                      placeholder="Masukkan username"
                      required
                      disabled={isLoading}
                      autoComplete="username"
                      aria-label="Username"
                    />
                  </div>
                </div>

                {/* Input Kata Sandi */}
                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[12.5px] font-semibold text-slate-700 dark:text-slate-200 mb-1"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none">
                      <Lock className="w-4 h-4" />
                    </span>
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="login-field w-full h-10 pl-9 pr-10 rounded-xl text-[13.5px]"
                      placeholder="Masukkan kata sandi"
                      required
                      minLength={6}
                      disabled={isLoading}
                      autoComplete="current-password"
                      aria-label="Kata Sandi"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      disabled={isLoading}
                      aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0b4a2f] dark:hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b4a2f]/40 rounded-md"
                    >
                      {showPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Pesan Error */}
                {error && (
                  <div
                    className="flex items-start gap-2 p-2.5 rounded-xl text-[12px] font-medium bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-200 border border-red-200 dark:border-red-400/25"
                    role="alert"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600 dark:text-red-300" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Tombol Utama & Sekunder */}
                <div className="pt-1.5 space-y-2">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="login-btn-primary w-full h-10 rounded-xl text-[13px] font-bold uppercase tracking-[0.08em] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {loadingMode === 'manual' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    <span>{loadingMode === 'manual' ? 'MEMVERIFIKASI...' : 'MASUK'}</span>
                  </button>

                  {identity.quickOperatorEnabled && (
                    <button
                      type="button"
                      onClick={handleQuickOperatorLogin}
                      disabled={isLoading}
                      className="login-btn-outline w-full h-10 rounded-xl text-[13px] font-semibold disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      {loadingMode === 'quick' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <UserCheck className="w-4 h-4" />
                      )}
                      <span>
                        {loadingMode === 'quick'
                          ? 'Masuk sebagai Operator...'
                          : 'Masuk Cepat (Operator)'}
                      </span>
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Footer Kanan Bawah */}
            <footer className="pt-5 text-center">
              <p className="text-[11px] text-slate-400 dark:text-slate-500 inline-flex items-center justify-center gap-1.5 flex-wrap">
                <Lock className="w-3 h-3 shrink-0" />
                <span>{identity.footerText}</span>
              </p>
            </footer>
          </section>
        </div>
      </main>
    </div>
  );
}
