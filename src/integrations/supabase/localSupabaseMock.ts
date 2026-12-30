import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { namaPegawaiOptions } from '@/lib/sidata-config';

const DB_STORAGE_KEY = 'sidata_local_db_v1';
const SESSION_STORAGE_KEY = 'sidata_local_session_v1';
const FILES_STORAGE_KEY = 'sidata_local_files_v1';

type Row = Record<string, unknown>;

interface LocalAuthUser {
  id: string;
  email: string;
  username: string;
  password: string;
  full_name: string;
  jabatan: string;
  role: 'admin' | 'operator';
  created_at: string;
}

interface LocalSession {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  expires_at: number;
  user: {
    id: string;
    email: string;
    aud: string;
    role: string;
    created_at: string;
    user_metadata: {
      full_name: string;
      username: string;
    };
    app_metadata: { provider: string; providers: string[] };
  };
}

interface LocalDbState {
  auth_users: LocalAuthUser[];
  profiles: Row[];
  user_roles: Row[];
  pegawai_options: Row[];
  sidata_records: Row[];
  audit_logs: Row[];
  log_aktivitas: Row[];
  admin_accounts: Row[];
  [table: string]: unknown[];
}

type AuthListener = (event: string, session: LocalSession | null) => void;
type ChannelListener = {
  event: string;
  table: string;
  callback: (payload: { eventType: string; new: Row | null; old: Row | null }) => void;
};

interface QueryResult {
  data: unknown;
  count?: number;
  error: { message: string; code?: string } | null;
}

interface MockChannel {
  _name: string;
  on: (
    type: string,
    filter: { event?: string; table?: string },
    callback: ChannelListener['callback']
  ) => MockChannel;
  subscribe: () => MockChannel;
}

function genId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function createInitialDb(): LocalDbState {
  const now = new Date();
  const isoNow = now.toISOString();
  const today = isoNow.slice(0, 10);
  const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);

  const adminId = '00000000-0000-4000-8000-000000000001';
  const operatorId = '00000000-0000-4000-8000-000000000002';

  const authUsers: LocalAuthUser[] = [
    {
      id: adminId,
      email: 'admin@sidata.bima.go.id',
      username: 'admin',
      password: 'admin123',
      full_name: 'Administrator SIDATA',
      jabatan: 'Kepala Subbagian Tata Usaha',
      role: 'admin',
      created_at: isoNow,
    },
    {
      id: operatorId,
      email: 'petugas@sidata.bima.go.id',
      username: 'petugas',
      password: 'petugas123',
      full_name: 'Firmansah, S.Kom',
      jabatan: 'Petugas Operator Data',
      role: 'operator',
      created_at: isoNow,
    },
  ];

  const profiles: Row[] = authUsers.map((u) => ({
    id: u.id,
    user_id: u.id,
    username: u.username,
    full_name: u.full_name,
    email: u.email,
    jabatan: u.jabatan,
    avatar_url: null,
    created_at: u.created_at,
    updated_at: u.created_at,
  }));

  const user_roles: Row[] = authUsers.map((u, idx) => ({
    id: `00000000-0000-4000-8000-00000000010${idx + 1}`,
    user_id: u.id,
    role: u.role,
  }));

  const pegawai_options: Row[] = namaPegawaiOptions.map((name, idx) => ({
    id: `pegawai-${String(idx + 1).padStart(3, '0')}`,
    name,
    created_at: isoNow,
    updated_at: isoNow,
  }));

  const sampleRecords: Row[] = [
    {
      id: 'rec-001',
      type: 'surat_masuk',
      submitted_at: isoNow,
      created_at: isoNow,
      data: {
        nomor_buku: '001/SM/2026',
        asal_surat: 'Dinas Pekerjaan Umum Kab. Bima',
        nomor_surat: '600/142/DPU/2026',
        tanggal_surat: yesterday,
        perihal: 'Koordinasi Pengadaan Tanah Ruas Jalan Woha',
        tanggal_terima: today,
        jenis_surat: 'Disposisi',
        tanggapan_kabid: 'Disposisi',
        operator: 'Firmansah, S.Kom',
      },
    },
    {
      id: 'rec-002',
      type: 'surat_keluar',
      submitted_at: isoNow,
      created_at: isoNow,
      data: {
        nomor_buku: '001/SK/2026',
        tujuan_surat: 'Camat Woha',
        nomor_surat: '590/088/BPN-BIMA/2026',
        tanggal_surat: today,
        perihal: 'Undangan Sosialisasi Sertipikasi Tanah PTSL',
        tanggal_kirim: today,
        jenis_surat: 'Undangan',
        operator: 'Firmansah, S.Kom',
      },
    },
    {
      id: 'rec-003',
      type: 'buku_tamu',
      submitted_at: isoNow,
      created_at: isoNow,
      data: {
        nama_tamu: 'H. Muhammad Yusuf',
        jenis_kelamin: 'Laki-laki',
        asal_tamu: 'Kabupaten Bima',
        kecamatan_tamu: 'Kecamatan Woha',
        desa_tamu: 'Desa Tente',
        nomor_hp_tamu: '081234567890',
        tujuan_tamu: 'Konsultasi Berkas Pendaftaran Sertipikat',
        tanggal_tamu: today,
      },
    },
    {
      id: 'rec-004',
      type: 'perjalanan_dinas',
      submitted_at: isoNow,
      created_at: isoNow,
      data: {
        tanggal_perjalanan: today,
        tujuan_perjalanan: 'Kecamatan Bolo',
        desa_perjalanan: 'Desa Rato',
        dalam_rangka: 'Pengukuran Lapangan Bidang Tanah Aset Daerah',
        pelaku_perjalanan: 'Budiansani, ST | Iskandar Julkarnain, ST',
      },
    },
    {
      id: 'rec-005',
      type: 'agenda_rapat',
      submitted_at: isoNow,
      created_at: isoNow,
      data: {
        tanggal_rapat: today,
        waktu_rapat: '09:30',
        tempat_rapat: 'Ruang Rapat Utama Kantor Pertanahan Kab. Bima',
        agenda_rapat_detail: 'Evaluasi Capaian Target PTSL Triwulan Berjalan',
        peserta_rapat: 'Kepala Kantor, Kasubbag TU, Para Kasi dan Koordinator',
      },
    },
  ];

  const audit_logs: Row[] = [
    {
      id: 'audit-001',
      user_id: operatorId,
      user_name: 'Firmansah, S.Kom',
      action: 'create',
      target_type: 'record',
      target_id: 'rec-001',
      details: { record_type: 'surat_masuk', type_label: 'Surat Masuk' },
      created_at: isoNow,
    },
  ];

  const log_aktivitas: Row[] = [
    {
      id: 'log-001',
      created_at: isoNow,
      user_id: operatorId,
      nama_user: 'Firmansah, S.Kom',
      role: 'operator',
      aksi: 'Tambah',
      tabel: 'sidata_records',
      detail: { record_type: 'surat_masuk', record_id: 'rec-001' },
    },
  ];

  const admin_accounts: Row[] = [
    {
      id: adminId,
      username: 'admin',
      password_hash: 'admin123',
      created_at: isoNow,
    },
  ];

  return {
    auth_users: authUsers,
    profiles,
    user_roles,
    pegawai_options,
    sidata_records: sampleRecords,
    audit_logs,
    log_aktivitas,
    admin_accounts,
  };
}

function loadDb(): LocalDbState {
  if (typeof window === 'undefined') return createInitialDb();
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDbState>;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.auth_users)) {
        return parsed as LocalDbState;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  const initial = createInitialDb();
  saveDb(initial);
  return initial;
}

function saveDb(db: LocalDbState) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota exceeded
  }
}

function loadSession(): LocalSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalSession) : null;
  } catch {
    return null;
  }
}

function saveSession(session: LocalSession | null) {
  if (typeof window === 'undefined') return;
  try {
    if (session) localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

const memoryFiles = new Map<string, string>();

function loadStoredFiles(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(FILES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveStoredFile(key: string, dataUrl: string) {
  memoryFiles.set(key, dataUrl);
  if (typeof window === 'undefined') return;
  try {
    const current = loadStoredFiles();
    current[key] = dataUrl;
    localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Fallback to in-memory map if localStorage quota is exceeded
  }
}

function getStoredFile(key: string): string | null {
  if (memoryFiles.has(key)) return memoryFiles.get(key) || null;
  const stored = loadStoredFiles();
  return stored[key] || null;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca file'));
    reader.readAsDataURL(blob);
  });
}

function matchesIlike(value: unknown, pattern: string): boolean {
  const haystack = String(value ?? '').toLowerCase();
  const escaped = pattern
    .toLowerCase()
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/%/g, '.*')
    .replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(haystack);
}

function projectRow(row: Row, columns?: string): Row {
  if (!columns || columns.trim() === '*') return { ...row };
  const cols = columns
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  if (!cols.length || cols.includes('*')) return { ...row };
  const out: Row = {};
  for (const col of cols) {
    if (col in row) out[col] = row[col];
  }
  return out;
}

export function createLocalSupabaseMock(): SupabaseClient<Database> {
  let db = loadDb();
  let currentSession = loadSession();
  const authListeners = new Set<AuthListener>();
  const channelListeners = new Map<string, ChannelListener[]>();

  const emitAuth = (event: string, session: LocalSession | null) => {
    authListeners.forEach((cb) => {
      try {
        cb(event, session);
      } catch {
        // ignore listener errors
      }
    });
  };

  const emitTableChange = (
    table: string,
    eventType: 'INSERT' | 'UPDATE' | 'DELETE',
    newRow: Row | null,
    oldRow: Row | null
  ) => {
    channelListeners.forEach((listeners) => {
      listeners.forEach((l) => {
        if (l.table === table && (l.event === '*' || l.event === eventType)) {
          try {
            l.callback({ eventType, new: newRow, old: oldRow });
          } catch {
            // ignore
          }
        }
      });
    });
  };

  const makeSessionForUser = (u: LocalAuthUser): LocalSession => ({
    access_token: `local-token-${u.id}`,
    refresh_token: `local-refresh-${u.id}`,
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    user: {
      id: u.id,
      email: u.email,
      aud: 'authenticated',
      role: 'authenticated',
      created_at: u.created_at,
      user_metadata: {
        full_name: u.full_name,
        username: u.username,
      },
      app_metadata: { provider: 'email', providers: ['email'] },
    },
  });

  const appendActivityLog = (aksi: string, table: string, row: Row) => {
    if (table !== 'sidata_records') return;
    const activeUser = currentSession?.user;
    const profile = activeUser ? db.profiles.find((p) => p.user_id === activeUser.id) : null;
    const roleRow = activeUser ? db.user_roles.find((r) => r.user_id === activeUser.id) : null;
    db.log_aktivitas = db.log_aktivitas || [];
    db.log_aktivitas.unshift({
      id: genId(),
      created_at: new Date().toISOString(),
      user_id: activeUser?.id || null,
      nama_user: (profile?.full_name as string | null) || activeUser?.email || 'Sistem',
      role: (roleRow?.role as string | null) || 'operator',
      aksi,
      tabel: table,
      detail: {
        record_type: row.type || null,
        record_id: row.id || null,
      },
    });
  };

  const buildQuery = (table: string) => {
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let selectCols = '*';
    let wantCount = false;
    let headOnly = false;
    let payload: unknown = null;
    const filters: Array<(row: Row) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitCount: number | null = null;
    let rangeBounds: [number, number] | null = null;
    let expectSingle: 'none' | 'single' | 'maybeSingle' = 'none';

    const execute = async (): Promise<QueryResult> => {
      db = loadDb();
      if (!Array.isArray(db[table])) {
        db[table] = [];
      }
      const rows = db[table] as Row[];

      const applyFilters = (list: Row[]) =>
        list.filter((row) => filters.every((fn) => fn(row)));

      if (op === 'insert') {
        const items = (Array.isArray(payload) ? payload : [payload]) as Row[];
        const now = new Date().toISOString();
        const inserted: Row[] = [];

        for (const item of items) {
          if (table === 'pegawai_options') {
            const nameLower = String(item.name || '').trim().toLowerCase();
            if (rows.some((r) => String(r.name || '').trim().toLowerCase() === nameLower)) {
              return { data: null, error: { message: 'duplicate key value violates unique constraint' } };
            }
          }
          const newRow: Row = {
            id: item.id || genId(),
            created_at: item.created_at || now,
            ...item,
          };
          if (table === 'sidata_records' && !newRow.submitted_at) {
            newRow.submitted_at = now;
          }
          if (table === 'pegawai_options' || table === 'profiles') {
            newRow.updated_at = item.updated_at || now;
          }
          rows.push(newRow);
          inserted.push(newRow);
          appendActivityLog('Tambah', table, newRow);
        }
        saveDb(db);
        inserted.forEach((r) => emitTableChange(table, 'INSERT', r, null));

        const projected = inserted.map((r) => projectRow(r, selectCols));
        if (expectSingle === 'single' || expectSingle === 'maybeSingle') {
          return { data: projected[0] ?? null, error: null };
        }
        return { data: projected, error: null };
      }

      if (op === 'update') {
        const matched = applyFilters(rows);
        const now = new Date().toISOString();
        const updated: Row[] = [];
        const patch = (payload || {}) as Row;

        for (const row of matched) {
          if (table === 'pegawai_options' && patch.name) {
            const nameLower = String(patch.name).trim().toLowerCase();
            if (rows.some((r) => r.id !== row.id && String(r.name || '').trim().toLowerCase() === nameLower)) {
              return { data: null, error: { message: 'duplicate key value violates unique constraint' } };
            }
          }
          const prev = { ...row };
          Object.assign(row, patch);
          if ('updated_at' in row) row.updated_at = now;
          updated.push({ ...row });
          appendActivityLog('Ubah', table, row);
          emitTableChange(table, 'UPDATE', row, prev);
        }
        saveDb(db);

        const projected = updated.map((r) => projectRow(r, selectCols));
        if (expectSingle === 'single' || expectSingle === 'maybeSingle') {
          return { data: projected[0] ?? null, error: null };
        }
        return { data: projected, error: null };
      }

      if (op === 'delete') {
        const removed: Row[] = [];
        db[table] = rows.filter((row) => {
          const isMatch = filters.every((fn) => fn(row));
          if (isMatch) {
            removed.push(row);
            return false;
          }
          return true;
        });
        removed.forEach((r) => appendActivityLog('Hapus', table, r));
        saveDb(db);
        removed.forEach((r) => emitTableChange(table, 'DELETE', null, r));
        return { data: removed, error: null };
      }

      // SELECT
      let result = applyFilters(rows);
      const totalCount = result.length;

      if (orders.length > 0) {
        result = [...result].sort((a, b) => {
          for (const { col, ascending } of orders) {
            const va = a[col];
            const vb = b[col];
            if (va === vb) continue;
            if (va === null || va === undefined) return ascending ? -1 : 1;
            if (vb === null || vb === undefined) return ascending ? 1 : -1;
            const cmp = String(va).localeCompare(String(vb), 'id', { numeric: true });
            if (cmp !== 0) return ascending ? cmp : -cmp;
          }
          return 0;
        });
      }

      if (rangeBounds) {
        result = result.slice(rangeBounds[0], rangeBounds[1] + 1);
      } else if (limitCount !== null) {
        result = result.slice(0, limitCount);
      }

      const projected = headOnly ? null : result.map((r) => projectRow(r, selectCols));

      if (expectSingle === 'single' || expectSingle === 'maybeSingle') {
        return {
          data: projected && projected.length > 0 ? projected[0] : null,
          count: wantCount ? totalCount : undefined,
          error: null,
        };
      }

      return {
        data: projected,
        count: wantCount ? totalCount : undefined,
        error: null,
      };
    };

    const builder = {
      select(cols = '*', opts?: { count?: string; head?: boolean }) {
        selectCols = cols;
        if (opts?.count) wantCount = true;
        if (opts?.head) headOnly = true;
        return builder;
      },
      insert(data: unknown) {
        op = 'insert';
        payload = data;
        return builder;
      },
      update(data: unknown) {
        op = 'update';
        payload = data;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      gte(col: string, val: unknown) {
        filters.push((r) => r[col] !== null && r[col] !== undefined && String(r[col]) >= String(val));
        return builder;
      },
      lte(col: string, val: unknown) {
        filters.push((r) => r[col] !== null && r[col] !== undefined && String(r[col]) <= String(val));
        return builder;
      },
      gt(col: string, val: unknown) {
        filters.push((r) => r[col] !== null && r[col] !== undefined && String(r[col]) > String(val));
        return builder;
      },
      lt(col: string, val: unknown) {
        filters.push((r) => r[col] !== null && r[col] !== undefined && String(r[col]) < String(val));
        return builder;
      },
      ilike(col: string, pattern: string) {
        filters.push((r) => matchesIlike(r[col], pattern));
        return builder;
      },
      or(expr: string) {
        const clauses = expr
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);
        filters.push((row) =>
          clauses.some((clause) => {
            const parts = clause.split('.');
            if (parts.length < 3) return false;
            const col = parts[0];
            const operator = parts[1];
            const value = parts.slice(2).join('.');
            if (operator === 'ilike') return matchesIlike(row[col], value);
            if (operator === 'eq') return String(row[col] ?? '') === value;
            return false;
          })
        );
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orders.push({ col, ascending: opts?.ascending !== false });
        return builder;
      },
      limit(n: number) {
        limitCount = n;
        return builder;
      },
      range(from: number, to: number) {
        rangeBounds = [from, to];
        return builder;
      },
      single() {
        expectSingle = 'single';
        return execute();
      },
      maybeSingle() {
        expectSingle = 'maybeSingle';
        return execute();
      },
      then<TResult1 = QueryResult, TResult2 = never>(
        onFulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
        onRejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
      ) {
        return execute().then(onFulfilled, onRejected);
      },
    };

    return builder;
  };

  const client = {
    auth: {
      onAuthStateChange(callback: AuthListener) {
        authListeners.add(callback);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(callback);
              },
            },
          },
        };
      },
      async getSession() {
        currentSession = loadSession();
        return { data: { session: currentSession }, error: null };
      },
      async getUser() {
        currentSession = loadSession();
        return { data: { user: currentSession?.user ?? null }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        db = loadDb();
        const needle = (email || '').trim().toLowerCase();
        const found = db.auth_users.find(
          (u) =>
            (u.email.toLowerCase() === needle || u.username.toLowerCase() === needle) &&
            u.password === password
        );
        if (!found) {
          return {
            data: { user: null, session: null },
            error: { message: 'Invalid login credentials', status: 400 },
          };
        }
        const session = makeSessionForUser(found);
        currentSession = session;
        saveSession(session);
        emitAuth('SIGNED_IN', session);
        return { data: { user: session.user, session }, error: null };
      },
      async signUp({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: { full_name?: string } };
      }) {
        db = loadDb();
        const cleanEmail = email.trim().toLowerCase();
        if (db.auth_users.some((u) => u.email.toLowerCase() === cleanEmail)) {
          return { data: { user: null, session: null }, error: { message: 'User already registered' } };
        }
        const now = new Date().toISOString();
        const id = genId();
        const username = cleanEmail.split('@')[0];
        const full_name = options?.data?.full_name || username;
        const newUser: LocalAuthUser = {
          id,
          email: cleanEmail,
          username,
          password,
          full_name,
          jabatan: '',
          role: 'operator',
          created_at: now,
        };
        db.auth_users.push(newUser);
        db.profiles.push({
          id,
          user_id: id,
          username,
          full_name,
          email: cleanEmail,
          jabatan: null,
          avatar_url: null,
          created_at: now,
          updated_at: now,
        });
        db.user_roles.push({ id: genId(), user_id: id, role: 'operator' });
        saveDb(db);
        const session = makeSessionForUser(newUser);
        currentSession = session;
        saveSession(session);
        emitAuth('SIGNED_IN', session);
        return { data: { user: session.user, session }, error: null };
      },
      async updateUser(attrs: { password?: string; email?: string; data?: Record<string, unknown> }) {
        db = loadDb();
        currentSession = loadSession();
        if (!currentSession) {
          return { data: { user: null }, error: { message: 'Sesi tidak ditemukan' } };
        }
        const user = db.auth_users.find((u) => u.id === currentSession?.user.id);
        if (!user) {
          return { data: { user: null }, error: { message: 'Pengguna tidak ditemukan' } };
        }
        if (attrs.password) {
          user.password = attrs.password;
        }
        if (attrs.email) {
          user.email = attrs.email;
        }
        if (attrs.data) {
          currentSession = {
            ...currentSession,
            user: {
              ...currentSession.user,
              email: user.email,
              user_metadata: {
                ...currentSession.user.user_metadata,
                ...attrs.data,
              },
            },
          };
          saveSession(currentSession);
        }
        saveDb(db);
        emitAuth('USER_UPDATED', currentSession);
        return { data: { user: currentSession.user }, error: null };
      },
      async signOut() {
        currentSession = null;
        saveSession(null);
        emitAuth('SIGNED_OUT', null);
        return { error: null };
      },
    },
    from: buildQuery,
    async rpc(fnName: string, args: Record<string, unknown> = {}) {
      db = loadDb();
      if (fnName === 'get_email_by_username') {
        const needle = String(args._username || '').trim().toLowerCase();
        const user = db.auth_users.find(
          (u) => u.username.toLowerCase() === needle || u.email.toLowerCase() === needle
        );
        return { data: user?.email ?? null, error: null };
      }
      if (fnName === 'has_role') {
        const has = db.user_roles.some(
          (r) => r.user_id === args._user_id && r.role === args._role
        );
        return { data: has, error: null };
      }
      return { data: null, error: null };
    },
    functions: {
      async invoke(fnName: string, options?: { body?: Record<string, unknown> }) {
        db = loadDb();
        const body = options?.body || {};
        const now = new Date().toISOString();

        if (fnName === 'admin-create-user') {
          const username = String(body.username || '').trim();
          const role = body.role === 'admin' ? 'admin' : 'operator';
          const email =
            (body.email && String(body.email).trim()) ||
            `${username.toLowerCase()}@sidata.bima.go.id`;

          if (
            db.auth_users.some(
              (u) =>
                u.username.toLowerCase() === username.toLowerCase() ||
                u.email.toLowerCase() === email.toLowerCase()
            )
          ) {
            return { data: { error: 'Username atau email sudah digunakan' }, error: null };
          }

          const id = genId();
          const newUser: LocalAuthUser = {
            id,
            email,
            username,
            password: String(body.password || ''),
            full_name: String(body.full_name || username),
            jabatan: typeof body.jabatan === 'string' ? body.jabatan : '',
            role,
            created_at: now,
          };
          db.auth_users.push(newUser);
          db.profiles.push({
            id,
            user_id: id,
            username,
            full_name: newUser.full_name,
            email,
            jabatan: typeof body.jabatan === 'string' ? body.jabatan : null,
            avatar_url: null,
            created_at: now,
            updated_at: now,
          });
          db.user_roles.push({ id: genId(), user_id: id, role });
          saveDb(db);
          return { data: { user_id: id }, error: null };
        }

        if (fnName === 'admin-update-user') {
          const userId = String(body.user_id || '');
          const user = db.auth_users.find((u) => u.id === userId);
          if (!user) return { data: { error: 'User tidak ditemukan' }, error: null };

          if (body.username) {
            const clash = db.auth_users.find(
              (u) => u.id !== userId && u.username.toLowerCase() === String(body.username).toLowerCase()
            );
            if (clash) return { data: { error: 'Username sudah digunakan' }, error: null };
            user.username = String(body.username);
          }
          if (body.full_name !== undefined) user.full_name = String(body.full_name);
          if (body.jabatan !== undefined) user.jabatan = typeof body.jabatan === 'string' ? body.jabatan : '';
          if (body.password) user.password = String(body.password);

          const profile = db.profiles.find((p) => p.user_id === userId);
          if (profile) {
            profile.username = user.username;
            profile.full_name = user.full_name;
            profile.jabatan = body.jabatan ?? profile.jabatan;
            profile.updated_at = now;
          }
          saveDb(db);
          return { data: { success: true }, error: null };
        }

        if (fnName === 'admin-delete-user') {
          const userId = String(body.user_id || '');
          db.auth_users = db.auth_users.filter((u) => u.id !== userId);
          db.profiles = db.profiles.filter((p) => p.user_id !== userId);
          db.user_roles = db.user_roles.filter((r) => r.user_id !== userId);
          saveDb(db);
          return { data: { success: true }, error: null };
        }

        return { data: null, error: { message: `Function ${fnName} not found` } };
      },
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, file: Blob | File) {
            try {
              const dataUrl = await blobToDataUrl(file);
              saveStoredFile(`${bucket}/${path}`, dataUrl);
              return { data: { path }, error: null };
            } catch (err: unknown) {
              const message = err instanceof Error ? err.message : 'Upload gagal';
              return { data: null, error: { message } };
            }
          },
          getPublicUrl(path: string) {
            const url = getStoredFile(`${bucket}/${path}`) || '';
            return { data: { publicUrl: url } };
          },
          async list(prefix = '') {
            const stored = loadStoredFiles();
            const fullPrefix = `${bucket}/${prefix ? `${prefix.replace(/\/$/, '')}/` : ''}`;
            const keys = new Set([...Object.keys(stored), ...memoryFiles.keys()]);
            const files = Array.from(keys)
              .filter((k) => k.startsWith(fullPrefix))
              .map((k) => ({ name: k.slice(fullPrefix.length) }));
            return { data: files, error: null };
          },
          async remove(paths: string[]) {
            const stored = loadStoredFiles();
            for (const p of paths) {
              const full = `${bucket}/${p}`;
              memoryFiles.delete(full);
              delete stored[full];
            }
            try {
              localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(stored));
            } catch {
              // ignore
            }
            return { data: [], error: null };
          },
        };
      },
    },
    channel(name: string): MockChannel {
      const listeners: ChannelListener[] = [];
      channelListeners.set(name, listeners);
      const ch: MockChannel = {
        _name: name,
        on(_type, filter, callback) {
          if (filter?.table) {
            listeners.push({
              event: filter.event || '*',
              table: filter.table,
              callback,
            });
          }
          return ch;
        },
        subscribe() {
          return ch;
        },
      };
      return ch;
    },
    removeChannel(ch: MockChannel) {
      if (ch?._name) {
        channelListeners.delete(ch._name);
      }
      return Promise.resolve('ok');
    },
  };

  return client as unknown as SupabaseClient<Database>;
}
