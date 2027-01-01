import { useEffect, useRef, useState } from 'react';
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
import ArchiveVaultAnimation, { type VaultStage } from '@/components/sidata/ArchiveVaultAnimation';
import { playVaultOpenSound } from '@/lib/vault-audio';

interface AuthError {
  message?: string;
  status?: number;
}

interface AuthPageProps {
  onSignIn: (username: string, password: string) => Promise<AuthError | null>;
  onQuickOperatorSignIn?: () => Promise<AuthError | null>;
}

// Batas waktu tunggu proses login (25 detik agar jaringan mobile atau jeda dialog
// "Simpan kata sandi?" browser tidak memicu pesan timeout palsu).
const LOGIN_TIMEOUT_MS = 25000;
const LOGIN_TIMEOUT = '__LOGIN_TIMEOUT__';

/**
 * Memastikan sub-judul di bawah 'Selamat Datang' pada panel login putih selalu
 * tampil rapi sebagai 'Kantor Pertanahan Kab. Bima' (mengacu Gambar 1) atau versi
 * Title Case dari nama instansi singkat yang tersimpan di Identitas Aplikasi.
 */
function formatFormSubtitle(institutionShort: string): string {
  const cleaned = institutionShort.trim();
  if (!cleaned) return 'Kantor Pertanahan Kab. Bima';
  if (/^kantor\s+pertanahan\s+(?:kab\.?|kabupaten)\s+bima$/i.test(cleaned)) {
    return 'Kantor Pertanahan Kab. Bima';
  }
  return cleaned
    .split(/\s+/)
    .map((word) => {
      if (/^(BPN|ATR|ATR\/BPN|RI|DKI|NTB|NTT)$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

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
  const { identity } = useAppIdentity();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'none' | 'manual' | 'quick'>('none');
  const [error, setError] = useState('');
  const [shakeCount, setShakeCount] = useState(0);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Alur Interaksi 2 Tahap: Splash (100% panel hijau) -> Opening (1.5s, split di 1.2s) -> Revealed (siklus idle 6s)
  const [vaultStage, setVaultStage] = useState<VaultStage>('splash');
  const [isSplitRevealed, setIsSplitRevealed] = useState(false);
  const [buttonFading, setButtonFading] = useState(false);

  const mountedRef = useRef(true);
  const revealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isLoading = loadingMode !== 'none';

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (revealTimerRef.current) clearTimeout(revealTimerRef.current);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  // Pesan auto-logout 15 menit tidak aktif — tampilkan sekali & langsung buka panel form agar pesan terlihat.
  useEffect(() => {
    if (consumeSessionExpired()) {
      setSessionExpired(true);
      setButtonFading(true);
      setIsSplitRevealed(true);
      setVaultStage('revealed');
    }
  }, []);

  const handleAccessArchive = () => {
    if (vaultStage !== 'splash') return;

    playVaultOpenSound();
    setButtonFading(true);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setIsSplitRevealed(true);
      setVaultStage('revealed');
      return;
    }

    setVaultStage('opening');

    // Detik ke-0.95: kontainer mulai memekar sangat halus (450px -> 940px selama 1.35s) selaras ayunan pintu brankas
    revealTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setIsSplitRevealed(true);
    }, 950);

    // Detik ke-1.65: urutan pembukaan brankas selesai -> masuk siklus buka-tutup 7 detik yang tenang
    idleTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setVaultStage('revealed');
    }, 1650);
  };

  const triggerError = (msg: string) => {
    if (!mountedRef.current) return;
    setError(msg);
    setShakeCount((c) => c + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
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

      // Jika komponen sudah unmount karena login berhasil (mis. saat pengguna menutup dialog Save Password), hentikan.
      if (!mountedRef.current) return;

      if (raced === LOGIN_TIMEOUT) {
        triggerError('Koneksi ke server terlalu lambat. Periksa internet Anda dan coba lagi.');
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
      if (mountedRef.current) setLoadingMode('none');
    }
  };

  const handleQuickOperatorLogin = async () => {
    if (isLoading) return;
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

      if (!mountedRef.current) return;

      if (raced === LOGIN_TIMEOUT) {
        triggerError('Koneksi ke server terlalu lambat. Periksa internet Anda dan coba lagi.');
        return;
      }

      if (raced?.message) {
        triggerError(raced.message);
      }
    } finally {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (mountedRef.current) setLoadingMode('none');
    }
  };

  return (
    <div className="login-bg relative overflow-x-hidden min-h-[100dvh] w-full flex items-center justify-center p-3.5 sm:p-6 lg:p-8">
      {/* Latar Belakang Geometris Arsitektural */}
      <LoginBlueprintBackdrop />

      {/* Kartu Utama 2-Tahap: selalu w-full agar CSS max-width berinterpolasi mulus 450px -> 940px tanpa patah */}
      <main
        data-testid="login-card-container"
        className={`relative z-10 mx-auto w-full animate-fade-in transition-[max-width] duration-[1350ms] vault-split-ease will-change-[max-width] ${
          isSplitRevealed
            ? 'max-w-[450px] sm:max-w-[500px] md:max-w-[940px]'
            : 'max-w-[450px]'
        }`}
      >
        <div
          data-login-stage={isSplitRevealed ? 'revealed' : vaultStage}
          className={`rounded-2xl overflow-hidden bg-white dark:bg-slate-950 shadow-[0_24px_60px_-20px_rgba(6,44,28,0.22)] border border-slate-200/70 dark:border-emerald-950/60 flex flex-col md:flex-row items-stretch transition-[min-height] duration-[1350ms] vault-split-ease ${
            isSplitRevealed ? 'md:min-h-[496px]' : 'md:min-h-[546px]'
          }`}
        >
          {/* ── PANEL KIRI: Brankas 3D Hijau-Emas & Pita SIDATA (Tahap 1: 450px ringkas, Tahap 2: 50% kiri desktop / header ringkas mobile) ── */}
          <section
            data-testid="login-vault-panel"
            className={`login-hero-atr relative overflow-hidden flex flex-col items-center justify-center shrink-0 transition-[width,padding] duration-[1350ms] vault-split-ease ${
              isSplitRevealed
                ? 'w-full md:w-1/2 px-5 py-6 md:px-6 md:py-6'
                : 'w-full md:w-full px-6 pt-10 pb-8 sm:px-7 sm:pt-11 sm:pb-9'
            }`}
          >
            {/* Sorotan Cahaya Volumetrik Atas (menyatu langsung dari tepi paling atas kartu persis Gambar 1 & 2) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 460 280"
              preserveAspectRatio="none"
              className={`pointer-events-none select-none absolute inset-x-0 top-0 w-full h-[64%] transition-opacity duration-700 ${
                vaultStage === 'splash' ? 'opacity-70' : 'opacity-100'
              }`}
            >
              <defs>
                <linearGradient id="panelTopGodRay" x1="230" y1="0" x2="230" y2="270" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fff7d1" stopOpacity="0.62" />
                  <stop offset="42%" stopColor="#f6c752" stopOpacity="0.26" />
                  <stop offset="82%" stopColor="#d99418" stopOpacity="0.06" />
                  <stop offset="100%" stopColor="#d99418" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon points="172,0 288,0 356,260 104,260" fill="url(#panelTopGodRay)" />
              <polygon points="44,0 132,0 202,240 136,240" fill="url(#panelTopGodRay)" opacity="0.65" />
              <polygon points="328,0 416,0 324,240 258,240" fill="url(#panelTopGodRay)" opacity="0.65" />
            </svg>

            {/* Ilustrasi Brankas 3D Hijau-Emas rata tengah */}
            <div className="relative z-10 w-full flex items-center justify-center">
              <ArchiveVaultAnimation
                stage={vaultStage}
                compact={isSplitRevealed}
                appName={identity.appName}
              />
            </div>

            {/* Tipografi Rata Tengah Persis Gambar 1 (setelah masuk) & Gambar 2 (tampilan awal) */}
            <div className="relative z-10 w-full mt-[6px] flex flex-col items-center text-center">
              <h1
                className={`sidata-wordmark uppercase transition-[font-size] duration-500 ${
                  isSplitRevealed
                    ? 'text-[1.68rem] sm:text-[1.88rem] md:text-[2rem]'
                    : 'text-[1.95rem] sm:text-[2.2rem]'
                }`}
              >
                {identity.appName}
              </h1>

              <p
                className={`font-semibold tracking-[-0.01em] text-white leading-[1.3] sm:whitespace-nowrap drop-shadow-[0_1px_5px_rgba(0,0,0,0.24)] ${
                  isSplitRevealed
                    ? 'mt-[4px] text-[0.74rem] min-[400px]:text-[0.8rem] sm:text-[0.85rem]'
                    : 'mt-[5px] text-[0.76rem] min-[400px]:text-[0.84rem] sm:text-[0.92rem]'
                }`}
              >
                {identity.appSubtitle}
              </p>

              <p
                className={`mt-[3px] font-normal tracking-[0.045em] text-[#dfcb83] uppercase leading-[1.3] sm:whitespace-nowrap ${
                  isSplitRevealed
                    ? 'text-[0.64rem] sm:text-[0.71rem]'
                    : 'text-[0.66rem] sm:text-[0.75rem]'
                }`}
              >
                {identity.institutionShort}
              </p>

              {/* Garis pemisah horizontal tipis persis di tengah jarak vertikal (simetris atas-bawah) */}
              <span
                aria-hidden="true"
                className={`sidata-divider-line block transition-[margin,width] duration-500 ${
                  isSplitRevealed
                    ? 'my-[11px] w-[86%] max-w-[318px]'
                    : 'my-[13px] w-[90%] max-w-[346px]'
                }`}
              />

              <p
                className={`font-normal text-[#eaeee9]/85 tracking-[0.005em] leading-[1.35] ${
                  isSplitRevealed
                    ? 'text-[0.68rem] sm:text-[0.71rem]'
                    : 'text-[0.7rem] sm:text-[0.75rem]'
                }`}
              >
                {identity.institutionFull}
              </p>

              {/* Tombol Utama Tahap 1: memudar & menutup tinggi secara halus agar teks tidak melonjak saat pindah ke Tahap 2 */}
              <div
                aria-hidden={isSplitRevealed || buttonFading}
                className={`overflow-hidden transition-[max-height,margin,opacity,transform] duration-[550ms] vault-split-ease ${
                  isSplitRevealed
                    ? 'max-h-0 mt-0 opacity-0 scale-95 pointer-events-none'
                    : buttonFading
                      ? 'max-h-[68px] mt-[20px] opacity-0 scale-95 pointer-events-none'
                      : 'max-h-[68px] mt-[20px] opacity-100 scale-100'
                }`}
              >
                <button
                  type="button"
                  onClick={handleAccessArchive}
                  disabled={buttonFading || isSplitRevealed}
                  tabIndex={isSplitRevealed ? -1 : 0}
                  className="vault-access-btn inline-flex items-center justify-center gap-2.5 rounded-[9px] px-6 py-2 min-h-[41px] text-[13.5px] font-medium tracking-[0.015em] whitespace-nowrap cursor-pointer"
                >
                  <span>Akses Sistem Arsip</span>
                  <ArrowRight className="w-4 h-4 stroke-[1.7] text-[#ebd08c]" />
                </button>
              </div>
            </div>
          </section>

          {/* ── PANEL KANAN: Formulir Login Bersih (Struktur DOM & logika autentikasi TIDAK DIUBAH) ── */}
          <div
            data-testid="login-form-panel-wrapper"
            aria-hidden={!isSplitRevealed}
            className={`transition-[width,max-height,opacity,transform] duration-[1350ms] vault-split-ease ${
              isSplitRevealed
                ? 'w-full md:w-1/2 opacity-100 translate-x-0 pointer-events-auto max-h-[960px] md:max-h-none'
                : 'w-full md:w-0 opacity-0 translate-x-6 pointer-events-none max-h-0 md:max-h-none overflow-hidden'
            }`}
          >
          <section
            className={`bg-white dark:bg-slate-950 px-5 sm:px-8 lg:px-9 py-6 sm:py-8 flex flex-col justify-between h-full w-full md:min-w-[380px] transition-[opacity,transform] duration-[900ms] ease-out ${
              isSplitRevealed ? 'opacity-100 translate-x-0 delay-[220ms]' : 'opacity-0 translate-x-4 delay-0'
            }`}
          >
            <div className="my-auto w-full max-w-[330px] sm:max-w-[305px] mx-auto">
              {/* Header Form */}
              <div className="text-center mb-5 sm:mb-6">
                <h2 className="text-[21px] sm:text-[25px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {identity.loginTitle}
                </h2>
                <p className="text-[12px] sm:text-[12.5px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                  {formatFormSubtitle(identity.institutionShort)}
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
                      className="login-field w-full h-11 sm:h-10 pl-9 pr-3.5 rounded-xl text-[16px] sm:text-[13.5px]"
                      placeholder="Masukkan username"
                      required
                      disabled={isLoading}
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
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
                      className="login-field w-full h-11 sm:h-10 pl-9 pr-11 rounded-xl text-[16px] sm:text-[13.5px]"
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
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-[#0b4a2f] dark:hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b4a2f]/40 rounded-md"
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
                <div className="pt-1.5 space-y-2.5 sm:space-y-2">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="login-btn-primary w-full h-11 sm:h-10 rounded-xl text-[13px] font-bold uppercase tracking-[0.08em] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap"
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
                      className="login-btn-outline w-full h-11 sm:h-10 rounded-xl text-[13px] font-semibold disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 whitespace-nowrap"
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
        </div>
      </main>
    </div>
  );
}
