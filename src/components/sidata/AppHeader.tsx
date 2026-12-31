import { useState, useEffect, useRef } from 'react';
import {
  Menu,
  CalendarDays,
  LogOut,
  Palette,
  UserCircle,
} from 'lucide-react';
import NotificationBell from './NotificationBell';
import ThemePanel from './ThemePanel';
import { useAppIdentity } from '@/hooks/useAppIdentity';

interface AppHeaderProps {
  isAdmin: boolean;
  currentUser?: string;
  avatarUrl?: string | null;
  onToggleSidebar: () => void;
  onLogout: () => void;
  onOpenProfile?: () => void;
  pageTitle?: string;
}

function getInitials(name?: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'SD';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function AppHeader({
  isAdmin,
  currentUser,
  avatarUrl,
  onToggleSidebar,
  onLogout,
  onOpenProfile,
  pageTitle = 'Dashboard Eksekutif',
}: AppHeaderProps) {
  const { identity } = useAppIdentity();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef<HTMLButtonElement>(null);
  const themePanelRef = useRef<HTMLDivElement>(null);

  const todayDate = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!themeOpen) return;
    const handler = (e: MouseEvent) => {
      if (paletteRef.current && paletteRef.current.contains(e.target as Node)) return;
      if (themePanelRef.current && themePanelRef.current.contains(e.target as Node)) return;
      setThemeOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [themeOpen]);

  const initials = getInitials(currentUser);
  const institutionBadge = identity.institutionFull || 'Kantor Pertanahan Kabupaten Bima';

  return (
    <header className="relative h-[64px] sm:h-[68px] px-3 sm:px-5 md:px-7 bg-[#fdfbf7] dark:bg-card border-b border-[#e6e0d4] dark:border-border/80 flex items-center justify-between gap-2 sm:gap-3 flex-shrink-0 z-[100]">
      {/* Left: sidebar toggle + Executive Dashboard title + dark emerald-gold institution pill */}
      <div className="relative flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
        <button
          onClick={onToggleSidebar}
          title="Menu"
          aria-label="Toggle menu navigasi"
          className="w-9 h-9 shrink-0 rounded-lg hover:bg-muted flex items-center justify-center text-foreground/80 transition-colors active:scale-95"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 min-w-0 flex-wrap sm:flex-nowrap">
          <h1 className="text-[16.5px] sm:text-[21px] leading-tight font-extrabold tracking-tight text-[#121c17] dark:text-foreground whitespace-nowrap truncate">
            {pageTitle}
          </h1>
          <span
            className="hidden sm:inline-flex items-center px-3.5 py-1 rounded-full text-[11.5px] font-semibold text-white tracking-[0.01em] whitespace-nowrap shrink-0 shadow-[0_2px_8px_-3px_rgba(9,56,36,0.5)]"
            style={{
              background: 'linear-gradient(95deg, #0d432c 0%, #1c4c2a 54%, #6e591d 100%)',
            }}
          >
            {institutionBadge}
          </span>
        </div>
      </div>

      {/* Right: dark emerald date pill, notification bell, palette/sync icon, user avatar */}
      <div className="relative flex items-center gap-1.5 md:gap-2.5 shrink-0">
        <div className="hidden md:inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[#0d3a27] text-white shadow-[0_2px_8px_-3px_rgba(8,46,30,0.45)]">
          <CalendarDays className="w-4 h-4 text-[#e0be62] shrink-0" />
          <span className="text-[12.5px] font-semibold whitespace-nowrap tabular-nums">
            {todayDate}
          </span>
        </div>

        {isAdmin && (
          <div className="w-9 h-9 flex items-center justify-center">
            <NotificationBell />
          </div>
        )}

        <button
          ref={paletteRef}
          onClick={() => setThemeOpen((open) => !open)}
          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-muted transition-all duration-200 active:scale-95"
          title="Tema & Warna"
          aria-label="Tema & Warna"
          aria-expanded={themeOpen}
        >
          <Palette className="w-[18px] h-[18px] text-[#3c4a44] dark:text-primary" />
        </button>
        {themeOpen && (
          <div ref={themePanelRef} className="absolute top-full right-0 mt-2 max-w-[calc(100vw-24px)]">
            <ThemePanel onClose={() => setThemeOpen(false)} />
          </div>
        )}

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            aria-label="Menu akun pengguna"
            className="w-9 h-9 rounded-full overflow-hidden bg-[#0d432c] text-white flex items-center justify-center text-xs font-extrabold tracking-wide shadow-sm ring-2 ring-[#c6a348]/40 hover:opacity-95 transition-all active:scale-95"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <span>{initials}</span>
            )}
          </button>

          {dropdownOpen && (
            <div className="absolute top-full right-0 mt-2 bg-card border border-border rounded-xl min-w-[205px] shadow-xl z-50 overflow-hidden animate-slide-up">
              <div className="px-4 py-3 border-b border-border flex items-center gap-3">
                <div className="w-9 h-9 rounded-full overflow-hidden bg-[#0d432c] text-white flex items-center justify-center text-xs font-extrabold flex-shrink-0">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{currentUser}</p>
                  <p className="text-[10.5px] text-muted-foreground mt-0.5">
                    {isAdmin ? 'Administrator' : 'Operator'}
                  </p>
                </div>
              </div>
              <div className="py-1">
                {onOpenProfile && (
                  <button
                    onClick={() => {
                      onOpenProfile();
                      setDropdownOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-foreground hover:bg-muted transition-colors flex items-center gap-2.5"
                  >
                    <UserCircle className="w-4 h-4 text-muted-foreground" />
                    Profil Pengguna
                  </button>
                )}
                <button
                  onClick={() => {
                    onLogout();
                    setDropdownOpen(false);
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-destructive hover:bg-destructive/10 transition-colors flex items-center gap-2.5"
                >
                  <LogOut className="w-4 h-4" />
                  Keluar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
