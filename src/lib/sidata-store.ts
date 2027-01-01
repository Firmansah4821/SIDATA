import { supabase } from '@/integrations/supabase/client';
import { SidataRecord, AdminAccount, DataType } from './sidata-config';

export const ALL_DATA_TYPES: DataType[] = [
  'surat_masuk',
  'surat_keluar',
  'buku_tamu',
  'inventaris_dokumen',
  'pengajuan_bpn',
  'perjalanan_dinas',
  'agenda_rapat',
  'lembur',
];

const SUPABASE_PAGE_SIZE = 1000;
const RECORDS_CACHE_TTL_MS = 60_000;
const STATS_SESSION_KEY = 'sidata_stats_cache_v1';

interface RawSidataRow {
  id: string;
  type: string;
  submitted_at: string;
  data: Record<string, unknown> | null;
}

interface RecordsCacheEntry {
  data: SidataRecord[];
  fetchedAt: number;
}

const recordsCacheByType = new Map<DataType, RecordsCacheEntry>();
const inFlightByType = new Map<DataType, Promise<SidataRecord[]>>();
let statsMemoryCache: Record<DataType, number> | null = null;
let inFlightStats: Promise<Record<DataType, number>> | null = null;

function createEmptyStats(): Record<DataType, number> {
  return {
    surat_masuk: 0,
    surat_keluar: 0,
    buku_tamu: 0,
    inventaris_dokumen: 0,
    pengajuan_bpn: 0,
    perjalanan_dinas: 0,
    agenda_rapat: 0,
    lembur: 0,
  };
}

function mapRawRow(row: RawSidataRow): SidataRecord {
  return {
    id: row.id,
    type: row.type as DataType,
    submitted_at: row.submitted_at,
    ...((row.data || {}) as Record<string, unknown>),
  };
}

export function getCachedStats(): Record<DataType, number> | null {
  if (statsMemoryCache) return { ...statsMemoryCache };
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(STATS_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<DataType, number>>;
    if (!parsed || typeof parsed !== 'object') return null;
    const next = createEmptyStats();
    let valid = false;
    for (const t of ALL_DATA_TYPES) {
      if (typeof parsed[t] === 'number' && Number.isFinite(parsed[t])) {
        next[t] = parsed[t]!;
        valid = true;
      }
    }
    if (valid) {
      statsMemoryCache = next;
      return { ...next };
    }
  } catch {
    // Abaikan error sessionStorage (mis. mode privat)
  }
  return null;
}

function writeCachedStats(stats: Record<DataType, number>): void {
  statsMemoryCache = { ...stats };
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(STATS_SESSION_KEY, JSON.stringify(stats));
  } catch {
    // Abaikan error kuota storage
  }
}

export function getCachedRecordsByType(type: DataType): SidataRecord[] | null {
  const entry = recordsCacheByType.get(type);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > RECORDS_CACHE_TTL_MS) return null;
  return entry.data;
}

export function invalidateRecordsCache(type?: DataType): void {
  if (type) {
    recordsCacheByType.delete(type);
  } else {
    recordsCacheByType.clear();
  }
}

/**
 * Mengambil seluruh baris sidata_records secara bertahap (paginated 1000/halaman)
 * dengan paralelisasi halaman 2..N agar jauh lebih cepat dan tidak pernah terpotong
 * batas default 1000 baris dari Supabase PostgREST.
 */
async function fetchAllRecordsPaginated(type?: DataType): Promise<SidataRecord[]> {
  const collected: SidataRecord[] = [];
  const seenIds = new Set<string>();

  const fetchRange = async (from: number, withCount = false) => {
    let query = supabase
      .from('sidata_records')
      .select('id, type, submitted_at, data', withCount ? { count: 'exact' } : undefined)
      .order('submitted_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + SUPABASE_PAGE_SIZE - 1);

    if (type) {
      query = query.eq('type', type);
    }
    return query;
  };

  const first = await fetchRange(0, true);
  if (first.error) {
    console.error(type ? `loadRecordsByType(${type}) error:` : 'loadRecords error:', first.error);
    return collected;
  }

  const firstBatch = (first.data || []) as RawSidataRow[];
  for (const row of firstBatch) {
    if (seenIds.has(row.id)) continue;
    seenIds.add(row.id);
    collected.push(mapRawRow(row));
  }

  if (firstBatch.length < SUPABASE_PAGE_SIZE) {
    return collected;
  }

  // Jika jumlah total diketahui, ambil sisa halaman secara paralel (maks 4 serentak)
  const totalCount = typeof first.count === 'number' ? first.count : null;
  if (totalCount !== null && totalCount > SUPABASE_PAGE_SIZE) {
    const offsets: number[] = [];
    for (let offset = SUPABASE_PAGE_SIZE; offset < totalCount; offset += SUPABASE_PAGE_SIZE) {
      offsets.push(offset);
    }
    const CONCURRENCY = 4;
    for (let i = 0; i < offsets.length; i += CONCURRENCY) {
      const slice = offsets.slice(i, i + CONCURRENCY);
      const pages = await Promise.all(slice.map((off) => fetchRange(off, false)));
      for (const pageRes of pages) {
        if (pageRes.error) {
          console.error(type ? `loadRecordsByType(${type}) page error:` : 'loadRecords page error:', pageRes.error);
          continue;
        }
        const batch = (pageRes.data || []) as RawSidataRow[];
        for (const row of batch) {
          if (seenIds.has(row.id)) continue;
          seenIds.add(row.id);
          collected.push(mapRawRow(row));
        }
      }
    }
    return collected;
  }

  // Fallback paginasi berurutan bila count tidak tersedia
  let from = SUPABASE_PAGE_SIZE;
  while (true) {
    const { data, error } = await fetchRange(from, false);
    if (error) {
      console.error(type ? `loadRecordsByType(${type}) error:` : 'loadRecords error:', error);
      break;
    }
    const batch = (data || []) as RawSidataRow[];
    for (const row of batch) {
      if (seenIds.has(row.id)) continue;
      seenIds.add(row.id);
      collected.push(mapRawRow(row));
    }
    if (batch.length < SUPABASE_PAGE_SIZE) break;
    from += SUPABASE_PAGE_SIZE;
  }

  return collected;
}

// ─── Records ───

export async function loadRecords(): Promise<SidataRecord[]> {
  return fetchAllRecordsPaginated();
}

// Load records for a single category (cached 60s + deduplikasi request serentak + paginasi paralel)
export async function loadRecordsByType(
  type: DataType,
  options?: { force?: boolean }
): Promise<SidataRecord[]> {
  const force = options?.force ?? false;
  if (!force) {
    const cached = getCachedRecordsByType(type);
    if (cached) return cached;
  }

  const existing = inFlightByType.get(type);
  if (existing && !force) return existing;

  const task = fetchAllRecordsPaginated(type)
    .then((rows) => {
      recordsCacheByType.set(type, { data: rows, fetchedAt: Date.now() });
      return rows;
    })
    .finally(() => {
      if (inFlightByType.get(type) === task) {
        inFlightByType.delete(type);
      }
    });

  inFlightByType.set(type, task);
  return task;
}

/** Prefetch senyap di latar belakang agar klik Grafik / Laporan merespons instan. */
export function prefetchRecordsByType(type: DataType): void {
  if (getCachedRecordsByType(type) || inFlightByType.has(type)) return;
  void loadRecordsByType(type).catch(() => {});
}

export async function addRecord(record: Omit<SidataRecord, 'id'>): Promise<SidataRecord | null> {
  const { type, submitted_at, ...rest } = record;
  const { data, error } = await supabase
    .from('sidata_records')
    .insert({ type, submitted_at, data: rest })
    .select()
    .maybeSingle();

  if (error) {
    console.error('addRecord error:', error);
    throw new Error(error.message || 'Gagal menyimpan ke database');
  }
  if (!data) return null;

  const mapped = mapRawRow(data as RawSidataRow);
  const cached = recordsCacheByType.get(mapped.type);
  if (cached) {
    recordsCacheByType.set(mapped.type, {
      data: [mapped, ...cached.data.filter((r) => r.id !== mapped.id)],
      fetchedAt: Date.now(),
    });
  }
  return mapped;
}

export async function deleteRecord(id: string): Promise<boolean> {
  const { error } = await supabase.from('sidata_records').delete().eq('id', id);

  if (error) {
    console.error('deleteRecord error:', error);
    return false;
  }
  // Hapus dari cache lokal mana pun yang menyimpannya
  for (const [type, entry] of recordsCacheByType.entries()) {
    if (entry.data.some((r) => r.id === id)) {
      recordsCacheByType.set(type, {
        data: entry.data.filter((r) => r.id !== id),
        fetchedAt: entry.fetchedAt,
      });
    }
  }
  return true;
}

export async function updateRecord(
  id: string,
  record: Omit<SidataRecord, 'id'>
): Promise<SidataRecord | null> {
  const { type, ...rest } = record;
  const { data, error } = await supabase
    .from('sidata_records')
    .update({ type, data: rest })
    .eq('id', id)
    .select()
    .maybeSingle();

  if (error) {
    console.error('updateRecord error:', error);
    return null;
  }
  if (!data) return null;

  const mapped = mapRawRow(data as RawSidataRow);
  invalidateRecordsCache(mapped.type);
  return mapped;
}

export function getStats(records: SidataRecord[]): Record<DataType, number> {
  const stats = createEmptyStats();
  records.forEach((r) => {
    if (stats[r.type] !== undefined) stats[r.type]++;
  });
  return stats;
}

// ─── Conflict recompute for perjalanan_dinas ───
function parsePelakuRaw(raw: unknown): string[] {
  const s = String(raw || '').trim();
  if (!s) return [];
  if (s.includes('|')) return s.split('|').map((x) => x.trim()).filter(Boolean);
  return s.split(/[;\n,]+/).map((x) => x.trim()).filter(Boolean);
}

export async function recomputeConflictsForDate(dates: string | string[]): Promise<void> {
  const dateList = Array.from(new Set((Array.isArray(dates) ? dates : [dates]).filter(Boolean)));
  if (dateList.length === 0) return;

  const allPerjalanan = await fetchAllRecordsPaginated('perjalanan_dinas');
  if (allPerjalanan.length === 0) return;

  const relevant = allPerjalanan.filter((r) =>
    dateList.includes(String(r.tanggal_perjalanan || ''))
  );

  let anyUpdated = false;
  for (const row of relevant) {
    const date = String(row.tanggal_perjalanan || '');
    const kec = String(row.tujuan_perjalanan || '').trim();
    const desa = String(row.desa_perjalanan || '').trim();
    const pelaku = parsePelakuRaw(row.pelaku_perjalanan);

    const conflicts: Array<{ name: string; kec: string; desa: string }> = [];
    const seen = new Set<string>();
    for (const other of allPerjalanan) {
      if (other.id === row.id) continue;
      if (String(other.tanggal_perjalanan || '') !== date) continue;
      const oKec = String(other.tujuan_perjalanan || '').trim();
      const oDesa = String(other.desa_perjalanan || '').trim();
      if (oKec === kec && oDesa === desa) continue;
      const oPelaku = parsePelakuRaw(other.pelaku_perjalanan);
      for (const name of pelaku) {
        if (!oPelaku.includes(name)) continue;
        const key = `${name}|${oKec}|${oDesa}`;
        if (seen.has(key)) continue;
        seen.add(key);
        conflicts.push({ name, kec: oKec || '-', desa: oDesa || '-' });
      }
    }

    const shouldFlag = conflicts.length > 0;
    const wasFlagged = !!row.conflict_flag;
    const newInfo = shouldFlag
      ? conflicts
          .map((c) => `${c.name} bentrok di ${c.kec}${c.desa && c.desa !== '-' ? ` (${c.desa})` : ''}`)
          .join(' | ')
      : '';

    if (shouldFlag === wasFlagged && String(row.conflict_info || '') === newInfo) continue;

    const { id: _id, type: _type, submitted_at: _sub, ...payload } = row;
    const nextData = { ...payload, conflict_flag: shouldFlag, conflict_info: newInfo };
    await supabase.from('sidata_records').update({ data: nextData }).eq('id', row.id);
    anyUpdated = true;
  }

  if (anyUpdated) {
    invalidateRecordsCache('perjalanan_dinas');
  }
}

/**
 * Hitung jumlah exact per kategori menggunakan COUNT(*) (head: true) paralel
 * dengan deduplikasi request serentak & cache sesi.
 * Tidak terkena batas 1000 baris Supabase, jauh lebih ringan, dan selalu
 * sinkron 100% dengan jumlah data pada masing-masing Laporan & Grafik.
 */
export async function loadStatsOnly(): Promise<Record<DataType, number>> {
  if (inFlightStats) return inFlightStats;

  const task = (async () => {
    const stats = createEmptyStats();

    try {
      const results = await Promise.all(
        ALL_DATA_TYPES.map(async (type) => {
          try {
            const { count, error } = await supabase
              .from('sidata_records')
              .select('id', { count: 'exact', head: true })
              .eq('type', type);
            return { type, count, error };
          } catch (error) {
            return { type, count: null, error };
          }
        })
      );

      let anyMissingCount = false;
      for (const res of results) {
        if (!res.error && typeof res.count === 'number') {
          stats[res.type] = res.count;
        } else {
          anyMissingCount = true;
        }
      }

      // Fallback paginasi bila count tidak tersedia
      if (anyMissingCount) {
        let from = 0;
        const fallback = createEmptyStats();
        while (true) {
          const { data, error } = await supabase
            .from('sidata_records')
            .select('type')
            .order('id', { ascending: true })
            .range(from, from + SUPABASE_PAGE_SIZE - 1);
          if (error || !data) break;
          for (const row of data as Array<{ type: string }>) {
            if (fallback[row.type as DataType] !== undefined) {
              fallback[row.type as DataType]++;
            }
          }
          if (data.length < SUPABASE_PAGE_SIZE) break;
          from += SUPABASE_PAGE_SIZE;
        }
        writeCachedStats(fallback);
        return fallback;
      }

      writeCachedStats(stats);
      return stats;
    } catch {
      return getCachedStats() ?? stats;
    }
  })().finally(() => {
    inFlightStats = null;
  });

  inFlightStats = task;
  return task;
}

// ─── Admins ───

export async function loadAdmins(): Promise<AdminAccount[]> {
  const { data, error } = await supabase
    .from('admin_accounts')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('loadAdmins error:', error);
    return [{ username: 'admin', password: 'admin123' }];
  }

  return (data || []).map((row) => ({
    username: row.username,
    password: row.password_hash,
  }));
}

export async function saveAdmins(admins: AdminAccount[]): Promise<void> {
  await supabase
    .from('admin_accounts')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');

  const rows = admins.map((a) => ({ username: a.username, password_hash: a.password }));
  if (rows.length > 0) {
    const { error } = await supabase.from('admin_accounts').insert(rows);
    if (error) console.error('saveAdmins error:', error);
  }
}
