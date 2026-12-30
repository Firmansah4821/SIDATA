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
import ArchiveVaultAnimation from '@/components/sidata/ArchiveVaultAnimation';

interface AuthError {
  message?: string;
  status?: number;
}

interface AuthPageProps {
  onSignIn: (username: string, password: string) => Promise<AuthError | null>;
  onQuickOperatorSignIn?: () => Promise<AuthError | null>;
}

// Batas waktu tunggu proses login — agar tidak pernah menggantung tanpa umpan balik.
const LOGIN_TIMEOUT_MS = 10000;
const LOGIN_TIMEOUT = '__LOGIN_TIMEOUT__';

/**
 * Latar belakang arsitektural / geodetik halus (cincin konsentris, garis grid diagonal,
 * sumbu putus-putus horizontal, dan tanda '+' crosshair) mengikuti gambar acuan.
 */
function LoginBlueprintBackdrop() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none select-none fixed inset-0 w-full h-full text-[#0b4a2f] dark:text-emerald-300"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      {/* Garis grid diagonal geometris sisi kiri & kanan */}
      <g stroke="currentColor" strokeOpacity="0.09" strokeWidth="1">
        <line x1="-120" y1="210" x2="540" y2="-160" />
        <line x1="-120" y1="430" x2="760" y2="-80" />
        <line x1="-120" y1="650" x2="980" y2="20" />
        <line x1="-120" y1="870" x2="1200" y2="110" />
        <line x1="120" y1="980" x2="1480" y2="190" />
        <line x1="460" y1="1010" x2="1560" y2="375" />
        <line x1="840" y1="1020" x2="1580" y2="590" />

        <line x1="-120" y1="660" x2="460" y2="995" />
        <line x1="-120" y1="420" x2="860" y2="990" />
        <line x1="60" y1="-80" x2="1560" y2="790" />
        <line x1="420" y1="-120" x2="1580" y2="550" />
        <line x1="820" y1="-120" x2="1580" y2="320" />
        <line x1="1120" y1="-80" x2="1560" y2="175" />
      </g>

      {/* Cincin konsentris halus berpusat di belakang kartu login */}
      <g stroke="currentColor" strokeOpacity="0.11" strokeWidth="1.2">
        <circle cx="720" cy="450" r="265" />
        <circle cx="720" cy="450" r="350" />
        <circle cx="720" cy="450" r="435" />
        <circle cx="720" cy="450" r="525" strokeOpacity="0.06" />
      </g>

      {/* Sumbu putus-putus horizontal tengah & diagonal aksen */}
      <g stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.15" strokeDasharray="6 6">
        <line x1="0" y1="450" x2="1440" y2="450" />
        <line x1="0" y1="735" x2="220" y2="608" />
        <line x1="1220" y1="290" x2="1440" y2="162" />
      </g>

      {/* Penanda crosshair '+' di titik persimpangan luar kartu */}
      <g stroke="currentColor" strokeOpacity="0.34" strokeWidth="1.6" strokeLinecap="round">
        {/* Kiri atas */}
        <path d="M162 192 v18 M153 201 h18" />
        {/* Kiri bawah */}
        <path d="M178 764 v18 M169 773 h18" />
        {/* Kanan atas */}
        <path d="M1178 58 v18 M1169 67 h18" />
        {/* Kanan atas-tengah */}
        <path d="M1354 166 v18 M1345 175 h18" />
        {/* Kanan bawah */}
        <path d="M1276 708 v18 M1267 717 h18" />
      </g>
    </svg>
  );
}

export default function AuthPage({ onSignIn, onQuickOperatorSignIn }: AuthPageProps) {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      triggerError('Username dan kata sandi wajib diisi.');
      return;
    }

    setError('');
    setSessionExpired(false);
    setLoadingMode('manual');

    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const raced = await Promise.race([
        onSignIn(username.trim(), password),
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
          triggerError('Username atau kata sandi salah. Silakan coba lagi.');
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

  const handleQuickOperatorLogin = async () => {
    setError('');
    setSessionExpired(false);
    setLoadingMode('quick');

    let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      const quickPromise = onQuickOperatorSignIn
        ? onQuickOperatorSignIn()
        : onSignIn('petugas', 'petugas123');

      const raced = await Promise.race([
        quickPromise,
        new Promise<typeof LOGIN_TIMEOUT>((resolve) => {
          timeoutTimer = setTimeout(() => resolve(LOGIN_TIMEOUT), LOGIN_TIMEOUT_MS);
        }),
      ]);

      if (raced === LOGIN_TIMEOUT) {
        triggerError('Server sedang sibuk, silakan coba lagi');
        return;
      }

      if (raced?.message) {
        triggerError(raced.message);
      }
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      setLoadingMode('none');
    }
  };

  return (
    <div className="login-bg relative overflow-hidden min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-8">
      {/* Latar Belakang Geometris Arsitektural */}
      <LoginBlueprintBackdrop />

      {/* Kartu Utama Split-Screen Modern — proporsional di zoom 90% maupun 100% */}
      <main className="relative z-10 w-full max-w-[820px] mx-auto animate-fade-in">
        <div className="rounded-2xl overflow-hidden bg-white dark:bg-slate-950 shadow-[0_24px_60px_-20px_rgba(6,44,28,0.22)] border border-slate-200/70 dark:border-emerald-950/60 grid grid-cols-1 lg:grid-cols-[1.16fr_0.94fr] min-h-[450px]">
          {/* ── PANEL KIRI: Identitas Instansi ATR/BPN + Animasi Gerbang Brankas Arsip ── */}
          <section className="login-hero-atr relative overflow-hidden px-5 sm:px-6 pt-6 sm:pt-7 pb-5 flex flex-col justify-between min-h-[290px] lg:min-h-[450px]">
            {/* Konten Tengah: Lockup Logo + Garis Vertikal + Teks (kiri) + Brankas Arsip (kanan) */}
            <div className="relative z-10 flex-1 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-2 my-auto py-1">
              {/* Identitas Instansi Horizontal (tanpa teks SIDATA besar) */}
              <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 max-w-[260px] sm:max-w-[242px] flex-1">
                <div className="w-[62px] h-[62px] sm:w-[68px] sm:h-[68px] flex items-center justify-center shrink-0 drop-shadow-[0_10px_22px_rgba(0,0,0,0.34)]">
                  <img
                    src={logoSrc}
                    alt={`Logo ${identity.institutionFull}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                </div>

                {/* Garis pemisah vertikal keemasan */}
                <span
                  aria-hidden="true"
                  className="w-[1.5px] h-[76px] sm:h-[86px] shrink-0 rounded-full bg-gradient-to-b from-[#d8b85e]/15 via-[#d8b85e]/80 to-[#d8b85e]/15"
                />

                {/* Teks Subjudul & Nama Instansi Singkat */}
                <div className="min-w-0 text-left">
                  <p className="text-[14.5px] sm:text-[15.5px] font-bold text-white leading-[1.3]">
                    {identity.appSubtitle}
                  </p>
                  <p className="text-[9.5px] sm:text-[10px] font-semibold tracking-[0.09em] text-[#e5c97a] uppercase mt-1.5 leading-[1.45]">
                    {identity.institutionShort}
                  </p>
                </div>
              </div>

              {/* Ilustrasi Hidup Gerbang Brankas Arsip (SVG & CSS Keyframes Murni) */}
              <div className="w-full max-w-[175px] sm:max-w-[168px] lg:max-w-[176px] flex items-center justify-center shrink-0">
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
