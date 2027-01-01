import { useState, useCallback, useEffect, useRef } from 'react';
import { DataType, SidataRecord, typeLabels } from '@/lib/sidata-config';
import { exportPDF, buildPdfColumns, buildRecordPdfFileName } from '@/lib/pdf-export';
import { printSingleRecord } from '@/lib/print-report';
import {
  loadRecordsByType,
  deleteRecord,
  addRecord,
  updateRecord,
  loadStatsOnly,
  recomputeConflictsForDate,
  getCachedStats,
  invalidateRecordsCache,
  prefetchRecordsByType,
  ALL_DATA_TYPES,
} from '@/lib/sidata-store';
import { exportToExcel, exportSingleToExcel } from '@/lib/excel-export';
import { logAudit } from '@/lib/audit-logger';
import { useIdleTimeout, markSessionExpired } from '@/hooks/useIdleTimeout';
import { ensureQuickOperatorProvisioned } from '@/lib/app-identity';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import AppHeader from '@/components/sidata/AppHeader';
import Sidebar from '@/components/sidata/Sidebar';
import StatsTable from '@/components/sidata/StatsTable';
import ModuleDashboard from '@/components/sidata/ModuleDashboard';
import CalendarView from '@/components/sidata/CalendarView';
import AdminTable from '@/components/sidata/AdminTable';
import InputForm from '@/components/sidata/InputForm';
import SidataToast, { showSidataToast } from '@/components/sidata/Toast';
import { DetailModal, ConfirmDeleteModal, ConfirmActionModal } from '@/components/sidata/Modals';
import { LogOut } from 'lucide-react';
import PengaturanHub, { type PengaturanTab } from '@/components/sidata/PengaturanHub';
import { DashboardSkeleton } from '@/components/sidata/LoadingSkeleton';
import type { AuthState } from '@/hooks/useAuth';

type AdminView =
  | 'admin-dashboard'
  | 'admin-input'
  | 'admin-laporan'
  | 'admin-pengaturan'
  | 'admin-module-dashboard'
  | 'admin-kalender';

interface AdminDashboardProps {
  auth: AuthState & { signOut: () => Promise<void>; refreshProfile: () => Promise<void> };
}

function getInitialPengaturanFromPath(): { isPengaturan: boolean; tab: PengaturanTab } {
  const p = window.location.pathname.replace(/\/+$/, '');
  if (p === '/pengaturan/log-aktivitas') return { isPengaturan: true, tab: 'log-aktivitas' };
  if (p === '/pengaturan/backup-restore') return { isPengaturan: true, tab: 'backup-restore' };
  if (p === '/pengaturan/identitas') return { isPengaturan: true, tab: 'identitas' };
  if (p === '/pengaturan' || p === '/pengaturan/profil') return { isPengaturan: true, tab: 'profil' };
  return { isPengaturan: false, tab: 'profil' };
}

export default function AdminDashboard({ auth }: AdminDashboardProps) {
  const [records, setRecords] = useState<SidataRecord[]>([]);
  const [initialCachedStats] = useState(() => getCachedStats());
  const [stats, setStats] = useState<Record<DataType, number>>(
    () =>
      initialCachedStats ?? {
        surat_masuk: 0,
        surat_keluar: 0,
        buku_tamu: 0,
        inventaris_dokumen: 0,
        pengajuan_bpn: 0,
        perjalanan_dinas: 0,
        agenda_rapat: 0,
        lembur: 0,
      }
  );
  const [loadedTypes, setLoadedTypes] = useState<Set<DataType>>(new Set());
  const [laporanLoading, setLaporanLoading] = useState(false);

  const [initialRoute] = useState(() => getInitialPengaturanFromPath());
  const [view, setView] = useState<AdminView>(
    initialRoute.isPengaturan ? 'admin-pengaturan' : 'admin-dashboard'
  );
  const [pengaturanTab, setPengaturanTab] = useState<PengaturanTab>(initialRoute.tab);
  const [sidebarVisible, setSidebarVisible] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [submenuOpen, setSubmenuOpen] = useState(false);
  // Laporan submenu tertutup default — baru tampil setelah pengguna mengklik menu Laporan.
  const [laporanSubmenuOpen, setLaporanSubmenuOpen] = useState(false);
  const [laporanType, setLaporanType] = useState<DataType>('surat_masuk');
  const [inputType, setInputType] = useState<DataType>('surat_masuk');
  const [moduleDashboardType, setModuleDashboardType] = useState<DataType>('surat_masuk');
  const [moduleDashboardLoading, setModuleDashboardLoading] = useState(false);
  const [kalenderType, setKalenderType] = useState<DataType>('surat_masuk');
  const [kalenderLoading, setKalenderLoading] = useState(false);
  const [loading, setLoading] = useState(() => !initialCachedStats);
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);
  const welcomeShownRef = useRef(false);

  // Sinkronkan URL untuk halaman Pengaturan & tab aktif
  useEffect(() => {
    const p = window.location.pathname;
    if (view === 'admin-pengaturan') {
      const target =
        pengaturanTab === 'log-aktivitas'
          ? '/pengaturan/log-aktivitas'
          : pengaturanTab === 'backup-restore'
            ? '/pengaturan/backup-restore'
            : pengaturanTab === 'identitas'
              ? '/pengaturan/identitas'
              : '/pengaturan/profil';
      if (p !== target) {
        window.history.replaceState(null, '', target);
      }
    } else if (p.startsWith('/pengaturan')) {
      window.history.replaceState(null, '', '/');
    }
  }, [view, pengaturanTab]);

  const [detailRecord, setDetailRecord] = useState<SidataRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SidataRecord | null>(null);
  const [editRecord, setEditRecord] = useState<SidataRecord | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  useIdleTimeout(async () => {
    markSessionExpired();
    await auth.signOut();
    showSidataToast('Sesi habis karena tidak aktif selama 15 menit', 'info');
  }, !!auth.user);

  const loadLaporanType = useCallback(
    async (type: DataType, force = false) => {
      if (!force && loadedTypes.has(type)) return;
      setLaporanLoading(true);
      try {
        const data = await loadRecordsByType(type, { force });
        setRecords((prev) => {
          const others = prev.filter((r) => r.type !== type);
          return [...others, ...data].sort((a, b) =>
            (b.submitted_at || '').localeCompare(a.submitted_at || '')
          );
        });
        setStats((prev) => ({ ...prev, [type]: data.length }));
        setLoadedTypes((prev) => new Set(prev).add(type));
      } finally {
        setLaporanLoading(false);
      }
    },
    [loadedTypes]
  );

  // Fast initial load: langsung tampilkan cache sesi bila ada, lalu sinkronkan exact COUNT(*) & prefetch senyap 2 modul teratas
  useEffect(() => {
    let active = true;
    let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
    const init = async () => {
      try {
        const s = await loadStatsOnly();
        if (!active) return;
        setStats(s);

        // Prefetch senyap 2 kategori teratas yang berisi data saat browser idle agar Klik Grafik / Laporan instan
        const topTypes = ALL_DATA_TYPES.filter((t) => (s[t] || 0) > 0)
          .sort((a, b) => (s[b] || 0) - (s[a] || 0))
          .slice(0, 2);
        if (topTypes.length > 0) {
          prefetchTimer = setTimeout(() => {
            if (!active) return;
            topTypes.forEach((t) => prefetchRecordsByType(t));
          }, 900);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    void ensureQuickOperatorProvisioned();
    return () => {
      active = false;
      if (prefetchTimer) clearTimeout(prefetchTimer);
    };
  }, []);

  // Real-time sinkronisasi angka total & log aktivitas (di-debounce 350ms agar tidak menembak request ganda)
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let rtTimer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel('sidata-admin-dashboard-rt')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sidata_records' },
        (payload) => {
          const changedType =
            ((payload.new as { type?: DataType } | null)?.type ||
              (payload.old as { type?: DataType } | null)?.type) ??
            undefined;
          invalidateRecordsCache(changedType);
          if (changedType) {
            setLoadedTypes((prev) => {
              if (!prev.has(changedType)) return prev;
              const next = new Set(prev);
              next.delete(changedType);
              return next;
            });
          }
          if (rtTimer) clearTimeout(rtTimer);
          rtTimer = setTimeout(() => {
            void loadStatsOnly().then(setStats);
            setActivityRefreshKey((k) => k + 1);
          }, 350);
        }
      )
      .subscribe();
    return () => {
      if (rtTimer) clearTimeout(rtTimer);
      void supabase.removeChannel(channel);
    };
  }, []);

  const welcomeName = auth.profile?.full_name || auth.profile?.username || 'Administrator';
  useEffect(() => {
    if (loading || welcomeShownRef.current) return;
    welcomeShownRef.current = true;
    showSidataToast(`Login berhasil\nSelamat datang, ${welcomeName}`, 'success');
  }, [loading, welcomeName]);

  const requestLogout = () => {
    setLogoutConfirmOpen(true);
  };

  const confirmLogout = () => {
    setLogoutConfirmOpen(false);
    const actor = auth.user
      ? {
          userId: auth.user.id,
          userName:
            auth.profile?.full_name || auth.profile?.username || auth.user.email || 'Administrator',
        }
      : undefined;
    // Catat audit logout di latar belakang agar tombol KELUAR langsung merespons instan.
    void logAudit('logout', 'session', undefined, undefined, actor);
    void auth.signOut();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setRecords((prev) => prev.filter((r) => r.id !== target.id));
    setStats((prev) => ({ ...prev, [target.type]: Math.max(0, (prev[target.type] || 1) - 1) }));
    showSidataToast('Data berhasil dihapus', 'success');

    const ok = await deleteRecord(target.id);
    if (!ok) {
      showSidataToast('Gagal menghapus data, memuat ulang...', 'error');
      const fresh = await loadRecordsByType(target.type);
      setRecords((prev) =>
        [...prev.filter((r) => r.type !== target.type), ...fresh].sort((a, b) =>
          (b.submitted_at || '').localeCompare(a.submitted_at || '')
        )
      );
      return;
    }
    if (target.type === 'perjalanan_dinas' && target.tanggal_perjalanan) {
      recomputeConflictsForDate(String(target.tanggal_perjalanan)).catch(() => {});
    }
    void loadStatsOnly().then(setStats);
    setActivityRefreshKey((k) => k + 1);
    logAudit('delete', 'record', target.id, { type_label: typeLabels[target.type] }).catch(() => {});
  };

  const handleViewDetail = (record: SidataRecord) => {
    setDetailRecord(record);
    window.dispatchEvent(new CustomEvent('sidata-record-viewed', { detail: { recordId: record.id } }));
  };

  const handleSubmitData = async (data: Record<string, unknown>) => {
    if (editRecord) {
      const oldDate =
        editRecord.type === 'perjalanan_dinas'
          ? (editRecord.tanggal_perjalanan as string | undefined)
          : undefined;
      const result = await updateRecord(editRecord.id, {
        ...data,
        type: editRecord.type,
        submitted_at: editRecord.submitted_at,
      } as SidataRecord);
      if (result) {
        await logAudit('update', 'record', result.id, { type_label: typeLabels[editRecord.type] });
      }
      if (editRecord.type === 'perjalanan_dinas') {
        const dates = [oldDate, data.tanggal_perjalanan].filter(Boolean) as string[];
        await recomputeConflictsForDate(dates);
      }
      const fresh = await loadRecordsByType(editRecord.type);
      setRecords((prev) =>
        [...prev.filter((r) => r.type !== editRecord.type), ...fresh].sort((a, b) =>
          (b.submitted_at || '').localeCompare(a.submitted_at || '')
        )
      );
      setEditRecord(null);
      setView('admin-laporan');
      showSidataToast('Data berhasil diperbarui', 'success');
    } else {
      let result;
      try {
        result = await addRecord({
          ...data,
          type: inputType,
          submitted_at: new Date().toISOString(),
        } as Omit<SidataRecord, 'id'>);
      } catch (err: unknown) {
        console.error('Submit failed:', err);
        const msg = err instanceof Error ? err.message : 'Koneksi/database error';
        showSidataToast(`Gagal menyimpan: ${msg}`, 'error');
        return;
      }
      if (!result) {
        showSidataToast('Gagal menyimpan data (response kosong). Coba lagi.', 'error');
        return;
      }
      void logAudit('create', 'record', result.id, { type_label: typeLabels[inputType] });
      if (inputType === 'perjalanan_dinas' && data.tanggal_perjalanan) {
        await recomputeConflictsForDate(String(data.tanggal_perjalanan));
      }
      // Segera tambahkan ke cache lokal & sinkronkan ulang hitungan exact dari database
      setRecords((prev) => [result, ...prev.filter((r) => r.id !== result.id)]);
      setStats((prev) => ({ ...prev, [inputType]: (prev[inputType] || 0) + 1 }));
      void loadStatsOnly().then(setStats);
      setActivityRefreshKey((k) => k + 1);
      setView('admin-dashboard');
      showSidataToast('Data berhasil dikirim', 'success');
    }
  };

  const handleEditRecord = (record: SidataRecord) => {
    setEditRecord(record);
    setInputType(record.type);
    setView('admin-input');
  };

  const handleExport = async (item: SidataRecord) => {
    showSidataToast('Memproses PDF...', 'info');
    await exportPDF(typeLabels[item.type], buildPdfColumns(item.type), [item], {
      subtitle: 'submit',
      fileName: buildRecordPdfFileName(item),
    });
  };

  const handleExportByType = async (type: DataType) => {
    const items = records.filter((r) => r.type === type);
    if (items.length === 0) {
      showSidataToast(`Tidak ada data ${typeLabels[type]} untuk diexport`, 'error');
      return;
    }
    showSidataToast('Memproses PDF...', 'info');
    await exportPDF(typeLabels[type], buildPdfColumns(type), items, { subtitle: 'total' });
  };

  const handleExportExcel = async (item: SidataRecord) => {
    try {
      const ok = await exportSingleToExcel(item);
      if (ok) showSidataToast('File Excel berhasil diunduh', 'success');
      else showSidataToast('Gagal mengunduh Excel', 'error');
    } catch {
      showSidataToast('Gagal mengunduh Excel', 'error');
    }
  };

  const handleExportAllExcelByType = async (type: DataType) => {
    const items = records.filter((r) => r.type === type);
    if (items.length === 0) {
      showSidataToast(`Tidak ada data ${typeLabels[type]} untuk diexport`, 'error');
      return;
    }
    try {
      const ok = await exportToExcel(items, type);
      if (ok) showSidataToast('File Excel berhasil diunduh', 'success');
      else showSidataToast('Gagal mengunduh Excel', 'error');
    } catch {
      showSidataToast('Gagal mengunduh Excel', 'error');
    }
  };

  useEffect(() => {
    if (view === 'admin-laporan') {
      loadLaporanType(laporanType);
    }
  }, [view, laporanType, loadLaporanType]);

  useEffect(() => {
    if (view === 'admin-module-dashboard') {
      if (!loadedTypes.has(moduleDashboardType)) {
        setModuleDashboardLoading(true);
        loadLaporanType(moduleDashboardType).finally(() => setModuleDashboardLoading(false));
      }
    }
  }, [view, moduleDashboardType, loadedTypes, loadLaporanType]);

  const handleOpenModuleDashboard = (type: DataType) => {
    setModuleDashboardType(type);
    setView('admin-module-dashboard');
  };

  const handleOpenKalender = () => {
    setView('admin-kalender');
  };

  const handleSelectKalenderType = useCallback((type: DataType) => {
    setKalenderType(type);
  }, []);

  useEffect(() => {
    if (view === 'admin-kalender' && !loadedTypes.has(kalenderType)) {
      setKalenderLoading(true);
      loadLaporanType(kalenderType).finally(() => setKalenderLoading(false));
    }
  }, [view, kalenderType, loadedTypes, loadLaporanType]);

  const displayName =
    auth.profile?.full_name || auth.profile?.username || auth.user?.email || 'Administrator';

  const closeSidebarOnMobile = () => {
    if (window.innerWidth < 768) setSidebarVisible(false);
  };

  const openPengaturan = (tab?: PengaturanTab) => {
    if (tab) setPengaturanTab(tab);
    setView('admin-pengaturan');
    closeSidebarOnMobile();
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-full flex overflow-hidden bg-background">
        <Sidebar
          visible={sidebarVisible}
          isAdmin={true}
          activeView={view}
          activeInputType={inputType}
          activeLaporanType={laporanType}
          submenuOpen={submenuOpen}
          laporanSubmenuOpen={laporanSubmenuOpen}
          onToggleSubmenu={() => {}}
          onToggleLaporanSubmenu={() => {}}
          onDashboard={() => {}}
          onSelectType={() => {}}
          onSelectLaporanType={() => {}}
          onAdminDashboard={() => {}}
          onOpenPengaturan={() => {}}
          onLogout={requestLogout}
        />
        <div className="relative flex-1 flex flex-col overflow-hidden min-w-0">
          <AppHeader
            isAdmin={true}
            currentUser={displayName}
            avatarUrl={auth.profile?.avatar_url}
            onToggleSidebar={() => {}}
            onLogout={requestLogout}
          />
          <div className="flex-1 overflow-y-auto relative z-10">
            <DashboardSkeleton />
          </div>
        </div>
        <SidataToast />
        <ConfirmActionModal
          open={logoutConfirmOpen}
          onClose={() => setLogoutConfirmOpen(false)}
          onConfirm={confirmLogout}
          title="Konfirmasi Keluar"
          description="Apakah Anda yakin ingin keluar dari aplikasi SIDATA? Pastikan seluruh perubahan data telah tersimpan."
          confirmLabel="Ya, Keluar"
          cancelLabel="Batal"
          variant="danger"
          icon={<LogOut className="w-6 h-6" />}
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden bg-background">
      <Sidebar
        visible={sidebarVisible}
        isAdmin={true}
        activeView={view}
        activeInputType={inputType}
        activeLaporanType={laporanType}
        submenuOpen={submenuOpen}
        laporanSubmenuOpen={laporanSubmenuOpen}
        onToggleSubmenu={() => setSubmenuOpen(!submenuOpen)}
        onToggleLaporanSubmenu={() => setLaporanSubmenuOpen(!laporanSubmenuOpen)}
        onDashboard={() => {}}
        onSelectType={(type) => {
          setInputType(type);
          setView('admin-input');
          setSubmenuOpen(false);
          closeSidebarOnMobile();
        }}
        onSelectLaporanType={(type) => {
          setLaporanType(type);
          setView('admin-laporan');
          setLaporanSubmenuOpen(false);
          closeSidebarOnMobile();
        }}
        onAdminDashboard={() => {
          setView('admin-dashboard');
          closeSidebarOnMobile();
        }}
        onProfil={() => openPengaturan('profil')}
        onKalender={() => {
          handleOpenKalender();
          closeSidebarOnMobile();
        }}
        onOpenPengaturan={() => openPengaturan()}
        onLogout={requestLogout}
      />
      {sidebarVisible && (
        <div
          className="fixed inset-0 bg-foreground/30 z-[998] md:hidden"
          onClick={() => setSidebarVisible(false)}
        />
      )}
      <div className="relative flex-1 flex flex-col overflow-hidden min-w-0">
        <AppHeader
          isAdmin={true}
          currentUser={displayName}
          avatarUrl={auth.profile?.avatar_url}
          onToggleSidebar={() => setSidebarVisible(!sidebarVisible)}
          onLogout={requestLogout}
          onOpenProfile={() => openPengaturan('profil')}
        />
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-5 lg:p-6 relative z-10">
          {view === 'admin-dashboard' && (
            <div className="animate-fade-in">
              <StatsTable
                stats={stats}
                isAdmin={true}
                onSelectType={handleOpenModuleDashboard}
                onViewAllLogs={() => openPengaturan('log-aktivitas')}
                activityRefreshKey={activityRefreshKey}
              />
            </div>
          )}
          {view === 'admin-module-dashboard' && (
            <ModuleDashboard
              type={moduleDashboardType}
              records={records}
              loading={moduleDashboardLoading || !loadedTypes.has(moduleDashboardType)}
              onBack={() => setView('admin-dashboard')}
              rootLabel="Dashboard"
            />
          )}
          {view === 'admin-kalender' && (
            <CalendarView
              type={kalenderType}
              records={records}
              loading={kalenderLoading || !loadedTypes.has(kalenderType)}
              onSelectType={handleSelectKalenderType}
              onViewDetail={handleViewDetail}
            />
          )}
          {view === 'admin-input' && (
            <InputForm
              type={inputType}
              onSubmit={handleSubmitData}
              onBack={() => {
                setEditRecord(null);
                setView(editRecord ? 'admin-laporan' : 'admin-dashboard');
              }}
              editRecord={editRecord}
            />
          )}
          {view === 'admin-laporan' && (
            <AdminTable
              records={records}
              activeType={laporanType}
              loading={laporanLoading}
              onViewDetail={handleViewDetail}
              onExport={handleExport}
              onExportExcel={handleExportExcel}
              onExportAllByType={handleExportByType}
              onExportAllExcelByType={handleExportAllExcelByType}
              onDelete={setDeleteTarget}
              onEdit={handleEditRecord}
            />
          )}
          {view === 'admin-pengaturan' && (
            <PengaturanHub
              activeTab={pengaturanTab}
              onChangeTab={setPengaturanTab}
              auth={auth}
            />
          )}
        </main>
      </div>

      <SidataToast />
      <DetailModal
        open={!!detailRecord}
        onClose={() => setDetailRecord(null)}
        record={detailRecord}
        onPrint={printSingleRecord}
        onExportPdf={handleExport}
        onExportExcel={handleExportExcel}
      />
      <ConfirmDeleteModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
      <ConfirmActionModal
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
        title="Konfirmasi Keluar"
        description="Apakah Anda yakin ingin keluar dari aplikasi SIDATA? Pastikan seluruh perubahan data telah tersimpan."
        confirmLabel="Ya, Keluar"
        cancelLabel="Batal"
        variant="danger"
        icon={<LogOut className="w-6 h-6" />}
      />
    </div>
  );
}
