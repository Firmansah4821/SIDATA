import { useState, useCallback, useEffect, useRef } from 'react';
import { DataType, SidataRecord, typeLabels } from '@/lib/sidata-config';
import {
  loadRecordsByType,
  addRecord,
  loadStatsOnly,
  recomputeConflictsForDate,
  getCachedStats,
  invalidateRecordsCache,
  prefetchRecordsByType,
  ALL_DATA_TYPES,
} from '@/lib/sidata-store';
import { logAudit } from '@/lib/audit-logger';
import { useIdleTimeout, markSessionExpired } from '@/hooks/useIdleTimeout';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import AppHeader from '@/components/sidata/AppHeader';
import Sidebar from '@/components/sidata/Sidebar';
import StatsTable from '@/components/sidata/StatsTable';
import ModuleDashboard from '@/components/sidata/ModuleDashboard';
import CalendarView from '@/components/sidata/CalendarView';
import InputForm from '@/components/sidata/InputForm';
import ProfileSection from '@/components/sidata/ProfileSection';
import LogAktivitas from '@/components/sidata/LogAktivitas';
import SidataToast, { showSidataToast } from '@/components/sidata/Toast';
import { ConfirmActionModal } from '@/components/sidata/Modals';
import { LogOut } from 'lucide-react';
import { DashboardSkeleton } from '@/components/sidata/LoadingSkeleton';
import type { AuthState } from '@/hooks/useAuth';

type UserView =
  | 'dashboard'
  | 'input'
  | 'profil'
  | 'module-dashboard'
  | 'kalender'
  | 'log-aktivitas';

interface UserDashboardProps {
  auth: AuthState & { signOut: () => Promise<void>; refreshProfile: () => Promise<void> };
}

export default function UserDashboard({ auth }: UserDashboardProps) {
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
  const [view, setView] = useState<UserView>('dashboard');
  const [inputType, setInputType] = useState<DataType>('surat_masuk');
  const [sidebarVisible, setSidebarVisible] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const [loading, setLoading] = useState(() => !initialCachedStats);
  const [moduleDashboardType, setModuleDashboardType] = useState<DataType>('surat_masuk');
  const [moduleDashboardLoading, setModuleDashboardLoading] = useState(false);
  const [loadedTypes, setLoadedTypes] = useState<Set<DataType>>(new Set());
  const [kalenderType, setKalenderType] = useState<DataType>('surat_masuk');
  const [kalenderLoading, setKalenderLoading] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [activityRefreshKey, setActivityRefreshKey] = useState(0);
  const welcomeShownRef = useRef(false);

  useIdleTimeout(async () => {
    markSessionExpired();
    await auth.signOut();
    showSidataToast('Sesi habis karena tidak aktif selama 15 menit', 'info');
  }, !!auth.user);

  const loadTypeIfNeeded = useCallback(
    async (type: DataType) => {
      if (loadedTypes.has(type)) return;
      const data = await loadRecordsByType(type);
      setRecords((prev) => {
        const others = prev.filter((r) => r.type !== type);
        return [...others, ...data];
      });
      setStats((prev) => ({ ...prev, [type]: data.length }));
      setLoadedTypes((prev) => new Set(prev).add(type));
    },
    [loadedTypes]
  );

  const handleOpenModuleDashboard = useCallback(
    async (type: DataType) => {
      setModuleDashboardType(type);
      setView('module-dashboard');
      if (!loadedTypes.has(type)) {
        setModuleDashboardLoading(true);
        try {
          await loadTypeIfNeeded(type);
        } finally {
          setModuleDashboardLoading(false);
        }
      }
    },
    [loadedTypes, loadTypeIfNeeded]
  );

  const handleSelectKalenderType = useCallback(
    async (type: DataType) => {
      setKalenderType(type);
      if (!loadedTypes.has(type)) {
        setKalenderLoading(true);
        try {
          await loadTypeIfNeeded(type);
        } finally {
          setKalenderLoading(false);
        }
      }
    },
    [loadedTypes, loadTypeIfNeeded]
  );

  const handleOpenKalender = useCallback(async () => {
    setView('kalender');
    if (!loadedTypes.has(kalenderType)) {
      setKalenderLoading(true);
      try {
        await loadTypeIfNeeded(kalenderType);
      } finally {
        setKalenderLoading(false);
      }
    }
  }, [loadedTypes, kalenderType, loadTypeIfNeeded]);

  useEffect(() => {
    let active = true;
    let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
    const init = async () => {
      try {
        const s = await loadStatsOnly();
        if (!active) return;
        setStats(s);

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
    return () => {
      active = false;
      if (prefetchTimer) clearTimeout(prefetchTimer);
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let rtTimer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel('sidata-user-dashboard-rt')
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

  const welcomeName = auth.profile?.full_name || auth.profile?.username || 'Operator';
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
            auth.profile?.full_name || auth.profile?.username || auth.user.email || 'Operator',
        }
      : undefined;
    // Catat audit logout di latar belakang agar tombol KELUAR langsung merespons instan.
    void logAudit('logout', 'session', undefined, undefined, actor);
    void auth.signOut();
  };

  const handleSubmitData = async (data: Record<string, unknown>) => {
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
    setRecords((prev) => [result, ...prev.filter((r) => r.id !== result.id)]);
    setStats((prev) => ({ ...prev, [inputType]: (prev[inputType] || 0) + 1 }));
    void loadStatsOnly().then(setStats);
    setActivityRefreshKey((k) => k + 1);
    setView('dashboard');
    showSidataToast('Data berhasil dikirim', 'success');
  };

  const displayName =
    auth.profile?.full_name || auth.profile?.username || auth.user?.email || 'Operator';

  const closeSidebarOnMobile = () => {
    if (window.innerWidth < 768) setSidebarVisible(false);
  };

  if (loading) {
    return (
      <div className="h-[100dvh] w-full flex overflow-hidden bg-background">
        <Sidebar
          visible={sidebarVisible}
          isAdmin={false}
          activeView={view}
          activeInputType={inputType}
          submenuOpen={submenuOpen}
          laporanSubmenuOpen={false}
          onToggleSubmenu={() => {}}
          onToggleLaporanSubmenu={() => {}}
          onDashboard={() => {}}
          onSelectType={() => {}}
          onSelectLaporanType={() => {}}
          onAdminDashboard={() => {}}
          onLogout={requestLogout}
        />
        <div className="relative flex-1 flex flex-col overflow-hidden min-w-0">
          <AppHeader
            isAdmin={false}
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
          description="Apakah Anda yakin ingin keluar dari aplikasi SIDATA? Pastikan seluruh data yang Anda input telah tersimpan."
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
        isAdmin={false}
        activeView={view}
        activeInputType={inputType}
        submenuOpen={submenuOpen}
        laporanSubmenuOpen={false}
        onToggleSubmenu={() => setSubmenuOpen(!submenuOpen)}
        onToggleLaporanSubmenu={() => {}}
        onDashboard={() => {
          setView('dashboard');
          closeSidebarOnMobile();
        }}
        onSelectType={(type) => {
          setInputType(type);
          setView('input');
          setSubmenuOpen(false);
          closeSidebarOnMobile();
        }}
        onSelectLaporanType={() => {}}
        onAdminDashboard={() => {}}
        onProfil={() => {
          setView('profil');
          closeSidebarOnMobile();
        }}
        onKalender={() => {
          handleOpenKalender();
          closeSidebarOnMobile();
        }}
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
          isAdmin={false}
          currentUser={displayName}
          avatarUrl={auth.profile?.avatar_url}
          onToggleSidebar={() => setSidebarVisible(!sidebarVisible)}
          onLogout={requestLogout}
          onOpenProfile={() => {
            setView('profil');
            closeSidebarOnMobile();
          }}
        />
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-5 lg:p-6 relative z-10">
          {view === 'dashboard' && (
            <div className="animate-fade-in">
              <StatsTable
                stats={stats}
                isAdmin={false}
                onSelectType={handleOpenModuleDashboard}
                onViewAllLogs={() => setView('log-aktivitas')}
                activityRefreshKey={activityRefreshKey}
              />
            </div>
          )}
          {view === 'log-aktivitas' && (
            <LogAktivitas
              canDelete={false}
              onBack={() => setView('dashboard')}
            />
          )}
          {view === 'module-dashboard' && (
            <ModuleDashboard
              type={moduleDashboardType}
              records={records}
              loading={moduleDashboardLoading}
              onBack={() => setView('dashboard')}
              rootLabel="Dashboard"
            />
          )}
          {view === 'kalender' && (
            <CalendarView
              type={kalenderType}
              records={records}
              loading={kalenderLoading || !loadedTypes.has(kalenderType)}
              onSelectType={handleSelectKalenderType}
            />
          )}
          {view === 'input' && (
            <InputForm
              type={inputType}
              onSubmit={handleSubmitData}
              onBack={() => setView('dashboard')}
            />
          )}
          {view === 'profil' && (
            <div className="animate-fade-in space-y-6">
              <div>
                <h2 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
                  Profil Pengguna
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Kelola informasi profil dan keamanan kata sandi akun Anda.
                </p>
              </div>
              {auth.user && (
                <ProfileSection
                  userId={auth.user.id}
                  isAdmin={false}
                  email={auth.profile?.email || auth.user.email}
                  username={auth.profile?.username}
                  currentProfile={{
                    full_name: auth.profile?.full_name || null,
                    jabatan: auth.profile?.jabatan || null,
                    avatar_url: auth.profile?.avatar_url,
                  }}
                  onProfileUpdate={() => auth.refreshProfile()}
                />
              )}
            </div>
          )}
        </main>
      </div>
      <SidataToast />
      <ConfirmActionModal
        open={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
        title="Konfirmasi Keluar"
        description="Apakah Anda yakin ingin keluar dari aplikasi SIDATA? Pastikan seluruh data yang Anda input telah tersimpan."
        confirmLabel="Ya, Keluar"
        cancelLabel="Batal"
        variant="danger"
        icon={<LogOut className="w-6 h-6" />}
      />
    </div>
  );
}
