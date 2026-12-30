import { useAppIdentity } from '@/hooks/useAppIdentity';
import ProfileSection from '@/components/sidata/ProfileSection';
import UserManagement from '@/components/sidata/UserManagement';
import LogAktivitas from '@/components/sidata/LogAktivitas';
import BackupRestore from '@/components/sidata/BackupRestore';
import IdentitasAplikasiTab from '@/components/sidata/IdentitasAplikasiTab';
import { KhususAdminInline } from '@/components/sidata/PengaturanRouteGuard';
import type { AuthState } from '@/hooks/useAuth';

export type PengaturanTab = 'profil' | 'log-aktivitas' | 'backup-restore' | 'identitas';

interface PengaturanHubProps {
  activeTab: PengaturanTab;
  onChangeTab: (tab: PengaturanTab) => void;
  auth: AuthState & { refreshProfile: () => Promise<void> };
}

const TABS: { id: PengaturanTab; label: string }[] = [
  { id: 'profil', label: 'PROFIL PENGGUNA' },
  { id: 'log-aktivitas', label: 'LOG AKTIVITAS' },
  { id: 'backup-restore', label: 'BACKUP & RESTORE' },
  { id: 'identitas', label: 'IDENTITAS APLIKASI' },
];

export default function PengaturanHub({ activeTab, onChangeTab, auth }: PengaturanHubProps) {
  const { identity } = useAppIdentity();

  if (!auth.isAdmin) {
    return <KhususAdminInline title="Pengaturan" />;
  }

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-[26px] leading-tight font-extrabold tracking-tight text-foreground">
          Pengaturan
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Kelola profil akun, log aktivitas, pencadangan data, dan identitas aplikasi {identity.appName}.
        </p>
      </div>

      {/* Horizontal Underlined Tabs */}
      <div
        role="tablist"
        aria-label="Tab Pengaturan"
        className="flex items-center gap-6 sm:gap-8 border-b border-border overflow-x-auto no-scrollbar"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeTab(tab.id)}
              className={`relative pb-3 text-xs sm:text-[13px] font-bold tracking-[0.04em] whitespace-nowrap transition-colors shrink-0 ${
                isActive
                  ? 'text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-primary"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'profil' && (
          <div className="space-y-6">
            {auth.user && (
              <ProfileSection
                userId={auth.user.id}
                isAdmin={auth.isAdmin}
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
            <UserManagement />
          </div>
        )}

        {activeTab === 'log-aktivitas' && <LogAktivitas canDelete={auth.isAdmin} />}
        {activeTab === 'backup-restore' && <BackupRestore />}
        {activeTab === 'identitas' && <IdentitasAplikasiTab />}
      </div>
    </div>
  );
}
