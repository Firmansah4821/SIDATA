import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  DEFAULT_APP_IDENTITY,
  getAppIdentity,
  getResolvedLogo,
  resetAppIdentity,
  saveAppIdentity,
  setQuickOperatorEnabled,
  uploadAppLogo,
} from '@/lib/app-identity';
import defaultLogo from '@/assets/logo-bima.png';
import { showSidataToast } from '@/components/sidata/Toast';
import { ConfirmActionModal } from '@/components/sidata/Modals';

export default function IdentitasAplikasiTab() {
  const initial = getAppIdentity();
  const [appName, setAppName] = useState(initial.appName);
  const [appSubtitle, setAppSubtitle] = useState(initial.appSubtitle);
  const [institutionShort, setInstitutionShort] = useState(initial.institutionShort);
  const [institutionFull, setInstitutionFull] = useState(initial.institutionFull);
  const [loginTitle, setLoginTitle] = useState(initial.loginTitle);
  const [footerText, setFooterText] = useState(initial.footerText);
  const [logoUrl, setLogoUrl] = useState<string | null>(initial.logoUrl);
  const [quickOperatorEnabled, setQuickOperatorEnabledState] = useState(
    initial.quickOperatorEnabled
  );

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [togglingQuick, setTogglingQuick] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    const syncState = () => {
      const latest = getAppIdentity();
      setAppName(latest.appName);
      setAppSubtitle(latest.appSubtitle);
      setInstitutionShort(latest.institutionShort);
      setInstitutionFull(latest.institutionFull);
      setLoginTitle(latest.loginTitle);
      setFooterText(latest.footerText);
      setLogoUrl(latest.logoUrl);
      setQuickOperatorEnabledState(latest.quickOperatorEnabled);
    };
    window.addEventListener('sidata-identity-updated', syncState);
    return () => window.removeEventListener('sidata-identity-updated', syncState);
  }, []);

  const previewLogo = logoUrl || defaultLogo;

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingLogo(true);
    try {
      const result = await uploadAppLogo(file);
      setLogoUrl(result.url);
      showSidataToast(
        'Logo siap digunakan — klik Simpan Identitas untuk menerapkan ke seluruh halaman',
        'info'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses logo';
      showSidataToast(msg, 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleToggleQuickOperator = async (nextVal: boolean) => {
    setQuickOperatorEnabledState(nextVal);
    setTogglingQuick(true);
    try {
      await setQuickOperatorEnabled(nextVal);
      showSidataToast(
        nextVal
          ? 'Masuk Cepat (Operator) aktif — klik tombol di halaman Login langsung masuk otomatis'
          : 'Tombol Masuk Cepat (Operator) dinonaktifkan & disembunyikan dari halaman Login',
        'success'
      );
    } catch {
      showSidataToast('Gagal mengubah status Masuk Cepat (Operator)', 'error');
    } finally {
      setTogglingQuick(false);
    }
  };

  const handleSaveRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmSaveOpen(true);
  };

  const executeSave = async () => {
    setConfirmSaveOpen(false);
    setSaving(true);
    try {
      const { syncedRemote } = await saveAppIdentity({
        appName: appName.trim() || DEFAULT_APP_IDENTITY.appName,
        appSubtitle: appSubtitle.trim() || DEFAULT_APP_IDENTITY.appSubtitle,
        institutionShort: institutionShort.trim() || DEFAULT_APP_IDENTITY.institutionShort,
        institutionFull: institutionFull.trim() || DEFAULT_APP_IDENTITY.institutionFull,
        loginTitle: loginTitle.trim() || DEFAULT_APP_IDENTITY.loginTitle,
        footerText: footerText.trim() || DEFAULT_APP_IDENTITY.footerText,
        logoUrl,
        quickOperatorEnabled,
      });
      showSidataToast(
        syncedRemote
          ? 'Identitas aplikasi disimpan permanen & langsung berlaku di seluruh perangkat'
          : 'Identitas aplikasi berhasil disimpan untuk perangkat ini',
        'success'
      );
    } catch {
      showSidataToast('Gagal menyimpan identitas aplikasi', 'error');
    } finally {
      setSaving(false);
    }
  };

  const executeReset = async () => {
    setConfirmResetOpen(false);
    setResetting(true);
    try {
      const { identity } = await resetAppIdentity();
      setAppName(identity.appName);
      setAppSubtitle(identity.appSubtitle);
      setInstitutionShort(identity.institutionShort);
      setInstitutionFull(identity.institutionFull);
      setLoginTitle(identity.loginTitle);
      setFooterText(identity.footerText);
      setLogoUrl(identity.logoUrl);
      setQuickOperatorEnabledState(identity.quickOperatorEnabled);
      showSidataToast('Identitas aplikasi dikembalikan ke pengaturan bawaan', 'info');
    } finally {
      setResetting(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-input bg-muted/30 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start animate-fade-in">
      {/* Left column: Logo upload + Live brand preview */}
      <div className="space-y-5">
        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6">
          <div className="flex items-center gap-2 mb-4">
            <ImageIcon className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Logo / Gambar Aplikasi
            </h3>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className="w-28 h-28 rounded-2xl bg-muted/40 border border-dashed border-border flex items-center justify-center p-3 overflow-hidden">
              <img
                src={previewLogo}
                alt="Pratinjau Logo Aplikasi"
                className="w-full h-full object-contain drop-shadow-sm"
              />
            </div>

            <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
              Format PNG, JPG, WebP, atau SVG (maks. 2MB). Logo tampil di sidebar Admin, Operator,
              halaman Login, dan kop cetak.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2 mt-4 w-full">
              <label
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:opacity-90 transition-all cursor-pointer whitespace-nowrap ${
                  uploadingLogo ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                {uploadingLogo ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {uploadingLogo ? 'Mengunggah...' : 'Unggah Logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleLogoFileChange}
                  className="sr-only"
                  disabled={uploadingLogo}
                />
              </label>

              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl(null)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-border bg-card hover:bg-muted text-foreground transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Logo Default
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Preview Card */}
        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Pratinjau Langsung
            </h3>
          </div>

          {/* Sidebar brand preview */}
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground mb-1.5">
              Sidebar Admin &amp; Operator
            </p>
            <div className="sidata-sidebar rounded-xl px-4 py-3 flex items-center gap-3">
              <img
                src={previewLogo || getResolvedLogo()}
                alt="Preview Sidebar Logo"
                className="w-9 h-9 object-contain shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-lg font-extrabold text-white truncate">
                  {appName || DEFAULT_APP_IDENTITY.appName}
                </p>
                <p className="text-[10px] text-white/65 truncate mt-0.5">
                  {appSubtitle || DEFAULT_APP_IDENTITY.appSubtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Login banner preview */}
          <div>
            <p className="text-[11px] font-semibold text-muted-foreground mb-1.5">
              Halaman Login
            </p>
            <div className="login-hero-atr rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-3">
                <img
                  src={previewLogo}
                  alt="Preview Login Logo"
                  className="w-12 h-12 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-lg font-black text-white leading-none truncate">
                    {appName || DEFAULT_APP_IDENTITY.appName}
                  </p>
                  <p className="text-[11px] text-white/90 truncate mt-1">
                    {appSubtitle || DEFAULT_APP_IDENTITY.appSubtitle}
                  </p>
                  <p className="text-[9.5px] uppercase tracking-wider text-white/75 truncate mt-0.5">
                    {institutionShort || DEFAULT_APP_IDENTITY.institutionShort}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2 text-[10.5px] text-white/80">
                <span className="truncate font-semibold">
                  {loginTitle || DEFAULT_APP_IDENTITY.loginTitle}
                </span>
                <span className="truncate opacity-80">
                  {institutionFull || DEFAULT_APP_IDENTITY.institutionFull}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right column: Identity Form + Quick Operator ON/OFF */}
      <form onSubmit={handleSaveRequest} className="space-y-5">
        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 space-y-5">
          <div className="pb-3.5 border-b border-border/70">
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Pengaturan Teks &amp; Identitas Aplikasi
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Perubahan akan otomatis diterapkan pada tampilan Admin, Operator, Halaman Login, serta
              kop dokumen cetak &amp; PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="id-app-name"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Nama Aplikasi
              </label>
              <input
                id="id-app-name"
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="SIDATA"
                maxLength={40}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="id-login-title"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Judul Sambutan Login
              </label>
              <input
                id="id-login-title"
                type="text"
                value={loginTitle}
                onChange={(e) => setLoginTitle(e.target.value)}
                placeholder="Selamat Datang"
                maxLength={60}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="id-app-subtitle"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Subjudul Aplikasi
              </label>
              <input
                id="id-app-subtitle"
                type="text"
                value={appSubtitle}
                onChange={(e) => setAppSubtitle(e.target.value)}
                placeholder="Sistem Informasi Data Pertanahan"
                maxLength={100}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="id-inst-short"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Nama Instansi Singkat (Banner Login)
              </label>
              <input
                id="id-inst-short"
                type="text"
                value={institutionShort}
                onChange={(e) => setInstitutionShort(e.target.value)}
                placeholder="KANTOR PERTANAHAN KABUPATEN BIMA"
                maxLength={80}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="id-inst-full"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Nama Instansi Lengkap (Login &amp; Kop Cetak)
              </label>
              <input
                id="id-inst-full"
                type="text"
                value={institutionFull}
                onChange={(e) => setInstitutionFull(e.target.value)}
                placeholder="Kantor Pertanahan Kabupaten Bima"
                maxLength={120}
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="id-footer-text"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Teks Footer Halaman Login
              </label>
              <input
                id="id-footer-text"
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="Akses sistem terlindungi • © 2026 SIDATA • Versi 1.0.0"
                maxLength={140}
                className={inputClass}
              />
            </div>
          </div>
        </div>

        {/* Pengaturan Tombol Masuk Cepat (Operator) — ON / OFF */}
        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-primary shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
                  Tombol Masuk Cepat (Operator)
                </h3>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Klik <strong>ON</strong> untuk menampilkan tombol{' '}
                <span className="font-semibold text-foreground">Masuk Cepat (Operator)</span> di
                halaman Login (langsung auto-login tanpa kata sandi). Klik <strong>OFF</strong>{' '}
                untuk menyembunyikannya — akun Admin &amp; Operator terdaftar tetap masuk memakai
                username dan kata sandi seperti biasa.
              </p>
            </div>

            {/* Segmented ON / OFF control */}
            <div
              role="group"
              aria-label="Status tombol Masuk Cepat Operator"
              className="inline-flex items-center rounded-xl border border-border bg-muted/50 p-1 shrink-0"
            >
              <button
                type="button"
                disabled={togglingQuick}
                aria-pressed={quickOperatorEnabled}
                onClick={() => handleToggleQuickOperator(true)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                  quickOperatorEnabled
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                ON
              </button>
              <button
                type="button"
                disabled={togglingQuick}
                aria-pressed={!quickOperatorEnabled}
                onClick={() => handleToggleQuickOperator(false)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                  !quickOperatorEnabled
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                OFF
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border/70">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              disabled={resetting || saving}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-border bg-card hover:bg-muted text-foreground transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {resetting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
              Reset ke Default
            </button>

            <button
              type="submit"
              disabled={saving || resetting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-primary text-primary-foreground hover:opacity-90 transition-all shadow-sm active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              SIMPAN IDENTITAS
            </button>
          </div>
        </div>
      </form>

      <ConfirmActionModal
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        onConfirm={executeSave}
        title="Konfirmasi Simpan Identitas"
        description="Apakah Anda yakin ingin menyimpan perubahan identitas aplikasi secara permanen? Perubahan teks dan logo akan langsung berlaku di semua akun, desktop, dan mobile."
        confirmLabel="Ya, Simpan Permanen"
        cancelLabel="Batal"
        variant="primary"
        icon={<CheckCircle2 className="w-6 h-6" />}
        loading={saving}
      />

      <ConfirmActionModal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={executeReset}
        title="Konfirmasi Reset Identitas"
        description="Apakah Anda yakin ingin mengembalikan seluruh teks dan logo aplikasi ke pengaturan bawaan?"
        confirmLabel="Ya, Reset Default"
        cancelLabel="Batal"
        variant="warning"
        icon={<RotateCcw className="w-6 h-6" />}
        loading={resetting}
      />
    </div>
  );
}
