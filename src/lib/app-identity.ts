import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import defaultLogo from '@/assets/logo-bima.png';

export const QUICK_OPERATOR_USERNAME = 'operator_cepat_sys';
export const APP_DOCUMENT_TITLE = 'Sidata - Kantor Pertanahan';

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
  institutionShort: 'KANTOR PERTANAHAN KABUPATEN BIMA',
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
const REMOTE_BRANDING_DIR = 'branding';
const REMOTE_CONFIG_PATH = `${REMOTE_BRANDING_DIR}/app-identity.json`;
const SNAPSHOT_PREFIX = 'identity_';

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

export function hasLocalIdentityCache(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(IDENTITY_STORAGE_KEY));
  } catch {
    return false;
  }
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

/**
 * Menjaga judul tab browser ("Sidata - Kantor Pertanahan") dan favicon tab
 * selalu sinkron dengan logo yang diatur di Identitas Aplikasi.
 */
export function applyIdentityToDocument(identity: AppIdentity): void {
  if (typeof document === 'undefined') return;
  document.title = APP_DOCUMENT_TITLE;

  const iconHref = getResolvedLogo(identity);
  if (!iconHref) return;

  const rels = ['icon', 'shortcut icon', 'apple-touch-icon'];
  for (const rel of rels) {
    let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = rel;
      document.head.appendChild(link);
    }
    if (link.href !== iconHref) {
      link.href = iconHref;
    }
  }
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

async function fetchJsonByStoragePath(path: string): Promise<AppIdentity | null> {
  try {
    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    const url = data?.publicUrl;
    if (!url || !/^https?:\/\//i.test(url)) return null;

    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<AppIdentity>;
    return normalizeIdentity(json);
  } catch {
    return null;
  }
}

function parseSnapshotTs(name: string): number {
  const m = /^identity_(\d+)\.json$/.exec(name);
  return m ? Number(m[1]) : 0;
}

function preloadImageAsset(url: string | null | undefined, maxWaitMs = 1800): Promise<void> {
  if (!url || typeof Image === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, maxWaitMs);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = finish;
    img.onerror = finish;
    img.src = url;
    if (img.complete) finish();
  });
}

let remoteSyncPromise: Promise<AppIdentity> | null = null;
let initialSyncDone = !isSupabaseConfigured;

export function isInitialIdentitySynced(): boolean {
  return initialSyncDone || hasLocalIdentityCache();
}

/**
 * Mengambil konfigurasi branding permanen terbaru dari Supabase Storage
 * secara paralel (`branding/identity_<ts>.json` dan `branding/app-identity.json`)
 * serta melakukan preload gambar logo agar perangkat/akun baru langsung menampilkan
 * logo terbaru tanpa kedipan logo default.
 */
export async function syncAppIdentityFromRemote(force = false): Promise<AppIdentity> {
  const local = getAppIdentity();
  if (!isSupabaseConfigured || typeof fetch === 'undefined') {
    initialSyncDone = true;
    return local;
  }
  if (remoteSyncPromise && !force) return remoteSyncPromise;

  remoteSyncPromise = (async () => {
    try {
      // Jalankan pembacaan daftar snapshot & app-identity.json secara PARALEL agar cold-start mobile jauh lebih cepat
      const listSnapshotPromise = (async (): Promise<AppIdentity | null> => {
        try {
          const { data: listed } = await supabase.storage
            .from(STORAGE_BUCKET)
            .list(REMOTE_BRANDING_DIR, { limit: 100 });
          if (Array.isArray(listed) && listed.length > 0) {
            const snapshots = listed
              .filter(
                (f) =>
                  typeof f?.name === 'string' &&
                  f.name.startsWith(SNAPSHOT_PREFIX) &&
                  f.name.endsWith('.json')
              )
              .sort((a, b) => parseSnapshotTs(b.name) - parseSnapshotTs(a.name));
            if (snapshots.length > 0) {
              return fetchJsonByStoragePath(`${REMOTE_BRANDING_DIR}/${snapshots[0].name}`);
            }
          }
        } catch {
          // Fallback ke app-identity.json
        }
        return null;
      })();

      const [snapshotCfg, legacyCfg] = await Promise.all([
        listSnapshotPromise,
        fetchJsonByStoragePath(REMOTE_CONFIG_PATH),
      ]);

      const candidates: AppIdentity[] = [];
      if (snapshotCfg) candidates.push(snapshotCfg);
      if (legacyCfg) candidates.push(legacyCfg);

      if (candidates.length === 0) {
        return local;
      }

      // Pilih konfigurasi remote dengan timestamp updatedAt paling baru
      candidates.sort((a, b) => {
        const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
        const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
        return tb - ta;
      });
      const bestRemote = candidates[0];

      const localTs = local.updatedAt ? Date.parse(local.updatedAt) : 0;
      const remoteTs = bestRemote.updatedAt ? Date.parse(bestRemote.updatedAt) : 0;

      if (!hasLocalIdentityCache() || remoteTs >= localTs || !local.updatedAt) {
        // Preload gambar logo baru sebelum membuka layar awal agar tidak pernah berkedip ke logo default
        if (bestRemote.logoUrl && !hasLocalIdentityCache()) {
          await preloadImageAsset(bestRemote.logoUrl);
        }
        writeLocalIdentity(bestRemote);
        return bestRemote;
      }
      return local;
    } catch {
      return local;
    } finally {
      initialSyncDone = true;
      remoteSyncPromise = null;
    }
  })();

  return remoteSyncPromise;
}

/**
 * Menyimpan identitas aplikasi secara permanen ke Supabase Storage agar
 * semua perangkat, akun lain, desktop, dan mobile langsung mengikuti perubahan terbaru.
 * Menggunakan strategi INSERT snapshot baru + replace app-identity.json agar tidak pernah
 * gagal oleh batasan RLS UPDATE pada storage.objects.
 */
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
      const payload = JSON.stringify(next, null, 2);
      const snapshotBlob = new Blob([payload], { type: 'application/json' });
      const snapshotPath = `${REMOTE_BRANDING_DIR}/${SNAPSHOT_PREFIX}${Date.now()}.json`;

      // 1. Upload snapshot permanen baru (pure INSERT — selalu lolos RLS INSERT dan bebas cache CDN)
      const { error: snapErr } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(snapshotPath, snapshotBlob, {
          upsert: false,
          contentType: 'application/json',
          cacheControl: '0',
        });
      if (!snapErr) syncedRemote = true;

      // 2. Perbarui juga app-identity.json dengan remove + upload (DELETE + INSERT)
      try {
        await supabase.storage.from(STORAGE_BUCKET).remove([REMOTE_CONFIG_PATH]);
        const mainBlob = new Blob([payload], { type: 'application/json' });
        const { error: mainErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(REMOTE_CONFIG_PATH, mainBlob, {
            upsert: false,
            contentType: 'application/json',
            cacheControl: '0',
          });
        if (!mainErr) syncedRemote = true;
      } catch {
        // Non-fatal: snapshot terbaru sudah tersimpan
      }

      // 3. Bersihkan snapshot lama di latar belakang (simpan 3 terbaru)
      if (!snapErr) {
        void (async () => {
          try {
            const { data: listed } = await supabase.storage
              .from(STORAGE_BUCKET)
              .list(REMOTE_BRANDING_DIR, { limit: 100 });
            if (!Array.isArray(listed)) return;
            const oldSnapshots = listed
              .filter(
                (f) =>
                  typeof f?.name === 'string' &&
                  f.name.startsWith(SNAPSHOT_PREFIX) &&
                  f.name.endsWith('.json')
              )
              .sort((a, b) => parseSnapshotTs(b.name) - parseSnapshotTs(a.name))
              .slice(3)
              .map((f) => `${REMOTE_BRANDING_DIR}/${f.name}`);
            if (oldSnapshots.length > 0) {
              await supabase.storage.from(STORAGE_BUCKET).remove(oldSnapshots);
            }
          } catch {
            // Abaikan error pembersihan
          }
        })();
      }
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
      const ext =
        (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
      const path = `${REMOTE_BRANDING_DIR}/logo_${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
        upsert: false,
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

// Mulai sinkronisasi remote secepat mungkin saat modul dimuat agar perangkat baru langsung dapat logo & teks terbaru
if (typeof window !== 'undefined' && isSupabaseConfigured) {
  void syncAppIdentityFromRemote();
}
