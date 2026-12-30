import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminTable from '@/components/sidata/AdminTable';
import Sidebar from '@/components/sidata/Sidebar';
import AuthPage from '@/pages/Auth';
import IdentitasAplikasiTab from '@/components/sidata/IdentitasAplikasiTab';
import {
  DEFAULT_APP_IDENTITY,
  IDENTITY_STORAGE_KEY,
  saveAppIdentity,
  resetAppIdentity,
} from '@/lib/app-identity';
import type { SidataRecord } from '@/lib/sidata-config';

describe('SIDATA Dashboard & App Identity Updates', () => {
  beforeEach(() => {
    localStorage.removeItem(IDENTITY_STORAGE_KEY);
  });

  it('menyimpan dan menerapkan Identitas Aplikasi secara dinamis ke Sidebar dan halaman Login', async () => {
    await saveAppIdentity({
      appName: 'SIDATA BIMA',
      appSubtitle: 'Portal Arsip Pertanahan Digital',
      institutionShort: 'BPN KABUPATEN BIMA',
      institutionFull: 'Kantor Pertanahan Bima Baru',
      loginTitle: 'Masuk Portal',
    });

    const { unmount } = render(
      <Sidebar
        visible={true}
        isAdmin={true}
        activeView="admin-dashboard"
        submenuOpen={false}
        laporanSubmenuOpen={false}
        onToggleSubmenu={vi.fn()}
        onToggleLaporanSubmenu={vi.fn()}
        onDashboard={vi.fn()}
        onSelectType={vi.fn()}
        onSelectLaporanType={vi.fn()}
        onAdminDashboard={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByText('SIDATA BIMA')).toBeInTheDocument();
    expect(screen.getByText('Portal Arsip Pertanahan Digital')).toBeInTheDocument();
    expect(screen.getByText('KELUAR')).toBeInTheDocument();
    unmount();

    render(<AuthPage onSignIn={vi.fn().mockResolvedValue(null)} />);
    expect(screen.getByText('SIDATA BIMA')).toBeInTheDocument();
    expect(screen.getByText('Masuk Portal')).toBeInTheDocument();
    expect(screen.getAllByText('Kantor Pertanahan Bima Baru').length).toBeGreaterThanOrEqual(1);

    await resetAppIdentity();
  });

  it('submenu Laporan tertutup secara default pada Sidebar saat laporanSubmenuOpen=false', () => {
    const onToggleLaporan = vi.fn();
    render(
      <Sidebar
        visible={true}
        isAdmin={true}
        activeView="admin-dashboard"
        submenuOpen={false}
        laporanSubmenuOpen={false}
        onToggleSubmenu={vi.fn()}
        onToggleLaporanSubmenu={onToggleLaporan}
        onDashboard={vi.fn()}
        onSelectType={vi.fn()}
        onSelectLaporanType={vi.fn()}
        onAdminDashboard={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    const laporanBtn = screen.getByRole('button', { name: /laporan/i });
    expect(laporanBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Surat Masuk' })).not.toBeInTheDocument();

    fireEvent.click(laporanBtn);
    expect(onToggleLaporan).toHaveBeenCalledTimes(1);
  });

  it('menampilkan tombol Cetak proporsional sejajar dengan Search dan Eksport di AdminTable', () => {
    const sampleRecords: SidataRecord[] = [
      {
        id: 'rec-print-1',
        type: 'surat_masuk',
        submitted_at: '2026-12-30T08:00:00.000Z',
        nomor_buku: '226',
        asal_surat: 'Abdul Salam',
        nomor_surat: '001/SM/2026',
        tanggal_surat: '2026-12-21',
        perihal: 'Permohonan Penetapan Status Tanah',
        jenis_surat: 'Disposisi',
        tanggal_terima: '2026-12-22',
        tanggapan_kabid: 'Disposisi',
        operator: 'Mita',
      },
    ];

    render(
      <AdminTable
        records={sampleRecords}
        activeType="surat_masuk"
        onViewDetail={vi.fn()}
        onExport={vi.fn()}
        onExportAllByType={vi.fn()}
        onExportAllExcelByType={vi.fn()}
        onDelete={vi.fn()}
        onEdit={vi.fn()}
      />
    );

    expect(screen.getByPlaceholderText(/cari surat masuk/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^cetak$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /eksport/i })).toBeInTheDocument();
  });

  it('tab Identitas Aplikasi dapat menyimpan perubahan dan reset ke default', async () => {
    render(<IdentitasAplikasiTab />);

    const appNameInput = screen.getByLabelText(/nama aplikasi/i) as HTMLInputElement;
    expect(appNameInput.value).toBe(DEFAULT_APP_IDENTITY.appName);

    fireEvent.change(appNameInput, { target: { value: 'SIDATA TEST' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan identitas/i }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
      expect(stored.appName).toBe('SIDATA TEST');
    });

    fireEvent.click(screen.getByRole('button', { name: /reset ke default/i }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
      expect(stored.appName).toBe(DEFAULT_APP_IDENTITY.appName);
    });
  });
});
