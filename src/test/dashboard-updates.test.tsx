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
import { buildClickableFileLinksHtml, buildReportBodyHtml } from '@/lib/print-report';
import { buildPdfColumns } from '@/lib/pdf-export';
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

  it('tombol ON/OFF di Identitas Aplikasi menampilkan atau menyembunyikan tombol Masuk Cepat (Operator)', async () => {
    const { unmount } = render(<IdentitasAplikasiTab />);

    // Klik OFF -> tombol Masuk Cepat (Operator) harus hilang di halaman Login
    fireEvent.click(screen.getByRole('button', { name: 'OFF' }));
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
      expect(stored.quickOperatorEnabled).toBe(false);
    });
    unmount();

    const { unmount: unmountAuthOff } = render(<AuthPage onSignIn={vi.fn().mockResolvedValue(null)} />);
    expect(screen.queryByRole('button', { name: /Masuk Cepat \(Operator\)/i })).not.toBeInTheDocument();
    unmountAuthOff();

    // Klik ON dengan kredensial khusus -> tombol tampil & memakai kredensial yang diatur
    await saveAppIdentity({
      quickOperatorEnabled: true,
      quickOperatorUsername: 'mita_op',
      quickOperatorPassword: 'password_mita',
    });

    const onSignIn = vi.fn().mockResolvedValue(null);
    render(<AuthPage onSignIn={onSignIn} />);
    const quickBtn = screen.getByRole('button', { name: /Masuk Cepat \(Operator\)/i });
    expect(quickBtn).toBeInTheDocument();
    fireEvent.click(quickBtn);
    await waitFor(() => expect(onSignIn).toHaveBeenCalledWith('mita_op', 'password_mita'));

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

  it('output HTML gabungan Cetak & PDF merender link klikable untuk file JPG, PNG, dan PDF', () => {
    const files = [
      'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170000_lampiran.jpg',
      'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170001_scan.png',
      'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170002_surat.pdf',
    ];
    const linksHtml = buildClickableFileLinksHtml(files);
    expect(linksHtml).toContain('href="https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170000_lampiran.jpg"');
    expect(linksHtml).toContain('lampiran.jpg');
    expect(linksHtml).toContain('scan.png');
    expect(linksHtml).toContain('surat.pdf');

    const bodyHtml = buildReportBodyHtml({
      title: 'Laporan Surat Masuk',
      columns: buildPdfColumns('surat_masuk'),
      items: [
        {
          id: 'r1',
          type: 'surat_masuk',
          submitted_at: '2026-12-30T08:00:00.000Z',
          nomor_buku: '226',
          asal_surat: 'Dinas PU',
          nomor_surat: '001/2026',
          tanggal_surat: '2026-12-30',
          perihal: 'Uji PDF & Cetak',
          tanggal_terima: '2026-12-30',
          jenis_surat: 'Disposisi',
          disposisi_kadis_sekdis: [files[0]],
          dokumen_surat: files,
          operator: 'Mita',
        },
      ],
      metaEntries: [
        { label: 'Tanggal Cetak', value: 'Rabu, 30 Desember 2026' },
        { label: 'Total Data', value: '1 baris' },
      ],
    });
    expect(bodyHtml).toContain('class="letterhead"');
    expect(bodyHtml).toContain('30/12/2026');
    expect(bodyHtml).toContain('class="file-link"');
    expect(bodyHtml).toContain('href="https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170000_lampiran.jpg"');
    expect(bodyHtml).toContain('href="https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170001_scan.png"');
    expect(bodyHtml).toContain('href="https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170002_surat.pdf"');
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
