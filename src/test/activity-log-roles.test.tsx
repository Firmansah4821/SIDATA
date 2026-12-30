import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

type MockResponse = {
  data: Record<string, unknown>[] | null;
  count?: number | null;
  error: null | { message: string; code?: string };
};

const mockState = {
  logRows: [] as Record<string, unknown>[],
  logCount: 0,
  recordRows: [] as Record<string, unknown>[],
  recordCount: 0,
  deletedIds: [] as string[],
  deleteAllCalled: false,
};

vi.mock('@/integrations/supabase/client', () => {
  const from = (table: string) => {
    if (table === 'log_aktivitas') {
      return {
        select: (_cols: string, _opts?: { count?: 'exact' }) => ({
          limit: async (n: number): Promise<MockResponse> => ({
            data: mockState.logRows.slice(0, n),
            count: mockState.logCount,
            error: null,
          }),
          order: () => ({
            limit: async (n: number): Promise<MockResponse> => ({
              data: mockState.logRows.slice(0, n),
              count: mockState.logCount,
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: (_col: string, val: string) => ({
            select: async (): Promise<MockResponse> => {
              mockState.deletedIds.push(val);
              mockState.logRows = mockState.logRows.filter((r) => r.id !== val);
              mockState.logCount = Math.max(0, mockState.logCount - 1);
              return { data: [{ id: val }], error: null };
            },
          }),
          not: () => ({
            select: async (): Promise<MockResponse> => {
              mockState.deleteAllCalled = true;
              const removed = [...mockState.logRows];
              mockState.logRows = [];
              mockState.logCount = 0;
              return { data: removed, error: null };
            },
          }),
        }),
      };
    }

    if (table === 'profiles') {
      return {
        select: async (): Promise<MockResponse> => ({
          data: [{ user_id: 'u1', full_name: 'Admin Utama', username: 'admin' }],
          error: null,
        }),
      };
    }

    if (table === 'sidata_records') {
      return {
        select: (_cols: string, _opts?: { count?: 'exact' }) => ({
          in: async (): Promise<MockResponse> => ({ data: [], error: null }),
          order: () => ({
            limit: async (n: number): Promise<MockResponse> => ({
              data: mockState.recordRows.slice(0, n),
              count: mockState.recordCount,
              error: null,
            }),
          }),
        }),
      };
    }

    return {
      select: async (): Promise<MockResponse> => ({ data: [], error: null }),
    };
  };

  return {
    isSupabaseConfigured: true,
    supabase: { from },
  };
});

import RecentActivityCard from '@/components/sidata/RecentActivityCard';

function makeLogRow(index: number): Record<string, unknown> {
  return {
    id: `log-${index}`,
    created_at: `2026-12-30T10:0${index % 9}:00.000Z`,
    nama_user: index % 2 === 0 ? 'Operator Cepat' : 'Admin',
    role: index % 2 === 0 ? 'operator' : 'admin',
    aksi: index % 2 === 0 ? 'Tambah' : 'Hapus',
    tabel: 'sidata_records',
    detail: { record_type: 'buku_tamu', record_id: `rec-${index}` },
  };
}

describe('Log Aktivitas per Peran (Admin vs Operator) & Aturan Lihat Semua > 5', () => {
  beforeEach(() => {
    mockState.logRows = [];
    mockState.logCount = 0;
    mockState.recordRows = [];
    mockState.recordCount = 0;
    mockState.deletedIds = [];
    mockState.deleteAllCalled = false;
  });

  it('menyembunyikan tombol Lihat Semua bila jumlah log <= 5 baris', async () => {
    mockState.logRows = [1, 2, 3, 4, 5].map(makeLogRow);
    mockState.logCount = 5;

    render(<RecentActivityCard isAdmin={true} onViewAll={vi.fn()} limit={5} />);

    await waitFor(() => {
      expect(screen.getAllByRole('row').length).toBe(6); // 1 header + 5 rows
    });
    expect(screen.queryByRole('button', { name: /lihat semua/i })).not.toBeInTheDocument();
  });

  it('menampilkan tombol Lihat Semua bila jumlah log > 5 baris dan Admin bisa hapus per log serta hapus semua dengan konfirmasi', async () => {
    mockState.logRows = [1, 2, 3, 4, 5, 6, 7].map(makeLogRow);
    mockState.logCount = 7;
    const onViewAll = vi.fn();

    render(<RecentActivityCard isAdmin={true} onViewAll={onViewAll} limit={5} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /lihat semua/i })).toBeInTheDocument();
    });

    // Klik Lihat Semua
    fireEvent.click(screen.getByRole('button', { name: /lihat semua/i }));
    expect(onViewAll).toHaveBeenCalledTimes(1);

    // Admin memiliki kolom HAPUS, tombol hapus per baris, dan tombol Hapus Semua
    expect(screen.getByText('HAPUS')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hapus semua/i })).toBeInTheDocument();

    const perRowDeleteBtns = screen.getAllByTitle('Hapus baris log ini');
    expect(perRowDeleteBtns).toHaveLength(5);

    // Hapus per baris harus melalui modal konfirmasi
    fireEvent.click(perRowDeleteBtns[0]);
    expect(screen.getByText('Konfirmasi Hapus Log')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^ya, hapus$/i }));

    await waitFor(() => {
      expect(mockState.deletedIds).toContain('log-1');
    });

    // Hapus Semua harus melalui modal konfirmasi
    fireEvent.click(screen.getByRole('button', { name: /hapus semua/i }));
    expect(screen.getByText('Konfirmasi Hapus Semua Log')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^ya, hapus semua$/i }));

    await waitFor(() => {
      expect(mockState.deleteAllCalled).toBe(true);
    });
  });

  it('Operator dapat melihat log aktivitas (termasuk fallback sidata_records) TANPA tombol Hapus Semua maupun hapus per baris', async () => {
    // Simulasikan RLS log_aktivitas belum dibuka untuk Operator (0 rows) -> otomatis baca fallback sidata_records
    mockState.logRows = [];
    mockState.logCount = 0;
    mockState.recordRows = [1, 2, 3, 4, 5, 6].map((i) => ({
      id: `rec-${i}`,
      type: 'buku_tamu',
      submitted_at: `2026-12-30T11:0${i}:00.000Z`,
      created_at: `2026-12-30T11:0${i}:00.000Z`,
      data: { operator: 'Operator Cepat', nama_tamu: `Tamu ${i}`, instansi: 'Kabupaten Bima' },
    }));
    mockState.recordCount = 6;

    const onViewAll = vi.fn();
    render(<RecentActivityCard isAdmin={false} onViewAll={onViewAll} limit={5} />);

    await waitFor(() => {
      expect(screen.getAllByText('Operator Cepat').length).toBe(5);
    });

    // Total 6 > 5 -> Lihat Semua tampil di Operator
    const lihatSemuaBtn = screen.getByRole('button', { name: /lihat semua/i });
    expect(lihatSemuaBtn).toBeInTheDocument();
    fireEvent.click(lihatSemuaBtn);
    expect(onViewAll).toHaveBeenCalledTimes(1);

    // Operator TIDAK boleh melihat tombol Hapus Semua atau kolom/tombol Hapus per baris
    expect(screen.queryByRole('button', { name: /hapus semua/i })).not.toBeInTheDocument();
    expect(screen.queryByTitle('Hapus baris log ini')).not.toBeInTheDocument();
    expect(screen.queryByText('HAPUS')).not.toBeInTheDocument();
  });
});
