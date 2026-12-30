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

interface RawSidataRow {
  id: string;
  type: string;
  submitted_at: string;
  data: Record<string, unknown> | null;
}

function mapRawRow(row: RawSidataRow): SidataRecord {
  return {
    id: row.id,
    type: row.type as DataType,
    submitted_at: row.submitted_at,
    ...((row.data || {}) as Record<string, unknown>),
  };
}

/**
 * Mengambil seluruh baris sidata_records secara bertahap (paginated 1000/halaman)
 * agar tidak pernah terpotong batas default 1000 baris dari Supabase PostgREST.
 */
async function fetchAllRecordsPaginated(type?: DataType): Promise<SidataRecord[]> {
  const collected: SidataRecord[] = [];
  const seenIds = new Set<string>();
  let from = 0;

  while (true) {
    let query = supabase
      .from('sidata_records')
      .select('id, type, submitted_at, data')
      .order('submitted_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + SUPABASE_PAGE_SIZE - 1);

    if (type) {
      query = query.eq('type', type);
    }

    const { data, error } = await query;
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

// Load records for a single category (paginated — tidak pernah terpotong 1000 baris)
export async function loadRecordsByType(type: DataType): Promise<SidataRecord[]> {
  return fetchAllRecordsPaginated(type);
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

  return mapRawRow(data as RawSidataRow);
}

export async function deleteRecord(id: string): Promise<boolean> {
  const { error } = await supabase.from('sidata_records').delete().eq('id', id);

  if (error) {
    console.error('deleteRecord error:', error);
    return false;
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

  return mapRawRow(data as RawSidataRow);
}

export function getStats(records: SidataRecord[]): Record<DataType, number> {
  const stats: Record<DataType, number> = {
    surat_masuk: 0,
    surat_keluar: 0,
    buku_tamu: 0,
    inventaris_dokumen: 0,
    pengajuan_bpn: 0,
    perjalanan_dinas: 0,
    agenda_rapat: 0,
    lembur: 0,
  };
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
  }
}

/**
 * Hitung jumlah exact per kategori menggunakan COUNT(*) (head: true) paralel.
 * Tidak terkena batas 1000 baris Supabase, jauh lebih ringan, dan selalu
 * sinkron 100% dengan jumlah data pada masing-masing Laporan & Grafik.
 */
export async function loadStatsOnly(): Promise<Record<DataType, number>> {
  const stats: Record<DataType, number> = {
    surat_masuk: 0,
    surat_keluar: 0,
    buku_tamu: 0,
    inventaris_dokumen: 0,
    pengajuan_bpn: 0,
    perjalanan_dinas: 0,
    agenda_rapat: 0,
    lembur: 0,
  };

  const results = await Promise.all(
    ALL_DATA_TYPES.map(async (type) => {
      const { count, error } = await supabase
        .from('sidata_records')
        .select('id', { count: 'exact', head: true })
        .eq('type', type);
      return { type, count, error };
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
    const fallback: Record<DataType, number> = {
      surat_masuk: 0,
      surat_keluar: 0,
      buku_tamu: 0,
      inventaris_dokumen: 0,
      pengajuan_bpn: 0,
      perjalanan_dinas: 0,
      agenda_rapat: 0,
      lembur: 0,
    };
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
    return fallback;
  }

  return stats;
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
