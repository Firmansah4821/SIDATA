import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdminTable from '@/components/sidata/AdminTable';
import AppHeader from '@/components/sidata/AppHeader';
import Sidebar from '@/components/sidata/Sidebar';
import StatsTable from '@/components/sidata/StatsTable';
import AuthPage from '@/pages/Auth';
import IdentitasAplikasiTab from '@/components/sidata/IdentitasAplikasiTab';
import {
  DEFAULT_APP_IDENTITY,
  IDENTITY_STORAGE_KEY,
  saveAppIdentity,
  resetAppIdentity,
} from '@/lib/app-identity';
import {
  buildBaseReportStyles,
  buildClickableFileLinksHtml,
  buildReportBodyHtml,
} from '@/lib/print-report';
import { buildPdfColumns, buildPdfRootElement } from '@/lib/pdf-export';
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
    expect(screen.getByRole('heading', { name: 'SIDATA BIMA' })).toBeInTheDocument();
    expect(screen.getByText('Portal Arsip Pertanahan Digital')).toBeInTheDocument();
    expect(screen.getByText('BPN KABUPATEN BIMA')).toBeInTheDocument();
    expect(screen.getByText('Masuk Portal')).toBeInTheDocument();
    expect(screen.getAllByText('Kantor Pertanahan Bima Baru').length).toBeGreaterThanOrEqual(1);

    await resetAppIdentity();
  });

  it('tombol ON/OFF di Identitas Aplikasi mengontrol tombol Masuk Cepat (Operator) auto-login tanpa input kata sandi', async () => {
    const { unmount } = render(<IdentitasAplikasiTab />);

    // Tidak ada input username/password untuk Masuk Cepat di Identitas Aplikasi — murni ON/OFF
    expect(screen.queryByLabelText(/username operator cepat/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/kata sandi operator cepat/i)).not.toBeInTheDocument();

    // Klik OFF -> tombol Masuk Cepat (Operator) harus hilang di halaman Login
    fireEvent.click(screen.getByRole('button', { name: 'OFF' }));
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
      expect(stored.quickOperatorEnabled).toBe(false);
    });
    unmount();

    const { unmount: unmountAuthOff } = render(
      <AuthPage onSignIn={vi.fn().mockResolvedValue(null)} />
    );
    expect(screen.queryByText(/Masuk Cepat \(Operator\)/i)).not.toBeInTheDocument();
    unmountAuthOff();

    // Klik ON -> tombol tampil & langsung memanggil onQuickOperatorSignIn tanpa mengisi form password
    await saveAppIdentity({ quickOperatorEnabled: true });

    const onSignIn = vi.fn().mockResolvedValue(null);
    const onQuickOperatorSignIn = vi.fn().mockResolvedValue(null);
    const { container } = render(
      <AuthPage onSignIn={onSignIn} onQuickOperatorSignIn={onQuickOperatorSignIn} />
    );

    const quickBtn = screen.getByText(/Masuk Cepat \(Operator\)/i).closest('button')!;
    expect(quickBtn).toBeInTheDocument();
    fireEvent.click(quickBtn);

    await waitFor(() => expect(onQuickOperatorSignIn).toHaveBeenCalledTimes(1));
    expect(onSignIn).not.toHaveBeenCalled();
    expect((container.querySelector('#login-username') as HTMLInputElement).value).toBe('');
    expect((container.querySelector('#login-password') as HTMLInputElement).value).toBe('');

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

  it('menampilkan tombol Cetak di toolbar sejajar Search/Eksport, dan TIDAK menampilkan tombol Cetak di kolom Aksi tabel', () => {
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

    // Kolom Aksi tabel laporan tidak lagi punya tombol Cetak Data
    expect(screen.queryByTitle('Cetak Data')).not.toBeInTheDocument();
    expect(screen.getByTitle('Unduh PDF')).toBeInTheDocument();
    expect(screen.getByTitle('Edit Data')).toBeInTheDocument();
    expect(screen.getByTitle('Hapus')).toBeInTheDocument();
  });

  it('root DOM PDF menyematkan style lengkap, ukuran logo terkunci 40px, tabel proporsional 100%, dan tautan JPG/PNG/PDF klikable', () => {
    const files = [
      'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170000_lampiran.jpg',
      'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170001_scan.png',
      'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170002_surat.pdf',
    ];
    const linksHtml = buildClickableFileLinksHtml(files);
    expect(linksHtml).toContain(
      'href="https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/170000_lampiran.jpg"'
    );
    expect(linksHtml).toContain('lampiran.jpg');
    expect(linksHtml).toContain('scan.png');
    expect(linksHtml).toContain('surat.pdf');

    const columns = buildPdfColumns('surat_masuk');
    const bodyHtml = buildReportBodyHtml({
      title: 'Laporan Surat Masuk',
      columns,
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

    const stylesCss = buildBaseReportStyles('landscape', columns.length + 1);
    const pdfRoot = buildPdfRootElement(bodyHtml, stylesCss);

    // Pastikan <style> berada DI DALAM root agar tidak hilang saat di-clone oleh html2pdf.js
    const embeddedStyle = pdfRoot.querySelector('style');
    expect(embeddedStyle).not.toBeNull();
    expect(embeddedStyle?.textContent).toContain('#0b4a2f');

    // Pastikan logo terkunci 40x40px lewat atribut + inline style (tidak pernah meledak 1000px)
    const logoImg = pdfRoot.querySelector('img.logo') as HTMLImageElement | null;
    expect(logoImg).not.toBeNull();
    expect(logoImg?.getAttribute('width')).toBe('40');
    expect(logoImg?.getAttribute('height')).toBe('40');
    expect(logoImg?.style.width).toBe('40px');
    expect(logoImg?.style.height).toBe('40px');

    // Pastikan tabel fixed-layout 100% dan header hijau terpasang inline
    const table = pdfRoot.querySelector('table') as HTMLTableElement | null;
    expect(table?.style.width).toBe('100%');
    expect(table?.style.tableLayout).toBe('fixed');
    const ths = pdfRoot.querySelectorAll('thead th');
    expect(ths.length).toBe(columns.length + 1);
    expect((ths[0] as HTMLElement).style.background).toBe('rgb(11, 74, 47)');

    // Pastikan seluruh link file (JPG, PNG, PDF) aktif dengan href asli
    const anchors = Array.from(pdfRoot.querySelectorAll('a.file-link')) as HTMLAnchorElement[];
    expect(anchors.length).toBe(4);
    expect(anchors.some((a) => a.href.endsWith('170000_lampiran.jpg'))).toBe(true);
    expect(anchors.some((a) => a.href.endsWith('170001_scan.png'))).toBe(true);
    expect(anchors.some((a) => a.href.endsWith('170002_surat.pdf'))).toBe(true);
  });

  it('Sidebar menampilkan label Dashboard (bukan Dashboard Admin) dan document title/favicon sinkron dengan Identitas Aplikasi', async () => {
    const customLogo = 'https://bppqlcggucjqugitizyj.supabase.co/storage/v1/object/public/sidata-uploads/branding/logo_test.png';
    await saveAppIdentity({
      appName: 'SIDATA',
      institutionFull: 'Dinas Perumahan Kawasan Dan Pemukiman',
      logoUrl: customLogo,
    });

    expect(document.title).toBe('Sidata - Kantor Pertanahan');
    const faviconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    expect(faviconEl?.getAttribute('href')).toBe(customLogo);

    render(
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

    expect(screen.getByRole('button', { name: /^Dashboard$/i })).toBeInTheDocument();
    expect(screen.queryByText(/Dashboard Admin/i)).not.toBeInTheDocument();

    await resetAppIdentity();
  });

  it('tab Identitas Aplikasi menampilkan konfirmasi sebelum menyimpan perubahan dan reset ke default', async () => {
    render(<IdentitasAplikasiTab />);

    const appNameInput = screen.getByLabelText(/nama aplikasi/i) as HTMLInputElement;
    expect(appNameInput.value).toBe(DEFAULT_APP_IDENTITY.appName);

    fireEvent.change(appNameInput, { target: { value: 'SIDATA TEST' } });
    fireEvent.click(screen.getByRole('button', { name: /simpan identitas/i }));

    // Modal konfirmasi harus muncul sebelum menyimpan
    expect(screen.getByText(/konfirmasi simpan identitas/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ya, simpan permanen/i }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
      expect(stored.appName).toBe('SIDATA TEST');
    });

    fireEvent.click(screen.getByRole('button', { name: /reset ke default/i }));

    // Modal konfirmasi reset harus muncul
    expect(screen.getByText(/konfirmasi reset identitas/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ya, reset default/i }));

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(IDENTITY_STORAGE_KEY) || '{}');
      expect(stored.appName).toBe(DEFAULT_APP_IDENTITY.appName);
    });
  });

  it('AppHeader menghapus kolom Cari Surat dan menampilkan Dashboard Eksekutif beserta lencana instansi', () => {
    render(
      <AppHeader
        isAdmin={true}
        currentUser="Admin"
        onToggleSidebar={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    expect(screen.queryByPlaceholderText(/cari surat/i)).not.toBeInTheDocument();
    expect(screen.getByText('Dashboard Eksekutif')).toBeInTheDocument();
    expect(screen.getByText('Kantor Pertanahan Kabupaten Bima')).toBeInTheDocument();
    expect(screen.getByLabelText('Toggle menu navigasi')).toBeInTheDocument();
    expect(screen.getByLabelText('Menu akun pengguna')).toBeInTheDocument();
  });

  it('Dashboard Eksekutif menampilkan Hero Banner total real-time, 8 kartu Header Strip Mini (Klik Grafik), dan Log Aktivitas tanpa grafik donat', () => {
    const onSelectType = vi.fn();
    const onViewAllLogs = vi.fn();

    render(
      <StatsTable
        stats={{
          surat_masuk: 277,
          surat_keluar: 29,
          buku_tamu: 91,
          inventaris_dokumen: 780,
          pengajuan_bpn: 0,
          perjalanan_dinas: 96,
          agenda_rapat: 34,
          lembur: 15,
        }}
        onSelectType={onSelectType}
        onViewAllLogs={onViewAllLogs}
      />
    );

    // 1. Hero Banner Eksekutif
    expect(screen.getByText('Rekapitulasi Arsip & Data Pertanahan')).toBeInTheDocument();
    expect(screen.getByText('1.322')).toBeInTheDocument();
    expect(screen.getByText('Total Data Terarsip')).toBeInTheDocument();

    // 2. 8 kartu Header Strip Mini dengan tombol "Klik Grafik"
    const klikGrafikButtons = screen.getAllByText('Klik Grafik');
    expect(klikGrafikButtons).toHaveLength(8);
    expect(screen.queryByText('Grafik →')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /surat masuk/i }));
    expect(onSelectType).toHaveBeenCalledWith('surat_masuk');

    // 3. Grafik Donat / Distribusi Data sudah dihapus total & diganti Log Aktivitas Terbaru
    expect(screen.queryByText(/distribusi data/i)).not.toBeInTheDocument();
    expect(screen.getByText('LOG AKTIVITAS TERBARU')).toBeInTheDocument();

    // Saat jumlah log <= 5 (0 baris di mode lokal), tombol Lihat Semua disembunyikan
    expect(screen.queryByRole('button', { name: /lihat semua/i })).not.toBeInTheDocument();
  });
});
