import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, History, Loader2, X } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import {
  typeLabels,
  formFields,
  getSummary,
  type DataType,
  type SidataRecord,
} from '@/lib/sidata-config';

interface RecentActivityCardProps {
  isAdmin?: boolean;
  onViewAll?: () => void;
  refreshKey?: number;
  limit?: number;
}

interface LogSchema {
  id: string | null;
  time: string;
  user: string | null;
  name: string | null;
  role: string | null;
  action: string | null;
  table: string | null;
  detail: string | null;
}

export interface ActivityDisplayRow {
  key: string;
  rawId: string | null;
  timeText: string;
  userName: string;
  role: string;
  actionLabel: string;
  actionRaw: unknown;
  tableLabel: string;
  detail: string;
  source: 'log_aktivitas' | 'sidata_records';
}

const TABLE_LABELS: Record<string, string> = {
  sidata_records: 'Data SIDATA',
  profiles: 'Profil Pengguna',
  user_roles: 'Peran Pengguna',
  audit_logs: 'Log Audit',
  log_aktivitas: 'Log Aktivitas',
};

const pick = (cols: string[], cands: string[]): string | null =>
  cands.find((c) => cols.includes(c)) ?? null;

function actionLabelOf(raw: unknown): string {
  const s = String(raw ?? '').trim();
  const l = s.toLowerCase();
  if (/(tambah|create|insert)/.test(l)) return 'Tambah';
  if (/(ubah|update|edit|perbarui)/.test(l)) return 'Ubah';
  if (/(hapus|delete|remove)/.test(l)) return 'Hapus';
  if (l === 'login') return 'Login';
  if (l === 'logout') return 'Logout';
  return s || '—';
}

function actionBadgeClass(raw: unknown): string {
  const l = String(raw ?? '').toLowerCase();
  if (/(tambah|create|insert)/.test(l)) {
    return 'bg-[#e6f6ec] text-[#157a44] dark:bg-emerald-500/15 dark:text-emerald-400';
  }
  if (/(ubah|update|edit|perbarui)/.test(l)) {
    return 'bg-[#fef5e4] text-[#b4690e] dark:bg-amber-500/15 dark:text-amber-400';
  }
  if (/(hapus|delete|remove)/.test(l)) {
    return 'bg-[#fdecec] text-[#c83232] dark:bg-rose-500/15 dark:text-rose-400';
  }
  return 'bg-[#eef2f0] text-[#3f4d47] dark:bg-muted dark:text-muted-foreground';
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

function humanizeKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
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
  const fields = formFields[(recordType || '') as DataType] || [];
  const f = fields.find((x) => x.id === key);
  if (f) return f.label;
  return humanizeKey(key);
}

function fmtVal(v: unknown): string {
  if (v === null || v === undefined || v === '') return '(kosong)';
  const s = String(v).trim();
  return s.length > 50 ? `${s.slice(0, 47)}…` : s;
}

function extractChanges(
  obj: Record<string, unknown> | null
): { field: string; before: unknown; after: unknown }[] {
  const out: { field: string; before: unknown; after: unknown }[] = [];
  if (!obj) return out;
  const push = (field: string, before: unknown, after: unknown) =>
    out.push({ field, before, after });
  const changes = obj.changes || obj.changed || obj.diff || obj.perubahan || null;
  if (changes && typeof changes === 'object' && !Array.isArray(changes)) {
    for (const [k, v] of Object.entries(changes as Record<string, unknown>)) {
      if (Array.isArray(v)) push(k, v[0], v[1]);
      else if (v && typeof v === 'object') {
        const vo = v as Record<string, unknown>;
        const before =
          'from' in v ? vo.from : 'old' in v ? vo.old : 'before' in v ? vo.before : vo.lama;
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

/**
 * Fallback baca-saja dari sidata_records untuk peran Operator bila kebijakan RLS SELECT
 * pada tabel log_aktivitas belum dibuka untuk pengguna non-admin di database Supabase.
 */
async function loadFallbackFromRecords(limit: number): Promise<{
  rows: ActivityDisplayRow[];
  totalCount: number;
}> {
  const { data, count, error } = await supabase
    .from('sidata_records')
    .select('id, type, data, submitted_at, created_at', { count: 'exact' })
    .order('submitted_at', { ascending: false })
    .limit(limit);

  if (error || !data || data.length === 0) {
    return { rows: [], totalCount: 0 };
  }

  const mapped: ActivityDisplayRow[] = data.map((r) => {
    const raw = r.data;
    const d = (
      raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    ) as Record<string, unknown>;
    const typeKey = (r.type || (typeof d.type === 'string' ? d.type : '')) as DataType;
    const tblLbl = typeLabelOf(typeKey) || humanizeKey(String(typeKey || 'data'));
    const full = {
      ...d,
      id: r.id,
      type: typeKey,
    } as unknown as SidataRecord;
    let summary = '';
    try {
      const s = getSummary(full);
      summary = /^[-|\s]*$/.test(s) ? '' : s;
    } catch {
      summary = '';
    }
    const actorCandidate =
      (typeof d.operator === 'string' && d.operator.trim()) ||
      (typeof d.petugas === 'string' && d.petugas.trim()) ||
      (typeof d.penginput === 'string' && d.penginput.trim()) ||
      'Operator';

    return {
      key: `rec-${r.id}`,
      rawId: null,
      timeText: formatWaktu(r.submitted_at || r.created_at),
      userName: actorCandidate,
      role: 'operator',
      actionLabel: 'Tambah',
      actionRaw: 'Tambah',
      tableLabel: tblLbl,
      detail: summary ? `Tambah ${tblLbl}: ${summary}` : `Tambah ${tblLbl}`,
      source: 'sidata_records',
    };
  });

  return { rows: mapped, totalCount: count ?? mapped.length };
}

// Cache ringan di memori modul agar Log Aktivitas Terbaru di Dashboard tampil instan
// tanpa mengulang probe kolom atau menarik ulang seluruh tabel profil setiap pindah halaman.
const RECENT_CACHE_TTL_MS = 30_000;
const PROFILES_CACHE_TTL_MS = 5 * 60_000;

let cachedLogSchema: LogSchema | null = null;
let cachedProfiles: { map: Record<string, string>; fetchedAt: number } | null = null;
let cachedRecentSnapshot: {
  key: string;
  rows: ActivityDisplayRow[];
  totalCount: number;
  fetchedAt: number;
} | null = null;

function detectSchemaFromRow(row: Record<string, unknown>): LogSchema {
  const cols = Object.keys(row);
  return {
    id: pick(cols, ['id']),
    time: pick(cols, ['created_at', 'waktu', 'timestamp', 'tanggal']) || cols[0],
    user: pick(cols, ['user_id', 'pengguna_id']),
    name: pick(cols, ['nama_user', 'user_name', 'nama_pengguna', 'full_name']),
    role: pick(cols, ['role', 'peran', 'jabatan']),
    action: pick(cols, ['aksi', 'action', 'aktivitas']),
    table: pick(cols, ['tabel', 'table', 'target_table', 'modul']),
    detail: pick(cols, ['detail', 'details', 'keterangan', 'deskripsi']),
  };
}

async function getProfilesMapCached(): Promise<Record<string, string>> {
  if (cachedProfiles && Date.now() - cachedProfiles.fetchedAt < PROFILES_CACHE_TTL_MS) {
    return cachedProfiles.map;
  }
  const { data } = await supabase.from('profiles').select('user_id, full_name, username');
  const map: Record<string, string> = {};
  (data || []).forEach((p) => {
    if (p?.user_id) {
      map[p.user_id] = p.full_name || p.username || p.user_id;
    }
  });
  cachedProfiles = { map, fetchedAt: Date.now() };
  return map;
}

function buildDisplayRows(
  rawRows: Record<string, unknown>[],
  schema: LogSchema,
  profileMap: Record<string, string>,
  summaryMap: Record<string, string>
): ActivityDisplayRow[] {
  return rawRows.map((row, idx) => {
    const rawAction = schema.action ? row[schema.action] : null;
    const rawRole = schema.role ? row[schema.role] : null;
    const rawTime = row[schema.time];
    const parsed = schema.detail ? parseDetail(row[schema.detail]) : parseDetail(null);
    const actionLbl = actionLabelOf(rawAction);
    const tblLbl = tableLabelOf(schema.table ? row[schema.table] : null, parsed.recordType);

    let userName = '—';
    if (schema.name && row[schema.name]) {
      userName = String(row[schema.name]);
    } else if (schema.user && row[schema.user]) {
      const uid = String(row[schema.user]);
      userName = profileMap[uid] || uid;
    }

    const summary = parsed.recordId ? summaryMap[parsed.recordId] : '';
    const changes = extractChanges(parsed.obj);
    let detail = '—';
    if (changes.length > 0) {
      const parts = changes
        .slice(0, 2)
        .map(
          (c) =>
            `${fieldLabelOf(parsed.recordType, c.field)}: ${fmtVal(c.before)} → ${fmtVal(c.after)}`
        );
      const more = changes.length > 2 ? ` (+${changes.length - 2} lain)` : '';
      detail = `Ubah ${tblLbl}: ${parts.join('; ')}${more}`;
    } else if (actionLbl === 'Tambah') {
      detail = summary
        ? `Tambah ${tblLbl}: ${summary}`
        : parsed.text
          ? `Tambah ${tblLbl}: ${parsed.text}`
          : `Tambah ${tblLbl}`;
    } else if (actionLbl === 'Ubah') {
      detail = summary
        ? `Ubah ${tblLbl}: ${summary}`
        : parsed.text
          ? `Ubah ${tblLbl}: ${parsed.text}`
          : `Ubah ${tblLbl}`;
    } else if (actionLbl === 'Hapus') {
      detail = summary ? `Hapus ${tblLbl}: ${summary}` : `Hapus ${tblLbl}: data sudah dihapus`;
    } else if (parsed.text) {
      detail = `${actionLbl}: ${parsed.text}`;
    } else if (parsed.obj) {
      detail = `${actionLbl} ${tblLbl}`;
    }

    const rawId = schema.id && row[schema.id] ? String(row[schema.id]) : null;
    return {
      key: rawId || `act-${idx}`,
      rawId,
      timeText: formatWaktu(rawTime),
      userName,
      role: rawRole ? String(rawRole) : '—',
      actionLabel: actionLbl,
      actionRaw: rawAction,
      tableLabel: tblLbl,
      detail,
      source: 'log_aktivitas',
    };
  });
}

export default function RecentActivityCard({
  isAdmin = false,
  onViewAll,
  refreshKey = 0,
  limit = 5,
}: RecentActivityCardProps) {
  const cacheKey = `${isAdmin ? 'admin' : 'user'}:${limit}`;
  const initialCache =
    cachedRecentSnapshot &&
    cachedRecentSnapshot.key === cacheKey &&
    Date.now() - cachedRecentSnapshot.fetchedAt < RECENT_CACHE_TTL_MS
      ? cachedRecentSnapshot
      : null;

  const [rows, setRows] = useState<ActivityDisplayRow[]>(() => initialCache?.rows ?? []);
  const [totalCount, setTotalCount] = useState(() => initialCache?.totalCount ?? 0);
  const [loading, setLoading] = useState(() => !initialCache);
  const [selected, setSelected] = useState<ActivityDisplayRow | null>(null);
  // Gunakan state ref permanen agar tidak ter-reset setiap render
  const [seqBox] = useState(() => ({ seq: 0, mounted: true }));

  useEffect(() => {
    seqBox.mounted = true;
    return () => {
      seqBox.mounted = false;
    };
  }, [seqBox]);

  const loadRecent = useCallback(async () => {
    const seq = ++seqBox.seq;

    if (!isSupabaseConfigured) {
      setRows([]);
      setTotalCount(0);
      setLoading(false);
      return;
    }

    const hasWarmData =
      cachedRecentSnapshot && cachedRecentSnapshot.key === cacheKey && cachedRecentSnapshot.rows.length > 0;
    if (!hasWarmData) {
      setLoading(true);
    }

    try {
      const client = supabase as unknown as {
        from: (table: string) => {
          select: (
            cols: string,
            opts?: { count?: 'exact' }
          ) => {
            limit: (n: number) => Promise<{
              data: Record<string, unknown>[] | null;
              count: number | null;
              error: unknown;
            }>;
            order: (
              col: string,
              opts: { ascending: boolean }
            ) => {
              limit: (n: number) => Promise<{
                data: Record<string, unknown>[] | null;
                count: number | null;
                error: unknown;
              }>;
            };
          };
        };
      };

      // Jalur cepat 1 round-trip: langsung ambil N baris terbaru memakai kolom waktu terdeteksi/default ('created_at')
      const timeCol = cachedLogSchema?.time || 'created_at';
      let latestRes = await client
        .from('log_aktivitas')
        .select('*', { count: 'exact' })
        .order(timeCol, { ascending: false })
        .limit(limit);

      // Jika kolom waktu ternyata bukan 'created_at', lakukan 1x fallback probe skema
      if (latestRes.error) {
        const probe = await client.from('log_aktivitas').select('*', { count: 'exact' }).limit(1);
        if (probe.error || !probe.data || probe.data.length === 0) {
          if (!seqBox.mounted || seq !== seqBox.seq) return;
          if (!isAdmin) {
            const fallback = await loadFallbackFromRecords(limit);
            if (!seqBox.mounted || seq !== seqBox.seq) return;
            setRows(fallback.rows);
            setTotalCount(fallback.totalCount);
            cachedRecentSnapshot = { key: cacheKey, rows: fallback.rows, totalCount: fallback.totalCount, fetchedAt: Date.now() };
            return;
          }
          setRows([]);
          setTotalCount(0);
          return;
        }
        cachedLogSchema = detectSchemaFromRow(probe.data[0]);
        latestRes = await client
          .from('log_aktivitas')
          .select('*', { count: 'exact' })
          .order(cachedLogSchema.time, { ascending: false })
          .limit(limit);
      }

      if (!seqBox.mounted || seq !== seqBox.seq) return;

      const rawRows = latestRes.data || [];
      if (rawRows.length === 0) {
        if (!isAdmin) {
          const fallback = await loadFallbackFromRecords(limit);
          if (!seqBox.mounted || seq !== seqBox.seq) return;
          setRows(fallback.rows);
          setTotalCount(fallback.totalCount);
          cachedRecentSnapshot = { key: cacheKey, rows: fallback.rows, totalCount: fallback.totalCount, fetchedAt: Date.now() };
          return;
        }
        setRows([]);
        setTotalCount(0);
        return;
      }

      const schema = cachedLogSchema ?? detectSchemaFromRow(rawRows[0]);
      cachedLogSchema = schema;
      const exactTotal = latestRes.count ?? rawRows.length;

      // Hanya tarik tabel profiles bila ada baris yang tidak memiliki kolom nama langsung
      const needsProfiles = rawRows.some(
        (r) => !(schema.name && r[schema.name]) && Boolean(schema.user && r[schema.user])
      );
      const profileMap = needsProfiles ? await getProfilesMapCached() : (cachedProfiles?.map ?? {});
      if (!seqBox.mounted || seq !== seqBox.seq) return;

      // Tampilkan tabel SEGERA (tanpa menunggu query ringkasan sidata_records)
      const initialRows = buildDisplayRows(rawRows, schema, profileMap, {});
      setRows(initialRows);
      setTotalCount(exactTotal);
      setLoading(false);
      cachedRecentSnapshot = { key: cacheKey, rows: initialRows, totalCount: exactTotal, fetchedAt: Date.now() };

      // Perkaya kolom DETAIL di latar belakang secara non-blocking
      if (schema.detail) {
        const ids = Array.from(
          new Set(
            rawRows
              .map((r) => parseDetail(r[schema.detail!]).recordId)
              .filter((v): v is string => Boolean(v))
          )
        ).slice(0, 20);
        if (ids.length > 0) {
          void supabase
            .from('sidata_records')
            .select('id, type, data')
            .in('id', ids)
            .then(({ data: recData }) => {
              if (!seqBox.mounted || seq !== seqBox.seq || !recData || recData.length === 0) return;
              const summaryMap: Record<string, string> = {};
              recData.forEach((r) => {
                try {
                  const raw = r.data;
                  const d = (
                    raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
                  ) as Record<string, unknown>;
                  const full = {
                    ...d,
                    id: r.id,
                    type: r.type || (typeof d.type === 'string' ? d.type : ''),
                  } as unknown as SidataRecord;
                  const s = getSummary(full);
                  summaryMap[r.id] = /^[-|\s]*$/.test(s) ? '' : s;
                } catch {
                  // ignore summary parse errors
                }
              });
              const enriched = buildDisplayRows(rawRows, schema, profileMap, summaryMap);
              setRows(enriched);
              cachedRecentSnapshot = { key: cacheKey, rows: enriched, totalCount: exactTotal, fetchedAt: Date.now() };
            });
        }
      }
    } catch {
      if (!seqBox.mounted || seq !== seqBox.seq) return;
      if (!isAdmin) {
        try {
          const fallback = await loadFallbackFromRecords(limit);
          if (!seqBox.mounted || seq !== seqBox.seq) return;
          setRows(fallback.rows);
          setTotalCount(fallback.totalCount);
          return;
        } catch {
          // ignore
        }
      }
      setRows([]);
      setTotalCount(0);
    } finally {
      if (seqBox.mounted && seq === seqBox.seq) {
        setLoading(false);
      }
    }
  }, [cacheKey, isAdmin, limit, seqBox]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent, refreshKey]);

  // Tampilkan "Lihat Semua →" HANYA jika total log melebihi 5 baris (limit default 5)
  const canShowViewAll = Boolean(onViewAll) && totalCount > limit;

  return (
    <section
      aria-label="Log Aktivitas Terbaru"
      className="bg-[#fdfbf7] dark:bg-card rounded-2xl border border-[#e5dfd2] dark:border-border/80 shadow-[0_1px_4px_rgba(12,35,24,0.04)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-[#ece6da] dark:border-border/80 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-[12.5px] font-extrabold uppercase tracking-[0.07em] text-[#1c2621] dark:text-foreground">
            LOG AKTIVITAS TERBARU
          </h2>
          {!loading && totalCount > 0 && (
            <span className="text-[11px] font-semibold text-[#66706b] dark:text-muted-foreground tabular-nums">
              · {totalCount.toLocaleString('id-ID')} aktivitas
            </span>
          )}
        </div>

        {canShowViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#155236] dark:text-emerald-400 hover:text-[#0c3924] dark:hover:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Table Body */}
      <div className="overflow-x-auto">
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2.5 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin text-primary" />
            <span>Memuat riwayat aktivitas terbaru…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <History className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm font-semibold text-foreground">Belum ada log aktivitas tercatat</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Aktivitas tambah, ubah, dan hapus data akan tampil otomatis di sini.
            </p>
          </div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-[#f6f2e9] dark:bg-muted/40 border-b border-[#ebe5d8] dark:border-border/80">
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground w-12">
                  NO
                </th>
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground whitespace-nowrap">
                  WAKTU
                </th>
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground whitespace-nowrap">
                  PENGGUNA
                </th>
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground whitespace-nowrap">
                  ROLE
                </th>
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground whitespace-nowrap">
                  AKSI
                </th>
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground whitespace-nowrap">
                  TABEL
                </th>
                <th className="text-left px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground">
                  DETAIL
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0ebe0] dark:divide-border/60">
              {rows.map((item, idx) => (
                <tr
                  key={item.key}
                  onClick={() => setSelected(item)}
                  title="Klik untuk melihat detail aktivitas"
                  className="hover:bg-[#f7f3ea]/80 dark:hover:bg-muted/30 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-2.5 text-[12px] text-[#69726c] dark:text-muted-foreground tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="px-4 py-2.5 text-[12.5px] text-[#4d5651] dark:text-muted-foreground whitespace-nowrap tabular-nums">
                    {item.timeText}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[#18221d] dark:text-foreground max-w-[160px] truncate">
                    {item.userName}
                  </td>
                  <td className="px-4 py-2.5 text-[12.5px] text-[#5e6862] dark:text-muted-foreground whitespace-nowrap">
                    {item.role}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-bold ${actionBadgeClass(item.actionRaw)}`}
                    >
                      {item.actionLabel}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[12.5px] text-[#303a35] dark:text-foreground/90 whitespace-nowrap">
                    {item.tableLabel}
                  </td>
                  <td
                    className="px-4 py-2.5 text-[12.5px] text-[#4e5853] dark:text-muted-foreground max-w-[280px] truncate"
                    title={item.detail}
                  >
                    {item.detail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal detail singkat saat baris diklik */}
      {selected && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-foreground/40 backdrop-blur-sm p-4 animate-fade-in"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Detail aktivitas"
        >
          <div
            className="bg-card rounded-2xl shadow-2xl border border-border max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/30">
              <h3 className="text-sm font-bold text-foreground">Detail Aktivitas</h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Tutup detail aktivitas"
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Waktu
                </span>
                <span className="text-foreground text-right tabular-nums">{selected.timeText}</span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Pengguna
                </span>
                <span className="text-foreground font-semibold text-right">{selected.userName}</span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Role
                </span>
                <span className="text-foreground text-right">{selected.role}</span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Aksi
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${actionBadgeClass(selected.actionRaw)}`}
                >
                  {selected.actionLabel}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Tabel
                </span>
                <span className="text-foreground text-right">{selected.tableLabel}</span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-border">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground shrink-0">
                  Detail
                </span>
                <span className="text-foreground text-right leading-relaxed">{selected.detail}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
