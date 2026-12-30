import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, History, Loader2, Trash2, X } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import {
  typeLabels,
  formFields,
  getSummary,
  type DataType,
  type SidataRecord,
} from '@/lib/sidata-config';
import { LOG_RLS_UPDATE_SQL } from '@/lib/log-aktivitas-setup';
import { ConfirmActionModal } from './Modals';
import { showSidataToast } from './Toast';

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

export default function RecentActivityCard({
  isAdmin = false,
  onViewAll,
  refreshKey = 0,
  limit = 5,
}: RecentActivityCardProps) {
  const [rows, setRows] = useState<ActivityDisplayRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [idColumn, setIdColumn] = useState<string | null>('id');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ActivityDisplayRow | null>(null);

  // Admin-only delete state
  const [deleteOneTarget, setDeleteOneTarget] = useState<ActivityDisplayRow | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [rlsHelpOpen, setRlsHelpOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const loadRecent = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setRows([]);
      setTotalCount(0);
      setLoading(false);
      return;
    }

    setLoading(true);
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

      const probe = await client.from('log_aktivitas').select('*', { count: 'exact' }).limit(1);
      if (probe.error || !probe.data || probe.data.length === 0) {
        // Jika Operator belum diizinkan RLS membaca log_aktivitas, tampilkan aktivitas terbaru dari sidata_records
        if (!isAdmin) {
          const fallback = await loadFallbackFromRecords(limit);
          setRows(fallback.rows);
          setTotalCount(fallback.totalCount);
          setIdColumn(null);
          return;
        }
        setRows([]);
        setTotalCount(0);
        return;
      }

      const cols = Object.keys(probe.data[0]);
      const schema: LogSchema = {
        id: pick(cols, ['id']),
        time: pick(cols, ['created_at', 'waktu', 'timestamp', 'tanggal']) || cols[0],
        user: pick(cols, ['user_id', 'pengguna_id']),
        name: pick(cols, ['nama_user', 'user_name', 'nama_pengguna', 'full_name']),
        role: pick(cols, ['role', 'peran', 'jabatan']),
        action: pick(cols, ['aksi', 'action', 'aktivitas']),
        table: pick(cols, ['tabel', 'table', 'target_table', 'modul']),
        detail: pick(cols, ['detail', 'details', 'keterangan', 'deskripsi']),
      };
      setIdColumn(schema.id);

      const [latestRes, profRes] = await Promise.all([
        client
          .from('log_aktivitas')
          .select('*', { count: 'exact' })
          .order(schema.time, { ascending: false })
          .limit(limit),
        supabase.from('profiles').select('user_id, full_name, username'),
      ]);

      const rawRows = latestRes.data || [];
      const exactTotal = latestRes.count ?? probe.count ?? rawRows.length;
      const profileMap: Record<string, string> = {};
      (profRes.data || []).forEach((p) => {
        if (p?.user_id) {
          profileMap[p.user_id] = p.full_name || p.username || p.user_id;
        }
      });

      const summaryMap: Record<string, string> = {};
      if (schema.detail && rawRows.length > 0) {
        const ids = Array.from(
          new Set(
            rawRows
              .map((r) => parseDetail(r[schema.detail!]).recordId)
              .filter((v): v is string => Boolean(v))
          )
        ).slice(0, 20);
        if (ids.length > 0) {
          const { data: recData } = await supabase
            .from('sidata_records')
            .select('id, type, data')
            .in('id', ids);
          (recData || []).forEach((r) => {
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
        }
      }

      const mapped: ActivityDisplayRow[] = rawRows.map((row, idx) => {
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

      setRows(mapped);
      setTotalCount(exactTotal);
    } catch {
      if (!isAdmin) {
        try {
          const fallback = await loadFallbackFromRecords(limit);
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
      setLoading(false);
    }
  }, [isAdmin, limit]);

  useEffect(() => {
    void loadRecent();
  }, [loadRecent, refreshKey]);

  const handleDeleteOne = async () => {
    if (!isAdmin || !deleteOneTarget?.rawId || !idColumn) return;
    setDeleting(true);
    try {
      const client = supabase as unknown as {
        from: (table: string) => {
          delete: () => {
            eq: (
              col: string,
              val: string
            ) => {
              select: (
                cols: string
              ) => Promise<{ data: Record<string, unknown>[] | null; error: { message?: string } | null }>;
            };
          };
        };
      };
      const res = await client
        .from('log_aktivitas')
        .delete()
        .eq(idColumn, deleteOneTarget.rawId)
        .select(idColumn);

      if (res.error || !res.data || res.data.length === 0) {
        setDeleteOneTarget(null);
        setRlsHelpOpen(true);
        showSidataToast('Izin hapus log belum aktif di database. Jalankan SQL kebijakan RLS.', 'error');
        return;
      }

      setDeleteOneTarget(null);
      showSidataToast('Log aktivitas berhasil dihapus', 'success');
      await loadRecent();
    } catch {
      setDeleteOneTarget(null);
      setRlsHelpOpen(true);
      showSidataToast('Gagal menghapus log aktivitas', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAll = async () => {
    if (!isAdmin || !idColumn) return;
    setDeleting(true);
    try {
      const client = supabase as unknown as {
        from: (table: string) => {
          delete: () => {
            not: (
              col: string,
              op: string,
              val: null
            ) => {
              select: (
                cols: string
              ) => Promise<{ data: Record<string, unknown>[] | null; error: { message?: string } | null }>;
            };
          };
        };
      };
      const res = await client
        .from('log_aktivitas')
        .delete()
        .not(idColumn, 'is', null)
        .select(idColumn);

      if (res.error || !res.data || res.data.length === 0) {
        setDeleteAllOpen(false);
        setRlsHelpOpen(true);
        showSidataToast('Izin hapus semua log belum aktif di database. Jalankan SQL kebijakan RLS.', 'error');
        return;
      }

      setDeleteAllOpen(false);
      showSidataToast(`Semua log aktivitas (${res.data.length} baris) berhasil dihapus`, 'success');
      await loadRecent();
    } catch {
      setDeleteAllOpen(false);
      setRlsHelpOpen(true);
      showSidataToast('Gagal menghapus semua log aktivitas', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const copyRlsSql = async () => {
    try {
      await navigator.clipboard.writeText(LOG_RLS_UPDATE_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
      showSidataToast('SQL kebijakan RLS berhasil disalin', 'success');
    } catch {
      showSidataToast('Gagal menyalin SQL otomatis, silakan salin manual dari kotak teks', 'info');
    }
  };

  // Tampilkan "Lihat Semua →" HANYA jika total log melebihi 5 baris (limit default 5)
  const canShowViewAll = Boolean(onViewAll) && totalCount > limit;
  const canAdminDelete =
    isAdmin && Boolean(idColumn) && rows.some((r) => r.source === 'log_aktivitas' && r.rawId);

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

        <div className="flex items-center gap-2.5 shrink-0">
          {canAdminDelete && (
            <button
              type="button"
              onClick={() => setDeleteAllOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-[#fdecec]/80 dark:bg-rose-500/10 text-[#c83232] dark:text-rose-400 hover:bg-[#fbdada] dark:hover:bg-rose-500/20 text-[11.5px] font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Semua</span>
            </button>
          )}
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
                {isAdmin && (
                  <th className="text-center px-3 py-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6d746f] dark:text-muted-foreground w-16">
                    HAPUS
                  </th>
                )}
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
                  {isAdmin && (
                    <td
                      className="px-3 py-2 text-center"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.rawId ? (
                        <button
                          type="button"
                          onClick={() => setDeleteOneTarget(item)}
                          title="Hapus baris log ini"
                          aria-label={`Hapus log ${item.detail}`}
                          className="p-1.5 rounded-lg text-[#c83232] dark:text-rose-400 hover:bg-[#fdecec] dark:hover:bg-rose-500/15 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </td>
                  )}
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

      {/* Konfirmasi Hapus Per Log (Admin) */}
      <ConfirmActionModal
        open={!!deleteOneTarget}
        onClose={() => setDeleteOneTarget(null)}
        onConfirm={() => void handleDeleteOne()}
        title="Konfirmasi Hapus Log"
        description={`Apakah Anda yakin ingin menghapus log "${deleteOneTarget?.detail || 'aktivitas ini'}"? Data surat/arsip utama tidak akan terhapus.`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        variant="danger"
        loading={deleting}
        icon={<Trash2 className="w-6 h-6" />}
      />

      {/* Konfirmasi Hapus Semua Log (Admin) */}
      <ConfirmActionModal
        open={deleteAllOpen}
        onClose={() => setDeleteAllOpen(false)}
        onConfirm={() => void handleDeleteAll()}
        title="Konfirmasi Hapus Semua Log"
        description={`Apakah Anda yakin ingin menghapus SELURUH riwayat log aktivitas (${totalCount.toLocaleString('id-ID')} baris)? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Ya, Hapus Semua"
        cancelLabel="Batal"
        variant="danger"
        loading={deleting}
        icon={<Trash2 className="w-6 h-6" />}
      />

      {/* Panduan cepat SQL RLS bila kebijakan DELETE belum dijalankan di Supabase */}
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
                  {copiedSql ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSql ? 'Tersalin!' : 'Salin SQL Kebijakan RLS'}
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
    </section>
  );
}
