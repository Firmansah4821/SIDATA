import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import defaultLogo from '@/assets/logo-bima.png';

export interface AppIdentity {
  appName: string;
  appSubtitle: string;
  institutionShort: string;
  institutionFull: string;
  loginTitle: string;
  footerText: string;
  logoUrl: string | null;
  quickOperatorEnabled: boolean;
  quickOperatorUsername: string;
  quickOperatorPassword: string;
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
  quickOperatorUsername: '',
  quickOperatorPassword: '',
};

export const IDENTITY_STORAGE_KEY = 'sidata_app_identity_v1';
export const IDENTITY_UPDATED_EVENT = 'sidata-identity-updated';
const STORAGE_BUCKET = 'sidata-uploads';
const REMOTE_CONFIG_PATH = 'branding/app-identity.json';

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
    quickOperatorUsername:
      typeof raw.quickOperatorUsername === 'string' ? raw.quickOperatorUsername.trim() : '',
    quickOperatorPassword:
      typeof raw.quickOperatorPassword === 'string' ? raw.quickOperatorPassword : '',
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

export async function resetAppIdentity(): Promise<{ identity: AppIdentity; syncedRemote: boolean }> {
  return saveAppIdentity({
    ...DEFAULT_APP_IDENTITY,
    logoUrl: null,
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
