import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  History,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Copy,
  Check,
  Download,
  AlertTriangle,
  Info,
  X,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import { LOG_SETUP_SQL, LOG_RLS_UPDATE_SQL } from '@/lib/log-aktivitas-setup';
import { downloadTextFile } from '@/lib/sidata-backup';
import { typeLabels, formFields, getSummary, type DataType, type SidataRecord } from '@/lib/sidata-config';
import { ConfirmActionModal } from './Modals';
import { showSidataToast } from './Toast';

const setupPrimaryBtn =
  'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-primary text-primary-foreground hover:opacity-90 transition-opacity';
const setupSecondaryBtn =
  'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border border-border bg-card text-foreground hover:bg-muted transition-colors';

/** Tabel tidak ditemukan (PostgreSQL 42P01 / PostgREST PGRST205). */
const isTableMissing = (e: any) =>
  e?.code === '42P01' || e?.code === 'PGRST205';

const PAGE_SIZE = 15;
const TABLE = 'log_aktivitas';

/** Kolom terdeteksi dari tabel log_aktivitas (dibaca dinamis, skema dari SQL Admin). */
interface Schema {
  id: string | null;
  time: string;
  user: string | null;
  name: string | null;
  role: string | null;
  action: string | null;
  table: string | null;
  detail: string | null;
}

interface Filters {
  search: string;
  aksi: string;
  tabel: string;
  pengguna: string;
  tanggal: string;
}

const EMPTY_FILTERS: Filters = { search: '', aksi: '', tabel: '', pengguna: '', tanggal: '' };

const pick = (cols: string[], cands: string[]): string | null =>
  cands.find(c => cols.includes(c)) ?? null;

function actionLabel(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const l = s.toLowerCase();
  if (/(tambah|create|insert)/.test(l)) return 'Tambah';
  if (/(ubah|update|edit|perbarui)/.test(l)) return 'Ubah';
  if (/(hapus|delete|remove)/.test(l)) return 'Hapus';
  if (l === 'login') return 'Login';
  if (l === 'logout') return 'Logout';
  return s || '—';
}

/** Badge aksi: Tambah hijau, Ubah amber, Hapus merah, selain itu netral. */
function actionBadge(raw: unknown): string {
  const l = String(raw ?? '').toLowerCase();
  if (/(tambah|create|insert)/.test(l)) return 'bg-success/15 text-success';
  if (/(ubah|update|edit|perbarui)/.test(l)) return 'bg-amber-500/15 text-amber-700 dark:text-amber-400';
  if (/(hapus|delete|remove)/.test(l)) return 'bg-destructive/15 text-destructive';
  return 'bg-primary/15 text-primary';
}

function formatWaktu(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ── Humanisasi TABEL & DETAIL (tampilan saja, data DB tidak diubah) ──────
const TABLE_LABELS: Record<string, string> = {
  sidata_records: 'Data SIDATA',
  profiles: 'Profil Pengguna',
  user_roles: 'Peran Pengguna',
  audit_logs: 'Log Audit',
  log_aktivitas: 'Log Aktivitas',
};

function humanizeKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function typeLabelOf(key: unknown): string | null {
  const k = String(key ?? '').trim();
  if (!k) return null;
  return (typeLabels as Record<string, string>)[k] || null;
}

interface ParsedDetail {
  recordType: string | null;
  recordId: string | null;
  obj: Record<string, unknown> | null;
  text: string | null;
}

function parseDetail(v: unknown): ParsedDetail {
  const empty: ParsedDetail = { recordType: null, recordId: null, obj: null, text: null };
  if (v === null || v === undefined || v === '') return empty;
  if (typeof v === 'string') {
    const s = v.trim();
    if (s.startsWith('{') || s.startsWith('[')) {
      try {
        return parseDetail(JSON.parse(s));
      } catch {
        return { ...empty, text: s };
      }
    }
    return { ...empty, text: s };
  }
  if (typeof v === 'object') {
    if (Array.isArray(v)) return { ...empty, text: JSON.stringify(v) };
    const o = v as Record<string, unknown>;
    const rt = o.record_type ?? o.type ?? null;
    const rid = o.record_id ?? o.id ?? null;
    return {
      recordType: rt !== null && rt !== undefined && rt !== '' ? String(rt) : null,
      recordId: rid !== null && rid !== undefined && rid !== '' ? String(rid) : null,
      obj: o,
      text: null,
    };
  }
  return { ...empty, text: String(v) };
}

/** Nama tabel/manusia: surat_masuk → "Surat Masuk", sidata_records → label dari record_type. */
function tableLabelOf(rawTable: unknown, recordType: string | null): string {
  const fromRecord = typeLabelOf(recordType);
  if (fromRecord) return fromRecord;
  const raw = String(rawTable ?? '').trim();
  if (!raw) return '—';
  const known = typeLabelOf(raw);
  if (known) return known;
  if (TABLE_LABELS[raw]) return TABLE_LABELS[raw];
  return humanizeKey(raw);
}

function fieldLabelOf(recordType: string | null, key: string): string {
  const fields = (formFields[(recordType || '') as DataType] || []);
  const f = fields.find(x => x.id === key);
  if (f) return f.label;
  return humanizeKey(key);
}

function fmtVal(v: unknown): string {
  if (v === null || v === undefined || v === '') return '(kosong)';
  const s = String(v).trim();
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}

/** Daftar field berubah bila detail memuat data perubahan (changes/old_values+new_values). */
function extractChanges(obj: Record<string, unknown> | null): { field: string; before: unknown; after: unknown }[] {
  const out: { field: string; before: unknown; after: unknown }[] = [];
  if (!obj) return out;
  const push = (field: string, before: unknown, after: unknown) => out.push({ field, before, after });
  const changes = obj.changes || obj.changed || obj.diff || obj.perubahan || null;
  if (changes && typeof changes === 'object' && !Array.isArray(changes)) {
    for (const [k, v] of Object.entries(changes as Record<string, unknown>)) {
      if (Array.isArray(v)) push(k, v[0], v[1]);
      else if (v && typeof v === 'object') {
        const vo = v as Record<string, unknown>;
        const before = 'from' in v ? vo.from : 'old' in v ? vo.old : 'before' in v ? vo.before : vo.lama;
        const after = 'to' in v ? vo.to : 'new' in v ? vo.new : 'after' in v ? vo.after : vo.baru;
        push(k, before, after);
      } else push(k, undefined, v);
    }
  }
  const oldV = obj.old_values || obj.old || obj.sebelum || null;
  const newV = obj.new_values || obj.new || obj.sesudah || null;
  if (oldV && newV && typeof oldV === 'object' && typeof newV === 'object') {
    const oldObj = oldV as Record<string, unknown>;
    const newObj = newV as Record<string, unknown>;
    const keys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
    for (const k of keys) {
      if (JSON.stringify(oldObj[k]) !== JSON.stringify(newObj[k])) {
        push(k, oldObj[k], newObj[k]);
      }
    }
  }
  return out;
}

export interface LogAktivitasProps {
  canDelete?: boolean;
  onBack?: () => void;
}

export default function LogAktivitas({ canDelete = true, onBack }: LogAktivitasProps) {
  const [schema, setSchema] = useState<Schema | null>(null);
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [aksiOptions, setAksiOptions] = useState<string[]>([]);
  const [tabelOptions, setTabelOptions] = useState<string[]>([]);
  const [penggunaOptions, setPenggunaOptions] = useState<{ value: string; label: string }[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recordSummaries, setRecordSummaries] = useState<Record<string, string>>({});
  const [selectedRow, setSelectedRow] = useState<Record<string, unknown> | null>(null);
  const [usingFallbackRecords, setUsingFallbackRecords] = useState(false);
  const [deleteTargetRow, setDeleteTargetRow] = useState<Record<string, unknown> | null>(null);
  const [deleteAllConfirmOpen, setDeleteAllConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rlsHelpOpen, setRlsHelpOpen] = useState(false);
  const [copiedRls, setCopiedRls] = useState(false);

  const fetchSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Debounce input pencarian (280ms) agar mengetik cepat tidak menembak banyak query DB serentak
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search), 280);
    return () => clearTimeout(t);
  }, [filters.search]);

  /** Fallback baca-saja dari sidata_records bila Operator belum dibukakan RLS SELECT pada log_aktivitas. */
  const loadFallbackPage = useCallback(async (pageIndex: number) => {
    const from = pageIndex * PAGE_SIZE;
    const { data, count, error: recErr } = await supabase
      .from('sidata_records')
      .select('id, type, data, submitted_at, created_at', { count: 'exact' })
      .order('submitted_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (recErr || !data) {
      setRows([]);
      setTotal(0);
      return;
    }
    const mapped = data.map((r) => {
      const raw = r.data;
      const d = (
        raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      ) as Record<string, unknown>;
      const typeKey = (r.type || (typeof d.type === 'string' ? d.type : '')) as DataType;
      const actor =
        (typeof d.operator === 'string' && d.operator.trim()) ||
        (typeof d.petugas === 'string' && d.petugas.trim()) ||
        (typeof d.penginput === 'string' && d.penginput.trim()) ||
        'Operator';
      const full = { ...d, id: r.id, type: typeKey } as unknown as SidataRecord;
      let summary = '';
      try {
        const s = getSummary(full);
        summary = /^[-|\s]*$/.test(s) ? '' : s;
      } catch {
        summary = '';
      }
      return {
        id: r.id,
        created_at: r.submitted_at || r.created_at,
        nama_user: actor,
        role: 'operator',
        aksi: 'Tambah',
        tabel: typeKey,
        detail: summary || null,
      };
    });
    setRows(mapped);
    setTotal(count ?? mapped.length);
  }, []);

  /** Perkaya ringkasan record di latar belakang tanpa memblokir tampilan tabel. */
  const enrichSummariesAsync = useCallback(
    (pageRows: Record<string, unknown>[], detailCol: string | null, seq: number) => {
      if (!detailCol || pageRows.length === 0) {
        setRecordSummaries({});
        return;
      }
      const ids = Array.from(
        new Set(
          pageRows
            .map(r => parseDetail(r[detailCol]).recordId)
            .filter((v): v is string => Boolean(v))
        )
      ).slice(0, 30);
      if (ids.length === 0) {
        setRecordSummaries({});
        return;
      }
      void supabase
        .from('sidata_records')
        .select('id, type, data')
        .in('id', ids)
        .then((rec) => {
          if (!mountedRef.current || seq !== fetchSeqRef.current) return;
          const map: Record<string, string> = {};
          (rec.data || []).forEach(r => {
            try {
              const raw = r.data;
              const d = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
              const full = {
                ...d,
                id: r.id,
                type: r.type || (typeof d.type === 'string' ? d.type : ''),
              } as unknown as SidataRecord;
              const s = getSummary(full);
              map[r.id] = /^[-|\s]*$/.test(s) ? '' : s;
            } catch {
              /* ringkasan tidak wajib */
            }
          });
          setRecordSummaries(map);
        });
    },
    []
  );

  /** Muat halaman pertama langsung dalam 1 round-trip + muat opsi filter di latar belakang. */
  const init = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError('');
    setNotice('');
    setUsingFallbackRecords(false);
    try {
      // Langsung ambil 15 baris pertama terurut created_at DESC (menghemat round-trip probe)
      let firstPage: any = await (supabase.from(TABLE as any) as any)
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(0, PAGE_SIZE - 1);

      // Fallback bila kolom waktu bukan created_at
      if (firstPage.error && !isTableMissing(firstPage.error)) {
        const probe: any = await (supabase.from(TABLE as any) as any)
          .select('*', { count: 'exact' })
          .limit(1);
        if (!probe.error && probe.data && probe.data.length > 0) {
          const fallbackCols = Object.keys(probe.data[0]);
          const timeCol = pick(fallbackCols, ['created_at', 'waktu', 'timestamp', 'tanggal']) || fallbackCols[0];
          firstPage = await (supabase.from(TABLE as any) as any)
            .select('*', { count: 'exact' })
            .order(timeCol, { ascending: false })
            .range(0, PAGE_SIZE - 1);
        } else {
          firstPage = probe;
        }
      }

      if (!mountedRef.current || seq !== fetchSeqRef.current) return;

      if (firstPage.error) {
        if (isTableMissing(firstPage.error)) {
          if (!canDelete) {
            setUsingFallbackRecords(true);
            setSchema({
              id: 'id',
              time: 'created_at',
              user: null,
              name: 'nama_user',
              role: 'role',
              action: 'aksi',
              table: 'tabel',
              detail: 'detail',
            });
            skipNextFetchRef.current = true;
            await loadFallbackPage(0);
            return;
          }
          setSetupNeeded(true);
          setSchema(null);
          setRows([]);
          setTotal(0);
          return;
        }
        const err: any = new Error(firstPage.error.message);
        err.code = firstPage.error.code;
        throw err;
      }
      setSetupNeeded(false);

      const totalCount = firstPage.count || 0;
      const firstRows: Record<string, any>[] = firstPage.data || [];
      setTotal(totalCount);

      if (!totalCount || firstRows.length === 0) {
        if (!canDelete) {
          setUsingFallbackRecords(true);
          setSchema({
            id: 'id',
            time: 'created_at',
            user: null,
            name: 'nama_user',
            role: 'role',
            action: 'aksi',
            table: 'tabel',
            detail: 'detail',
          });
          setAksiOptions(['Tambah']);
          setTabelOptions([]);
          setPenggunaOptions([]);
          skipNextFetchRef.current = true;
          await loadFallbackPage(0);
          return;
        }
        setSchema(null);
        setRows([]);
        setAksiOptions([]);
        setTabelOptions([]);
        setPenggunaOptions([]);
        return;
      }

      const cols: string[] = Object.keys(firstRows[0]);
      const s: Schema = {
        id: pick(cols, ['id']),
        time: pick(cols, ['created_at', 'waktu', 'timestamp', 'tanggal']) || cols[0],
        user: pick(cols, ['user_id', 'pengguna_id']),
        name: pick(cols, ['nama_user', 'user_name', 'nama_pengguna', 'full_name']),
        role: pick(cols, ['role', 'peran', 'jabatan']),
        action: pick(cols, ['aksi', 'action', 'aktivitas']),
        table: pick(cols, ['tabel', 'table', 'target_table', 'modul']),
        detail: pick(cols, ['detail', 'details', 'keterangan', 'deskripsi']),
      };

      // Tampilkan baris halaman 1 SEGERA agar pengguna tidak menunggu dropdown opsi filter selesai
      skipNextFetchRef.current = true;
      setSchema(s);
      setRows(firstRows);
      setLoading(false);
      enrichSummariesAsync(firstRows, s.detail, seq);

      // Muat opsi dropdown filter & profil di latar belakang (300 baris terbaru sudah sangat memadai & cepat)
      const optCols = [s.name, s.action, s.table, s.user].filter(Boolean) as string[];
      void Promise.all([
        optCols.length > 0
          ? (supabase.from(TABLE as any) as any)
              .select(optCols.join(','))
              .order(s.time, { ascending: false })
              .limit(300)
          : Promise.resolve({ data: [] }),
        supabase.from('profiles').select('user_id, full_name' as any),
      ]).then(([optRes, profRes]) => {
        if (!mountedRef.current || seq !== fetchSeqRef.current) return;
        const optRows: any[] = (optRes && (optRes as any).data) || [];
        const uniq = (col: string | null): string[] =>
          col
            ? Array.from(
                new Set(
                  optRows
                    .map(r => r[col])
                    .filter(v => v !== null && v !== undefined && v !== '')
                    .map(String)
                )
              ).sort()
            : [];

        const pmap: Record<string, string> = {};
        (((profRes.data as any[]) || [])).forEach(p => {
          if (p && p.user_id) pmap[p.user_id] = p.full_name || p.user_id;
        });
        setProfiles(pmap);
        setAksiOptions(uniq(s.action));
        setTabelOptions(uniq(s.table));
        if (s.name) {
          setPenggunaOptions(uniq(s.name).map(v => ({ value: v, label: v })));
        } else if (s.user) {
          setPenggunaOptions(
            Array.from(new Set(optRows.map(r => r[s.user]).filter(Boolean).map(String))).map(v => ({
              value: v,
              label: pmap[v] || v,
            }))
          );
        } else {
          setPenggunaOptions([]);
        }
      });
    } catch (e: any) {
      if (!mountedRef.current || seq !== fetchSeqRef.current) return;
      if (isTableMissing(e)) {
        setSetupNeeded(true);
        setError('');
        setSchema(null);
        setRows([]);
        setTotal(0);
      } else {
        setError(e?.message || 'Gagal memuat log aktivitas.');
        setSchema(null);
        setRows([]);
        setTotal(0);
      }
    } finally {
      if (mountedRef.current && seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [canDelete, loadFallbackPage, enrichSummariesAsync]);

  /** Halaman data: count + .range + filter, terbaru dulu (dengan guard anti race-condition). */
  const fetchPage = useCallback(async () => {
    if (!schema) return;
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    const seq = ++fetchSeqRef.current;
    if (usingFallbackRecords) {
      setLoading(true);
      try {
        await loadFallbackPage(page);
      } finally {
        if (mountedRef.current && seq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const run = async (withSearch: boolean) => {
        let q = (supabase.from(TABLE as any) as any)
          .select('*', { count: 'exact' })
          .order(schema.time, { ascending: false });

        if (filters.aksi && schema.action) q = q.eq(schema.action, filters.aksi);
        if (filters.tabel && schema.table) q = q.eq(schema.table, filters.tabel);
        if (filters.pengguna) {
          if (schema.name) q = q.eq(schema.name, filters.pengguna);
          else if (schema.user) q = q.eq(schema.user, filters.pengguna);
        }
        if (filters.tanggal) {
          const start = new Date(`${filters.tanggal}T00:00:00`);
          const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
          q = q.gte(schema.time, start.toISOString()).lt(schema.time, end.toISOString());
        }
        if (withSearch && debouncedSearch.trim()) {
          const term = debouncedSearch
            .trim()
            .replace(/[%_(),."']/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          const searchCols = [schema.name, schema.action, schema.table].filter(Boolean) as string[];
          if (term && searchCols.length) {
            q = q.or(searchCols.map(c => `${c}.ilike.%${term}%`).join(','));
          }
        }
        const from = page * PAGE_SIZE;
        return q.range(from, from + PAGE_SIZE - 1);
      };

      let res: any = await run(true);
      if (!mountedRef.current || seq !== fetchSeqRef.current) return;

      if (res.error && debouncedSearch.trim()) {
        const retry: any = await run(false);
        if (!mountedRef.current || seq !== fetchSeqRef.current) return;
        if (!retry.error) {
          res = retry;
          setNotice('Pencarian teks tidak didukung kolom ini — data ditampilkan tanpa filter pencarian.');
        }
      }
      if (res.error) {
        const err: any = new Error(res.error.message);
        err.code = res.error.code;
        throw err;
      }
      const pageRows = (res.data || []) as Record<string, unknown>[];
      setRows(pageRows);
      setTotal(res.count || 0);
      setLoading(false);

      // Perkaya ringkasan record di latar belakang tanpa menahan spinner
      enrichSummariesAsync(pageRows, schema.detail, seq);
    } catch (e: any) {
      if (!mountedRef.current || seq !== fetchSeqRef.current) return;
      if (isTableMissing(e)) {
        setSetupNeeded(true);
        setError('');
        setRows([]);
      } else {
        setError(e?.message || 'Gagal memuat log aktivitas.');
        setRows([]);
      }
    } finally {
      if (mountedRef.current && seq === fetchSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    schema,
    filters.aksi,
    filters.tabel,
    filters.pengguna,
    filters.tanggal,
    debouncedSearch,
    page,
    usingFallbackRecords,
    loadFallbackPage,
    enrichSummariesAsync,
  ]);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    void fetchPage();
  }, [fetchPage]);

  const handleDeleteRow = async () => {
    if (!canDelete || !schema?.id || !deleteTargetRow) return;
    const rowId = deleteTargetRow[schema.id];
    if (!rowId) return;
    setDeleting(true);
    try {
      const res: any = await (supabase.from(TABLE as any) as any)
        .delete()
        .eq(schema.id, String(rowId))
        .select(schema.id);
      if (res.error || !res.data || res.data.length === 0) {
        setDeleteTargetRow(null);
        setRlsHelpOpen(true);
        showSidataToast('Izin hapus log belum aktif di database. Jalankan SQL kebijakan RLS.', 'error');
        return;
      }
      setDeleteTargetRow(null);
      showSidataToast('Log aktivitas berhasil dihapus', 'success');
      await init();
    } catch {
      setDeleteTargetRow(null);
      setRlsHelpOpen(true);
      showSidataToast('Gagal menghapus log aktivitas', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!canDelete || !schema?.id) return;
    setDeleting(true);
    try {
      const res: any = await (supabase.from(TABLE as any) as any)
        .delete()
        .not(schema.id, 'is', null)
        .select(schema.id);
      if (res.error || !res.data || res.data.length === 0) {
        setDeleteAllConfirmOpen(false);
        setRlsHelpOpen(true);
        showSidataToast('Izin hapus semua log belum aktif di database. Jalankan SQL kebijakan RLS.', 'error');
        return;
      }
      setDeleteAllConfirmOpen(false);
      showSidataToast(`Semua log aktivitas (${res.data.length} baris) berhasil dihapus`, 'success');
      await init();
    } catch {
      setDeleteAllConfirmOpen(false);
      setRlsHelpOpen(true);
      showSidataToast('Gagal menghapus semua log aktivitas', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const copyRlsSql = async () => {
    try {
      await navigator.clipboard.writeText(LOG_RLS_UPDATE_SQL);
      setCopiedRls(true);
      setTimeout(() => setCopiedRls(false), 2000);
      showSidataToast('SQL kebijakan RLS berhasil disalin', 'success');
    } catch {
      showSidataToast('Silakan salin SQL secara manual dari kotak teks', 'info');
    }
  };

  // Jaga halaman tetap dalam rentang total setelah filter berubah.
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (page > totalPages - 1) setPage(totalPages - 1);
  }, [total, page]);

  const updateFilter = (key: keyof Filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(0);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(0);
  };

  /** Coba lagi setelah SQL setup dijalankan manual oleh Admin di Supabase. */
  const retrySetup = () => {
    setSetupNeeded(false);
    init();
  };

  const copySql = async () => {
    const showCopied = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    };
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard-unavailable');
      await navigator.clipboard.writeText(LOG_SETUP_SQL);
      showCopied();
    } catch {
      // Fallback bila Clipboard API tidak tersedia (mis. konteks non-https)
      const ta = document.createElement('textarea');
      ta.value = LOG_SETUP_SQL;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        showCopied();
      } catch {
        /* biarkan; pengguna tetap bisa Unduh .sql */
      }
      ta.remove();
    }
  };

  const downloadSql = () => {
    downloadTextFile('sidata-setup-log-aktivitas.sql', LOG_SETUP_SQL, 'application/sql;charset=utf-8');
  };

  const hasFilter =
    filters.search !== '' || filters.aksi !== '' || filters.tabel !== '' ||
    filters.pengguna !== '' || filters.tanggal !== '';

  // ── Layar "Log Aktivitas Belum Aktif" (tabel tidak ditemukan) ──
  if (setupNeeded) {
    return (
      <div className="animate-fade-in">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20 shrink-0">
            <History className="w-6 h-6 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-[26px] leading-tight font-extrabold text-foreground">Log Aktivitas</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Riwayat aktivitas pengguna sistem</p>
          </div>
        </div>

        <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.05)] p-6 max-w-2xl">
          <div className="flex items-start gap-3.5">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'hsl(var(--warning) / 0.15)' }}
            >
              <AlertTriangle className="w-6 h-6" style={{ color: 'hsl(var(--warning))' }} />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold text-foreground">Log Aktivitas Belum Aktif</h3>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                Tabel <span className="font-mono text-xs font-semibold text-foreground">public.log_aktivitas</span>{' '}
                belum ditemukan di database proyek ini. Jalankan SQL setup berikut sekali lewat
                Supabase, lalu coba lagi.
              </p>
            </div>
          </div>

          <ol className="mt-4 space-y-2 text-sm text-muted-foreground list-decimal pl-5 leading-relaxed">
            <li>
              Buka <span className="font-semibold text-foreground">Supabase Dashboard → SQL Editor</span> proyek SIDATA.
            </li>
            <li>
              Tempel hasil tombol <span className="font-semibold text-foreground">Salin SQL Setup</span> (atau buka
              file hasil <span className="font-semibold text-foreground">Unduh .sql</span>), lalu jalankan.
            </li>
            <li>
              Kembali ke halaman ini dan klik <span className="font-semibold text-foreground">Coba Lagi</span>.
            </li>
          </ol>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button onClick={copySql} className={setupPrimaryBtn}>
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Tersalin!' : 'Salin SQL Setup'}
            </button>
            <button onClick={downloadSql} className={setupSecondaryBtn}>
              <Download className="w-4 h-4" />
              Unduh .sql
            </button>
            <button onClick={retrySetup} className={setupSecondaryBtn}>
              <RefreshCw className="w-4 h-4" />
              Coba Lagi
            </button>
          </div>

          <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground leading-relaxed">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>
              Aplikasi hanya menyalin atau mengunduh file SQL ini — <span className="font-semibold text-foreground">tidak
              pernah menjalankannya</span> ke database. Periksa isinya sebelum dijalankan di Supabase.
            </span>
          </p>
        </div>
      </div>
    );
  }

  const displayName = (row: Record<string, any>): string => {
    if (schema?.name && row[schema.name]) return String(row[schema.name]);
    if (schema?.user && row[schema.user]) {
      const uid = String(row[schema.user]);
      return profiles[uid] || uid;
    }
    return '—';
  };

  const detailText = (row: Record<string, any>): string => {
    if (!schema?.detail) return '—';
    const d = parseDetail(row[schema.detail]);
    const action = actionLabel(schema?.action ? row[schema.action] : null);
    const label = tableLabelOf(schema?.table ? row[schema.table] : null, d.recordType);
    const summary = d.recordId ? recordSummaries[d.recordId] : '';

    // Ubah: tampilkan hanya field yang berubah (bila data perubahan tersimpan di detail)
    const changes = extractChanges(d.obj);
    if (changes.length > 0) {
      const parts = changes
        .slice(0, 3)
        .map(c => `${fieldLabelOf(d.recordType, c.field)}: ${fmtVal(c.before)} → ${fmtVal(c.after)}`);
      const more = changes.length > 3 ? ` (+${changes.length - 3} perubahan lain)` : '';
      return `Ubah ${label}: ${parts.join('; ')}${more}`;
    }

    if (action === 'Tambah') {
      return summary ? `Tambah ${label}: ${summary}` : d.text ? `Tambah ${label}: ${d.text}` : `Tambah ${label}`;
    }
    if (action === 'Ubah') {
      return summary ? `Ubah ${label}: ${summary}` : d.text ? `Ubah ${label}: ${d.text}` : `Ubah ${label}`;
    }
    if (action === 'Hapus') {
      return summary ? `Hapus ${label}: ${summary}` : `Hapus ${label}: data sudah dihapus`;
    }
    if (d.text) return `${action}: ${d.text}`;
    if (d.obj) return `${action} ${label}`;
    return '—';
  };

  const tableLabelForRow = (row: Record<string, unknown>): string =>
    tableLabelOf(
      schema?.table ? row[schema.table] : null,
      schema?.detail ? parseDetail(row[schema.detail]).recordType : null
    );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const fromNo = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const toNo = Math.min((page + 1) * PAGE_SIZE, total);

  const selectCls =
    'w-full px-3 py-2.5 border border-input rounded-xl text-sm bg-card text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-ring/10 transition-all';
  const inputCls = selectCls;

  const showAdminDeleteControls = canDelete && !usingFallbackRecords && Boolean(schema?.id);

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3.5 mb-6">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
        )}
        <div className="w-11 h-11 rounded-2xl bg-[#0d432c] flex items-center justify-center shadow-md shadow-[#0d432c]/20 shrink-0">
          <History className="w-5 h-5 text-[#e0be62]" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-[24px] leading-tight font-extrabold text-foreground">Log Aktivitas</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            {canDelete
              ? 'Riwayat aktivitas pengguna sistem — Administrator dapat menghapus per log atau hapus semua.'
              : 'Riwayat aktivitas sistem (mode baca-saja untuk Operator).'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full font-medium tabular-nums">
            {total.toLocaleString('id-ID')} aktivitas
          </span>
          {showAdminDeleteControls && total > 0 && (
            <button
              type="button"
              onClick={() => setDeleteAllConfirmOpen(true)}
              disabled={loading || deleting}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 text-xs font-bold transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Semua</span>
            </button>
          )}
          <button
            onClick={init}
            disabled={loading}
            className="p-2 rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50"
            title="Muat ulang"
            aria-label="Muat ulang log aktivitas"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-card rounded-2xl border border-border/80 shadow-[0_1px_3px_rgba(15,23,42,0.05)] p-4 mb-5">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="relative md:col-span-2 xl:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
            <input
              type="text"
              value={filters.search}
              onChange={e => updateFilter('search', e.target.value)}
              placeholder="Cari aktivitas…"
              aria-label="Cari aktivitas"
              className={`${inputCls} pl-9`}
            />
          </div>
          <select
            value={filters.aksi}
            onChange={e => updateFilter('aksi', e.target.value)}
            aria-label="Filter aksi"
            className={selectCls}
          >
            <option value="">Semua Aksi</option>
            {aksiOptions.map(v => (
              <option key={v} value={v}>{actionLabel(v)}</option>
            ))}
          </select>
          <select
            value={filters.tabel}
            onChange={e => updateFilter('tabel', e.target.value)}
            aria-label="Filter tabel"
            className={selectCls}
          >
            <option value="">Semua Tabel</option>
            {tabelOptions.map(v => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
          <select
            value={filters.pengguna}
            onChange={e => updateFilter('pengguna', e.target.value)}
            aria-label="Filter pengguna"
            className={selectCls}
          >
            <option value="">Semua Pengguna</option>
            {penggunaOptions.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <input
            type="date"
            value={filters.tanggal}
            onChange={e => updateFilter('tanggal', e.target.value)}
            aria-label="Filter tanggal"
            className={selectCls}
          />
          <div className="flex md:col-span-2 xl:col-span-1">
            <button
              onClick={resetFilters}
              disabled={!hasFilter}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-foreground bg-card hover:bg-muted transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-xl text-sm font-medium bg-destructive/10 text-destructive border border-destructive/20" role="alert">
          <span>{error}</span>
        </div>
      )}
      {notice && !error && (
        <div className="mb-5 p-3.5 rounded-xl text-sm font-medium bg-info/10 text-info border border-info/20" role="status">
          {notice}
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 bg-card rounded-2xl border border-border">
          <Loader2 className="w-7 h-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Memuat log aktivitas…</p>
        </div>
      ) : total === 0 && !loading ? (
        <div className="text-center py-16 bg-card rounded-2xl border border-border">
          <History className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <h3 className="text-base font-bold text-foreground">Belum ada aktivitas tercatat</h3>
          <p className="text-sm text-muted-foreground mt-1">Aktivitas pengguna akan muncul di sini setelah ada perubahan data.</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="text-center py-16 bg-card rounded-2xl border border-border">
          <Search className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
          <h3 className="text-base font-bold text-foreground">Tidak ada aktivitas yang cocok</h3>
          <p className="text-sm text-muted-foreground mt-1">Coba ubah kata kunci atau filter Anda.</p>
          {hasFilter && (
            <button
              onClick={resetFilters}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <RotateCcw className="w-4 h-4" /> Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className={`bg-card rounded-2xl border border-border overflow-hidden shadow-sm transition-opacity duration-200 ${loading ? 'opacity-65' : 'opacity-100'}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/50 border-b border-border">
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider w-14">No</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Waktu</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Pengguna</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Role</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Aksi</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Tabel</th>
                  <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Detail</th>
                  {showAdminDeleteControls && (
                    <th className="text-center px-3 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider w-16">
                      Hapus
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const rawAction = schema?.action ? row[schema.action] : null;
                  const rawRole = schema?.role ? row[schema.role] : null;
                  const rawTime = schema?.time ? row[schema.time] : null;
                  const detail = detailText(row);
                  const tableLabel = tableLabelForRow(row);
                  return (
                    <tr
                      key={(schema?.id && row[schema.id]) || `${page}-${i}`}
                      onClick={() => setSelectedRow(row)}
                      title="Klik untuk detail lengkap"
                      className="border-b border-border/50 hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                        {page * PAGE_SIZE + i + 1}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                        {formatWaktu(rawTime)}
                      </td>
                      <td className="px-4 py-3 text-foreground font-medium max-w-[180px] truncate" title={displayName(row)}>
                        {displayName(row)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                        {rawRole ? String(rawRole) : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${actionBadge(rawAction)}`}>
                          {actionLabel(rawAction)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground text-xs whitespace-nowrap">
                        {tableLabel}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground max-w-[260px] truncate" title={detail}>
                        {detail}
                      </td>
                      {showAdminDeleteControls && (
                        <td
                          className="px-3 py-2 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setDeleteTargetRow(row)}
                            title="Hapus baris log ini"
                            aria-label={`Hapus log ${detail}`}
                            className="p-1.5 rounded-lg text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-border">
            <p className="text-xs text-muted-foreground tabular-nums">
              Menampilkan {fromNo}–{toNo} dari {total} aktivitas
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">
                Halaman {page + 1} dari {totalPages}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => setPage(p => Math.max(0, p - 1))}
                  disabled={page === 0 || loading}
                  className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-40 transition-colors"
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1 || loading}
                  className="p-1.5 rounded-lg hover:bg-muted disabled:opacity-40 transition-colors"
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bonus: modal detail saat baris diklik */}
      {selectedRow && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-foreground/40 backdrop-blur-sm p-4 animate-fade-in"
          onClick={() => setSelectedRow(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Detail aktivitas"
        >
          <div
            className="bg-card rounded-2xl shadow-2xl border border-border max-w-lg w-full overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <h3 className="text-base font-bold text-foreground">Detail Aktivitas</h3>
              <button
                type="button"
                onClick={() => setSelectedRow(null)}
                aria-label="Tutup detail aktivitas"
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Waktu</span>
                <span className="text-foreground text-right tabular-nums">
                  {formatWaktu(schema?.time ? selectedRow[schema.time] : null)}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pengguna</span>
                <span className="text-foreground text-right">{displayName(selectedRow)}</span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Role</span>
                <span className="text-foreground text-right">
                  {schema?.role && selectedRow[schema.role] ? String(selectedRow[schema.role]) : '—'}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Aksi</span>
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${actionBadge(schema?.action ? selectedRow[schema.action] : null)}`}>
                  {actionLabel(schema?.action ? selectedRow[schema.action] : null)}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tabel</span>
                <span className="text-foreground text-right">{tableLabelForRow(selectedRow)}</span>
              </div>
              <div className="flex items-start gap-4 pt-1 border-t border-border">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground shrink-0 mt-0.5">Detail</span>
                <span className="text-foreground text-right leading-relaxed">{detailText(selectedRow)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Konfirmasi Hapus Per Log (Admin) */}
      <ConfirmActionModal
        open={!!deleteTargetRow}
        onClose={() => setDeleteTargetRow(null)}
        onConfirm={() => void handleDeleteRow()}
        title="Konfirmasi Hapus Log"
        description={`Apakah Anda yakin ingin menghapus baris log "${deleteTargetRow ? detailText(deleteTargetRow) : 'ini'}"? Data surat/arsip utama tidak akan terhapus.`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="danger"
        loading={deleting}
        icon={<Trash2 className="w-6 h-6" />}
      />

      {/* Konfirmasi Hapus Semua Log (Admin) */}
      <ConfirmActionModal
        open={deleteAllConfirmOpen}
        onClose={() => setDeleteAllConfirmOpen(false)}
        onConfirm={() => void handleDeleteAll()}
        title="Konfirmasi Hapus Semua Log"
        description={`Apakah Anda yakin ingin menghapus SELURUH riwayat log aktivitas (${total.toLocaleString('id-ID')} baris)? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus Semua"
        cancelLabel="Batal"
        variant="danger"
        loading={deleting}
        icon={<Trash2 className="w-6 h-6" />}
      />

      {/* Panduan SQL RLS bila DELETE belum diaktifkan di Supabase */}
      {rlsHelpOpen && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-foreground/50 backdrop-blur-sm p-4 animate-fade-in"
          onClick={() => setRlsHelpOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Aktifkan Kebijakan RLS Log Aktivitas"
        >
          <div
            className="bg-card rounded-2xl shadow-2xl border border-border max-w-lg w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
              <h3 className="text-sm font-bold text-foreground">
                Aktifkan Izin Hapus &amp; Baca Log di Supabase
              </h3>
              <button
                type="button"
                onClick={() => setRlsHelpOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
                aria-label="Tutup panduan SQL"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-muted-foreground leading-relaxed">
                Database Supabase saat ini belum memiliki kebijakan hapus pada tabel{' '}
                <code className="font-mono text-xs text-foreground">public.log_aktivitas</code>.
                Salin SQL berikut lalu jalankan sekali di{' '}
                <strong className="text-foreground">Supabase Dashboard → SQL Editor</strong>:
              </p>
              <pre className="p-3 rounded-xl bg-muted/60 border border-border text-[11px] font-mono overflow-x-auto max-h-48 text-foreground">
                {LOG_RLS_UPDATE_SQL}
              </pre>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void copyRlsSql()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity"
                >
                  {copiedRls ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRls ? 'Tersalin!' : 'Salin SQL Kebijakan RLS'}
                </button>
                <button
                  type="button"
                  onClick={() => setRlsHelpOpen(false)}
                  className="px-4 py-2 rounded-xl bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-muted transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
