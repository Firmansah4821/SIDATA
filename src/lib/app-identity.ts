import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import defaultLogo from '@/assets/logo-bima.png';

export const QUICK_OPERATOR_USERNAME = 'operator_cepat_sys';

export interface AppIdentity {
  appName: string;
  appSubtitle: string;
  institutionShort: string;
  institutionFull: string;
  loginTitle: string;
  footerText: string;
  logoUrl: string | null;
  quickOperatorEnabled: boolean;
  /** Internal key managed automatically when Admin switches Masuk Cepat ON/OFF */
  quickOperatorKey: string;
  updatedAt?: string;
}

export const DEFAULT_APP_IDENTITY: AppIdentity = {
  appName: 'SIDATA',
  appSubtitle: 'Sistem Informasi Data Pertanahan',
  institutionShort: 'KANTOR PERTANAHAN KAB. BIMA',
  institutionFull: 'Kantor Pertanahan Kabupaten Bima',
  loginTitle: 'Selamat Datang',
  footerText: 'Akses sistem terlindungi • © 2026 SIDATA • Versi 1.0.0',
  logoUrl: null,
  quickOperatorEnabled: true,
  quickOperatorKey: '',
};

export const IDENTITY_STORAGE_KEY = 'sidata_app_identity_v1';
export const IDENTITY_UPDATED_EVENT = 'sidata-identity-updated';
const STORAGE_BUCKET = 'sidata-uploads';
const REMOTE_CONFIG_PATH = 'branding/app-identity.json';

function generateQuickOperatorKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

function normalizeIdentity(raw: Partial<AppIdentity> | null | undefined): AppIdentity {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APP_IDENTITY };
  const cleanStr = (val: unknown, fallback: string) => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : fallback;
  };
  return {
    appName: cleanStr(raw.appName, DEFAULT_APP_IDENTITY.appName),
    appSubtitle: cleanStr(raw.appSubtitle, DEFAULT_APP_IDENTITY.appSubtitle),
    institutionShort: cleanStr(raw.institutionShort, DEFAULT_APP_IDENTITY.institutionShort),
    institutionFull: cleanStr(raw.institutionFull, DEFAULT_APP_IDENTITY.institutionFull),
    loginTitle: cleanStr(raw.loginTitle, DEFAULT_APP_IDENTITY.loginTitle),
    footerText: cleanStr(raw.footerText, DEFAULT_APP_IDENTITY.footerText),
    logoUrl: typeof raw.logoUrl === 'string' && raw.logoUrl.trim() ? raw.logoUrl.trim() : null,
    quickOperatorEnabled:
      typeof raw.quickOperatorEnabled === 'boolean'
        ? raw.quickOperatorEnabled
        : DEFAULT_APP_IDENTITY.quickOperatorEnabled,
    quickOperatorKey:
      typeof raw.quickOperatorKey === 'string' ? raw.quickOperatorKey.trim() : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function getAppIdentity(): AppIdentity {
  if (typeof window === 'undefined') return { ...DEFAULT_APP_IDENTITY };
  try {
    const raw = window.localStorage.getItem(IDENTITY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_IDENTITY };
    return normalizeIdentity(JSON.parse(raw) as Partial<AppIdentity>);
  } catch {
    return { ...DEFAULT_APP_IDENTITY };
  }
}

export function getResolvedLogo(identity?: AppIdentity): string {
  const id = identity ?? getAppIdentity();
  return id.logoUrl || defaultLogo;
}

export function applyIdentityToDocument(identity: AppIdentity): void {
  if (typeof document === 'undefined') return;
  document.title = `${identity.appName} — ${identity.institutionFull}`;
}

function writeLocalIdentity(identity: AppIdentity): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // Ignore quota errors
  }
  applyIdentityToDocument(identity);
  window.dispatchEvent(new CustomEvent(IDENTITY_UPDATED_EVENT, { detail: identity }));
}

let remoteSyncPromise: Promise<AppIdentity> | null = null;

/**
 * Fetches shared branding JSON from Supabase Storage public URL (if available)
 * so changes made by Admin propagate across Login, Operator, and other devices.
 */
export async function syncAppIdentityFromRemote(force = false): Promise<AppIdentity> {
  const local = getAppIdentity();
  if (!isSupabaseConfigured || typeof fetch === 'undefined') {
    return local;
  }
  if (remoteSyncPromise && !force) return remoteSyncPromise;

  remoteSyncPromise = (async () => {
    try {
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(REMOTE_CONFIG_PATH);
      const url = data?.publicUrl;
      if (!url || !/^https?:\/\//i.test(url)) return local;

      const res = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return local;
      const remoteJson = (await res.json()) as Partial<AppIdentity>;
      const merged = normalizeIdentity(remoteJson);

      const localTs = local.updatedAt ? Date.parse(local.updatedAt) : 0;
      const remoteTs = merged.updatedAt ? Date.parse(merged.updatedAt) : 0;
      if (remoteTs >= localTs || !local.updatedAt) {
        writeLocalIdentity(merged);
        return merged;
      }
      return local;
    } catch {
      return local;
    } finally {
      remoteSyncPromise = null;
    }
  })();

  return remoteSyncPromise;
}

export async function saveAppIdentity(
  patch: Partial<AppIdentity>
): Promise<{ identity: AppIdentity; syncedRemote: boolean }> {
  const current = getAppIdentity();
  const next = normalizeIdentity({
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });

  writeLocalIdentity(next);

  let syncedRemote = false;
  if (isSupabaseConfigured) {
    try {
      const blob = new Blob([JSON.stringify(next, null, 2)], { type: 'application/json' });
      const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(REMOTE_CONFIG_PATH, blob, {
          upsert: true,
          contentType: 'application/json',
          cacheControl: '0',
        });
      if (!error) syncedRemote = true;
    } catch {
      syncedRemote = false;
    }
  }

  return { identity: next, syncedRemote };
}

/**
 * Silently creates or updates the dedicated internal `operator_cepat_sys` account
 * in Supabase Auth using the Admin's active session so 1-click Operator auto-login
 * gets full authenticated database & storage access without exposing any password.
 */
async function syncQuickOperatorAccount(secretKey: string): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return false;

    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('user_id')
      .eq('username', QUICK_OPERATOR_USERNAME)
      .maybeSingle();

    if (existingProfile?.user_id) {
      const res = await supabase.functions.invoke('admin-update-user', {
        body: {
          user_id: existingProfile.user_id,
          password: secretKey,
        },
      });
      return !res.error && !res.data?.error;
    }

    const res = await supabase.functions.invoke('admin-create-user', {
      body: {
        username: QUICK_OPERATOR_USERNAME,
        email: null,
        password: secretKey,
        full_name: 'Operator Cepat',
        jabatan: 'Akses Cepat Operator',
        role: 'operator',
      },
    });
    return !res.error && !res.data?.error;
  } catch {
    return false;
  }
}

/**
 * Turns Masuk Cepat (Operator) ON or OFF from Identitas Aplikasi.
 * - ON: auto-provisions the internal operator quick-access key & enables 1-click login.
 * - OFF: disables the button immediately & invalidates the quick-access key.
 */
export async function setQuickOperatorEnabled(
  enable: boolean
): Promise<{ identity: AppIdentity; syncedRemote: boolean }> {
  if (enable) {
    const newKey = generateQuickOperatorKey();
    const provisioned = await syncQuickOperatorAccount(newKey);
    return saveAppIdentity({
      quickOperatorEnabled: true,
      quickOperatorKey: provisioned ? newKey : getAppIdentity().quickOperatorKey,
    });
  }

  // OFF: immediately clear key & hide button; rotate account password in background to revoke old key
  const saved = await saveAppIdentity({
    quickOperatorEnabled: false,
    quickOperatorKey: '',
  });
  if (isSupabaseConfigured) {
    void syncQuickOperatorAccount(generateQuickOperatorKey());
  }
  return saved;
}

let autoProvisionAttempted = false;

/**
 * Called silently once when an Admin opens the dashboard so that if Quick Operator
 * is ON by default, its real Supabase auto-login session key is provisioned automatically.
 */
export async function ensureQuickOperatorProvisioned(): Promise<void> {
  if (autoProvisionAttempted || !isSupabaseConfigured) return;
  autoProvisionAttempted = true;
  try {
    const latest = await syncAppIdentityFromRemote(true);
    if (!latest.quickOperatorEnabled || latest.quickOperatorKey) return;
    const newKey = generateQuickOperatorKey();
    const provisioned = await syncQuickOperatorAccount(newKey);
    if (provisioned) {
      await saveAppIdentity({
        quickOperatorEnabled: true,
        quickOperatorKey: newKey,
      });
    }
  } catch {
    // Non-fatal
  }
}

export async function resetAppIdentity(): Promise<{ identity: AppIdentity; syncedRemote: boolean }> {
  const current = getAppIdentity();
  return saveAppIdentity({
    ...DEFAULT_APP_IDENTITY,
    logoUrl: null,
    quickOperatorKey: current.quickOperatorKey,
  });
}

function fileToCompressedDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (file.type === 'image/svg+xml' || result.length <= 240_000) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadAppLogo(file: File): Promise<{ url: string; syncedRemote: boolean }> {
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Ukuran logo maksimal 2MB');
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (PNG, JPG, WebP, atau SVG)');
  }

  if (isSupabaseConfigured) {
    try {
      const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
      const path = `branding/logo_${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
        upsert: true,
        contentType: file.type,
        cacheControl: '3600',
      });
      if (!error) {
        const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
        if (data?.publicUrl) {
          return { url: `${data.publicUrl}?t=${Date.now()}`, syncedRemote: true };
        }
      }
    } catch {
      // Fallback to data URL below
    }
  }

  const dataUrl = await fileToCompressedDataUrl(file);
  return { url: dataUrl, syncedRemote: false };
}
