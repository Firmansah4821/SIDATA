import { DataType, typeLabels } from '@/lib/sidata-config';
import { useAppIdentity } from '@/hooks/useAppIdentity';
import {
  LayoutDashboard,
  PenSquare,
  FileText,
  ChevronDown,
  ChevronRight,
  Calendar,
  UserCircle,
  Settings,
  LogOut,
} from 'lucide-react';

const submenuTypes: DataType[] = [
  'surat_masuk',
  'surat_keluar',
  'buku_tamu',
  'inventaris_dokumen',
  'pengajuan_bpn',
  'perjalanan_dinas',
  'agenda_rapat',
  'lembur',
];

export type PengaturanItem = 'profil' | 'log-aktivitas' | 'backup-restore' | 'identitas';

interface SidebarProps {
  visible: boolean;
  isAdmin: boolean;
  activeView: string;
  activeInputType?: DataType;
  activeLaporanType?: DataType;
  submenuOpen: boolean;
  laporanSubmenuOpen: boolean;
  onToggleSubmenu: () => void;
  onToggleLaporanSubmenu: () => void;
  onDashboard: () => void;
  onSelectType: (type: DataType) => void;
  onSelectLaporanType: (type: DataType) => void;
  onAdminDashboard: () => void;
  onProfil?: () => void;
  onKalender?: () => void;
  onOpenPengaturan?: () => void;
  onLogout?: () => void;
}

export default function Sidebar({
  visible,
  isAdmin,
  activeView,
  activeInputType,
  activeLaporanType,
  submenuOpen,
  laporanSubmenuOpen,
  onToggleSubmenu,
  onToggleLaporanSubmenu,
  onDashboard,
  onSelectType,
  onSelectLaporanType,
  onAdminDashboard,
  onProfil,
  onKalender,
  onOpenPengaturan,
  onLogout,
}: SidebarProps) {
  const { identity, logoSrc } = useAppIdentity();

  const navItemClass = (isActive: boolean, isOpen = false) =>
    `relative w-full text-left px-3.5 py-2.5 text-[14px] flex items-center gap-3 rounded-xl transition-all duration-200 ${
      isActive
        ? 'bg-gradient-to-r from-[#133b28] via-[#173f2a] to-[#2e3a1c] text-[#f7eed4] font-semibold border border-[#c6a348]/55 shadow-[inset_0_1px_0_rgba(255,236,178,0.14)]'
        : isOpen
          ? 'sidata-nav-open text-[#f7eed4] font-semibold border border-[#c6a348]/25'
          : 'text-white/75 font-medium border border-transparent hover:bg-white/[0.06] hover:text-white'
    }`;

  const activeIndicator = (isActive: boolean) =>
    isActive ? (
      <span
        aria-hidden="true"
        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-[#d8b454] shadow-[0_0_10px_rgba(216,180,84,0.65)]"
      />
    ) : null;

  const subItemClass = (isActive: boolean) =>
    `text-left pl-9 pr-3 py-2 text-[13px] flex items-center gap-2.5 rounded-lg transition-all duration-200 ${
      isActive
        ? 'sidata-nav-sub-active font-semibold'
        : 'text-white/65 hover:text-white hover:bg-white/[0.07]'
    }`;

  const iconCls = (isActive: boolean) =>
    `w-[18px] h-[18px] shrink-0 transition-colors ${isActive ? 'text-[#e0be62]' : 'text-white/70'}`;

  const chevron = (open: boolean) =>
    open ? (
      <ChevronDown className="w-4 h-4 opacity-55 shrink-0" />
    ) : (
      <ChevronRight className="w-4 h-4 opacity-55 shrink-0" />
    );

  const pengaturanActive =
    activeView === 'admin-pengaturan' ||
    activeView === 'admin-profil' ||
    activeView === 'admin-log-aktivitas' ||
    activeView === 'admin-backup-restore';

  return (
    <aside
      className={`sidata-sidebar w-[260px] shrink-0 flex flex-col fixed inset-y-0 left-0 z-[999] transition-transform duration-300 md:static md:z-auto border-r border-white/[0.06] ${
        visible ? 'translate-x-0' : '-translate-x-full md:hidden'
      }`}
    >
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 pt-5 pb-4 border-b border-white/[0.08]">
        <img
          src={logoSrc}
          alt={`Logo ${identity.appName}`}
          className="w-10 h-10 object-contain shrink-0 drop-shadow-sm"
        />
        <div className="leading-tight min-w-0">
          <h1 className="text-[22px] font-extrabold tracking-wide leading-none text-white truncate">
            {identity.appName}
          </h1>
          <p className="text-[10px] text-white/65 mt-1 font-medium truncate tracking-[0.01em]">
            {identity.appSubtitle}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto flex flex-col gap-1 px-3 py-4">
        {!isAdmin ? (
          <>
            <button onClick={onDashboard} className={navItemClass(activeView === 'dashboard')}>
              {activeIndicator(activeView === 'dashboard')}
              <LayoutDashboard className={iconCls(activeView === 'dashboard')} />
              <span>Dashboard</span>
            </button>

            <button
              onClick={onToggleSubmenu}
              aria-expanded={submenuOpen}
              className={navItemClass(activeView === 'input', submenuOpen)}
            >
              {activeIndicator(activeView === 'input')}
              <PenSquare className={iconCls(activeView === 'input')} />
              <span className="flex-1 text-left">Input Data</span>
              {chevron(submenuOpen)}
            </button>
            {submenuOpen && (
              <div className="flex flex-col gap-0.5 mt-0.5 mb-1">
                {submenuTypes.map((type) => (
                  <button
                    key={type}
                    onClick={() => onSelectType(type)}
                    className={subItemClass(activeView === 'input' && activeInputType === type)}
                  >
                    {typeLabels[type]}
                  </button>
                ))}
              </div>
            )}

            <button onClick={onKalender} className={navItemClass(activeView === 'kalender')}>
              {activeIndicator(activeView === 'kalender')}
              <Calendar className={iconCls(activeView === 'kalender')} />
              <span className="flex-1 text-left">Kalender</span>
            </button>

            <button onClick={onProfil} className={navItemClass(activeView === 'profil')}>
              {activeIndicator(activeView === 'profil')}
              <UserCircle className={iconCls(activeView === 'profil')} />
              <span className="flex-1 text-left">Profil</span>
            </button>
          </>
        ) : (
          <>
            <button
              onClick={onAdminDashboard}
              className={navItemClass(
                activeView === 'admin-dashboard' || activeView === 'admin-module-dashboard'
              )}
            >
              {activeIndicator(
                activeView === 'admin-dashboard' || activeView === 'admin-module-dashboard'
              )}
              <LayoutDashboard
                className={iconCls(
                  activeView === 'admin-dashboard' || activeView === 'admin-module-dashboard'
                )}
              />
              <span>Dashboard</span>
            </button>

            {/* Input Data — tertutup default */}
            <button
              onClick={onToggleSubmenu}
              aria-expanded={submenuOpen}
              className={navItemClass(activeView === 'admin-input', submenuOpen)}
            >
              {activeIndicator(activeView === 'admin-input')}
              <PenSquare className={iconCls(activeView === 'admin-input')} />
              <span className="flex-1 text-left">Input Data</span>
              {chevron(submenuOpen)}
            </button>
            {submenuOpen && (
              <div className="flex flex-col gap-0.5 mt-0.5 mb-1">
                {submenuTypes.map((type) => (
                  <button
                    key={type}
                    onClick={() => onSelectType(type)}
                    className={subItemClass(
                      activeView === 'admin-input' && activeInputType === type
                    )}
                  >
                    {typeLabels[type]}
                  </button>
                ))}
              </div>
            )}

            {/* Laporan — tertutup default, terbuka saat diklik */}
            <button
              onClick={onToggleLaporanSubmenu}
              aria-expanded={laporanSubmenuOpen}
              className={navItemClass(activeView === 'admin-laporan', laporanSubmenuOpen)}
            >
              {activeIndicator(activeView === 'admin-laporan')}
              <FileText className={iconCls(activeView === 'admin-laporan')} />
              <span className="flex-1 text-left">Laporan</span>
              {chevron(laporanSubmenuOpen)}
            </button>
            {laporanSubmenuOpen && (
              <div className="flex flex-col gap-0.5 mt-0.5 mb-1">
                {submenuTypes.map((type) => (
                  <button
                    key={type}
                    onClick={() => onSelectLaporanType(type)}
                    className={subItemClass(
                      activeView === 'admin-laporan' && activeLaporanType === type
                    )}
                  >
                    {typeLabels[type]}
                  </button>
                ))}
              </div>
            )}

            <button onClick={onKalender} className={navItemClass(activeView === 'admin-kalender')}>
              {activeIndicator(activeView === 'admin-kalender')}
              <Calendar className={iconCls(activeView === 'admin-kalender')} />
              <span className="flex-1 text-left">Kalender</span>
            </button>

            <button
              onClick={onOpenPengaturan ?? onProfil}
              className={navItemClass(pengaturanActive)}
            >
              {activeIndicator(pengaturanActive)}
              <Settings className={iconCls(pengaturanActive)} />
              <span className="flex-1 text-left">Pengaturan</span>
            </button>
          </>
        )}
      </nav>

      {/* Bottom Active Role + Logout Footer */}
      <div className="p-3 border-t border-white/[0.08]">
        <div className="rounded-xl bg-white/[0.03] border border-[#c6a348]/25 px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.08em] text-white/55">
              Peran Aktif
            </p>
            <p className="text-xs font-extrabold uppercase tracking-[0.03em] text-[#f5ebd0] truncate mt-0.5">
              {isAdmin ? 'Administrator' : 'Operator'}
            </p>
          </div>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-400/45 bg-rose-500/12 text-rose-200 hover:bg-rose-500/22 hover:text-white text-[11px] font-bold tracking-wide transition-colors whitespace-nowrap shrink-0"
              title="Keluar dari aplikasi"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>KELUAR</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
