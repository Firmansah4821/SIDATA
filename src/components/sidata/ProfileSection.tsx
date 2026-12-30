import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Camera,
  Trash2,
  Loader2,
  CheckCircle2,
  Fingerprint,
  Briefcase,
  Mail,
  KeyRound,
  Users,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { showSidataToast } from '@/components/sidata/Toast';
import { ConfirmActionModal } from '@/components/sidata/Modals';

interface ProfileSectionProps {
  userId: string;
  isAdmin?: boolean;
  email?: string | null;
  username?: string | null;
  currentProfile: {
    full_name: string | null;
    jabatan: string | null;
    avatar_url?: string | null;
  };
  onProfileUpdate: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const NIP_STORAGE_PREFIX = 'sidata_user_nip_';

export default function ProfileSection({
  userId,
  isAdmin = false,
  email,
  username,
  currentProfile,
  onProfileUpdate,
}: ProfileSectionProps) {
  const [fullName, setFullName] = useState(currentProfile.full_name || '');
  const [jabatan, setJabatan] = useState(currentProfile.jabatan || '');
  const [emailDisplay, setEmailDisplay] = useState(email || '');
  const [nip, setNip] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(currentProfile.avatar_url || null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [updatingPass, setUpdatingPass] = useState(false);
  const [confirmSaveProfileOpen, setConfirmSaveProfileOpen] = useState(false);
  const [confirmPasswordOpen, setConfirmPasswordOpen] = useState(false);
  const [confirmDeleteAvatarOpen, setConfirmDeleteAvatarOpen] = useState(false);

  useEffect(() => {
    setFullName(currentProfile.full_name || '');
    setJabatan(currentProfile.jabatan || '');
    if (currentProfile.avatar_url !== undefined) {
      setAvatarUrl(currentProfile.avatar_url);
    }
  }, [currentProfile.full_name, currentProfile.jabatan, currentProfile.avatar_url]);

  useEffect(() => {
    if (email) setEmailDisplay(email);
  }, [email]);

  useEffect(() => {
    let alive = true;
    const loadProfileDetails = async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('avatar_url, email, username')
          .eq('user_id', userId)
          .maybeSingle();
        if (alive && data) {
          if (data.avatar_url) setAvatarUrl(data.avatar_url);
          if (data.email && !email) setEmailDisplay(data.email);
        }
      } catch {
        // Ignore profile lookup errors
      }

      try {
        const { data: authData } = await supabase.auth.getUser();
        const metaNip = authData?.user?.user_metadata?.nip;
        if (alive && typeof metaNip === 'string' && metaNip.trim()) {
          setNip(metaNip.trim());
          return;
        }
      } catch {
        // Ignore metadata lookup errors
      }

      try {
        const cachedNip = localStorage.getItem(`${NIP_STORAGE_PREFIX}${userId}`);
        if (alive && cachedNip) setNip(cachedNip);
      } catch {
        // Ignore storage errors
      }
    };

    loadProfileDetails();
    return () => {
      alive = false;
    };
  }, [userId, email]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showSidataToast('Ukuran foto maksimal 2MB', 'error');
      return;
    }

    setUploading(true);
    try {
      const fileExt = file.name.split('.').pop() || 'png';
      const filePath = `${userId}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });
      if (uploadError) throw uploadError;

      const {
        data: { publicUrl },
      } = supabase.storage.from('avatars').getPublicUrl(filePath);
      const urlWithCacheBust = publicUrl + (publicUrl.startsWith('data:') ? '' : `?t=${Date.now()}`);

      await supabase
        .from('profiles')
        .update({ avatar_url: urlWithCacheBust })
        .eq('user_id', userId);
      setAvatarUrl(urlWithCacheBust);
      onProfileUpdate();
      showSidataToast('Foto profil berhasil diperbarui', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah foto';
      showSidataToast(msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAvatar = () => {
    setConfirmDeleteAvatarOpen(true);
  };

  const executeDeleteAvatar = async () => {
    setConfirmDeleteAvatarOpen(false);
    try {
      const { data: files } = await supabase.storage.from('avatars').list(userId);
      if (files && files.length > 0) {
        await supabase.storage
          .from('avatars')
          .remove(files.map((f) => `${userId}/${f.name}`));
      }
      await supabase.from('profiles').update({ avatar_url: null }).eq('user_id', userId);
      setAvatarUrl(null);
      onProfileUpdate();
      showSidataToast('Foto profil dihapus', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus foto';
      showSidataToast(msg, 'error');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmSaveProfileOpen(true);
  };

  const executeSaveProfile = async () => {
    setConfirmSaveProfileOpen(false);
    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          jabatan: jabatan.trim() || null,
        })
        .eq('user_id', userId);
      if (error) throw error;

      const cleanNip = nip.trim();
      try {
        if (cleanNip) localStorage.setItem(`${NIP_STORAGE_PREFIX}${userId}`, cleanNip);
        else localStorage.removeItem(`${NIP_STORAGE_PREFIX}${userId}`);
      } catch {
        // ignore
      }

      try {
        await supabase.auth.updateUser({
          data: {
            full_name: fullName.trim() || undefined,
            nip: cleanNip || undefined,
          },
        });
      } catch {
        // Non-blocking metadata sync
      }

      showSidataToast('Profil berhasil diperbarui', 'success');
      onProfileUpdate();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui profil';
      showSidataToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showSidataToast('Kata sandi baru minimal 6 karakter', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showSidataToast('Konfirmasi kata sandi tidak cocok', 'error');
      return;
    }
    setConfirmPasswordOpen(true);
  };

  const executePasswordUpdate = async () => {
    setConfirmPasswordOpen(false);
    setUpdatingPass(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      showSidataToast('Kata sandi akun berhasil diperbarui', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui kata sandi';
      showSidataToast(msg, 'error');
    } finally {
      setUpdatingPass(false);
    }
  };

  const displayName = fullName.trim() || username || 'Pengguna SIDATA';
  const initials = getInitials(displayName);
  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-input bg-muted/30 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-5 items-start">
      {/* ── Kolom Kiri: Kartu Ringkasan Profil + Saran Keamanan Sandi ── */}
      <div className="space-y-5">
        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6">
          <div className="flex flex-col items-center text-center">
            <div className="relative group">
              <div className="w-24 h-24 rounded-full overflow-hidden bg-primary text-primary-foreground flex items-center justify-center text-[30px] font-extrabold tracking-wide shadow-[0_10px_24px_-10px_hsl(var(--primary)/0.65)] ring-4 ring-primary/10">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <label
                title="Ubah foto profil"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-card border border-border shadow-md flex items-center justify-center text-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary cursor-pointer transition-colors"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>

            <h3 className="mt-4 text-[17px] font-extrabold text-foreground leading-snug">
              {displayName}
            </h3>

            <span className="mt-2 inline-flex items-center px-3 py-1 rounded-md text-[11px] font-bold uppercase tracking-[0.06em] bg-primary/12 text-primary">
              {isAdmin ? 'ADMINISTRATOR' : 'OPERATOR'}
            </span>

            {avatarUrl && (
              <button
                type="button"
                onClick={handleDeleteAvatar}
                className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-destructive hover:underline"
              >
                <Trash2 className="w-3 h-3" /> Hapus foto profil
              </button>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-border/70 space-y-3 text-[13px]">
            <div className="flex items-start gap-2.5 text-muted-foreground">
              <Fingerprint className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground/70" />
              <div className="min-w-0">
                <span className="text-muted-foreground">NIP / User: </span>
                <span className="font-semibold text-foreground break-all">
                  {nip || username || '-'}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-muted-foreground">
              <Briefcase className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground/70" />
              <div className="min-w-0">
                <span className="text-muted-foreground">Unit Kerja: </span>
                <span className="font-semibold text-foreground break-words">
                  {jabatan || 'Belum diatur'}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-muted-foreground">
              <Mail className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground/70" />
              <div className="min-w-0">
                <span className="text-muted-foreground">Email: </span>
                <span className="font-semibold text-foreground break-all">
                  {emailDisplay || '-'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Kartu Saran Keamanan Sandi */}
        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5">
          <div className="flex items-center gap-2 mb-2">
            <KeyRound className="w-4 h-4 text-primary shrink-0" />
            <h4 className="text-sm font-bold text-foreground">Saran Keamanan Sandi</h4>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Gunakan kombinasi huruf besar, huruf kecil, angka, dan simbol minimal 8 karakter.
            Perbarui kata sandi secara berkala untuk menjaga keamanan arsip data pertanahan.
          </p>
        </div>
      </div>

      {/* ── Kolom Kanan: Detail Profil Pegawai + Perbarui Kata Sandi ── */}
      <div className="space-y-5">
        <form
          onSubmit={handleSave}
          className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6"
        >
          <div className="flex items-center gap-2 pb-3.5 mb-5 border-b border-border/70">
            <Users className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Detail Informasi Profil Pegawai
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-fullname"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Nama Lengkap
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={inputClass}
                placeholder="Nama lengkap pegawai"
              />
            </div>

            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Email Utama
              </label>
              <input
                id="profile-email"
                type="email"
                value={emailDisplay}
                readOnly
                className={`${inputClass} opacity-75 cursor-not-allowed`}
                placeholder="email@bpn.go.id"
              />
            </div>

            <div>
              <label
                htmlFor="profile-nip"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Nomor Induk Pegawai (NIP)
              </label>
              <input
                id="profile-nip"
                type="text"
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                className={inputClass}
                placeholder="Contoh: 19850412 201001 1 003"
              />
            </div>

            <div>
              <label
                htmlFor="profile-jabatan"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Unit Kerja / Seksi / Bidang
              </label>
              <input
                id="profile-jabatan"
                type="text"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className={inputClass}
                placeholder="Contoh: Subbagian Tata Usaha - Kantor Pertanahan Kab. Bima"
              />
            </div>
          </div>

          <div className="flex justify-end mt-5 pt-4 border-t border-border/70">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs sm:text-sm font-bold hover:opacity-90 transition-all shadow-sm active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              SIMPAN PERUBAHAN
            </button>
          </div>
        </form>

        {/* Verifikasi & Perbarui Kata Sandi Akun */}
        <form
          onSubmit={handlePasswordUpdate}
          className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6"
        >
          <div className="flex items-center gap-2 pb-3.5 mb-5 border-b border-border/70">
            <Lock className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Verifikasi &amp; Perbarui Kata Sandi Akun
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-new-pass"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  id="profile-new-pass"
                  type={showNewPass ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`${inputClass} pr-10`}
                  placeholder="Minimal 6 karakter"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Tampilkan kata sandi baru"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-confirm-pass"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Konfirmasi Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  id="profile-confirm-pass"
                  type={showConfirmPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`${inputClass} pr-10`}
                  placeholder="Ulangi kata sandi baru"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Tampilkan konfirmasi kata sandi"
                >
                  {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end mt-5 pt-4 border-t border-border/70">
            <button
              type="submit"
              disabled={updatingPass || !newPassword || !confirmPassword}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-card border border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground rounded-xl text-xs sm:text-sm font-bold transition-all active:scale-[0.99] disabled:opacity-50 whitespace-nowrap"
            >
              {updatingPass ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              PERBARUI KATA SANDI
            </button>
          </div>
        </form>
      </div>

      <ConfirmActionModal
        open={confirmSaveProfileOpen}
        onClose={() => setConfirmSaveProfileOpen(false)}
        onConfirm={executeSaveProfile}
        title="Konfirmasi Simpan Profil"
        description="Apakah Anda yakin ingin menyimpan perubahan informasi profil akun Anda?"
        confirmLabel="Ya, Simpan Profil"
        cancelLabel="Batal"
        variant="primary"
        icon={<CheckCircle2 className="w-6 h-6" />}
        loading={saving}
      />

      <ConfirmActionModal
        open={confirmPasswordOpen}
        onClose={() => setConfirmPasswordOpen(false)}
        onConfirm={executePasswordUpdate}
        title="Konfirmasi Perbarui Kata Sandi"
        description="Apakah Anda yakin ingin mengganti kata sandi akun Anda sekarang?"
        confirmLabel="Ya, Perbarui Sandi"
        cancelLabel="Batal"
        variant="warning"
        icon={<Lock className="w-6 h-6" />}
        loading={updatingPass}
      />

      <ConfirmActionModal
        open={confirmDeleteAvatarOpen}
        onClose={() => setConfirmDeleteAvatarOpen(false)}
        onConfirm={executeDeleteAvatar}
        title="Konfirmasi Hapus Foto Profil"
        description="Apakah Anda yakin ingin menghapus foto profil akun Anda?"
        confirmLabel="Ya, Hapus Foto"
        cancelLabel="Batal"
        variant="danger"
        icon={<Trash2 className="w-6 h-6" />}
      />
    </div>
  );
}
