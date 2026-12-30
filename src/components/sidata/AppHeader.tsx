import { useState, useEffect, useRef } from 'react';
import {
  Menu,
  CalendarDays,
  LogOut,
  Palette,
  Search,
  ArrowRight,
  UserCircle,
} from 'lucide-react';
import NotificationBell from './NotificationBell';
import ThemePanel from './ThemePanel';
import { DataType, typeLabels } from '@/lib/sidata-config';

const ALL_TYPES: DataType[] = [
  'surat_masuk',
  'surat_keluar',
  'buku_tamu',
  'inventaris_dokumen',
  'pengajuan_bpn',
  'perjalanan_dinas',
  'agenda_rapat',
  'lembur',
];

interface AppHeaderProps {
  isAdmin: boolean;
  currentUser?: string;
  avatarUrl?: string | null;
  onToggleSidebar: () => void;
  onLogout: () => void;
  onOpenProfile?: () => void;
  onSearchChange?: (query: string) => void;
  onSearchSubmit?: (query: string, type?: DataType) => void;
  searchHint?: string;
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
  onSearchChange,
  onSearchSubmit,
  searchHint,
}: AppHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const paletteRef = useRef<HTMLButtonElement>(null);
  const themePanelRef = useRef<HTMLDivElement>(null);

  const todayDate = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? ALL_TYPES.filter((t) => typeLabels[t].toLowerCase().includes(trimmed))
    : [];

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

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setSearchOpen(true);
    onSearchChange?.(value);
  };

  const submitSearch = (type?: DataType) => {
    const q = query.trim();
    if (!q) return;
    onSearchSubmit?.(q, type);
    setSearchOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitSearch(matches[0]);
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
    }
  };

  const initials = getInitials(currentUser);

  return (
    <header className="relative h-[66px] px-4 md:px-6 bg-card border-b border-border/80 flex items-center justify-between gap-3 flex-shrink-0 z-[100]">
      {/* Left: hamburger + crisp search box */}
      <div className="relative flex items-center gap-3 flex-1 min-w-0">
        <button
          onClick={onToggleSidebar}
          title="Menu"
          aria-label="Toggle menu navigasi"
          className="w-9 h-9 shrink-0 rounded-lg hover:bg-muted flex items-center justify-center text-foreground/80 transition-colors active:scale-95"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div ref={searchRef} className="relative w-full max-w-[340px] min-w-0">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 140)}
            onKeyDown={handleKeyDown}
            placeholder="Cari Surat..."
            aria-label="Cari data"
            className="w-full h-10 pl-10 pr-4 rounded-lg bg-muted/40 border border-border text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:bg-card focus:border-primary/60 focus:ring-2 focus:ring-primary/15 transition-all"
          />

          {searchOpen && query.trim() && (
            <div className="absolute top-[calc(100%+8px)] left-0 w-full min-w-[250px] bg-card border border-border rounded-xl shadow-xl z-[60] overflow-hidden animate-slide-up">
              {matches.length > 0 ? (
                matches.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      submitSearch(type);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between gap-3 text-foreground hover:bg-muted transition-colors"
                  >
                    <span className="truncate">{typeLabels[type]}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  </button>
                ))
              ) : (
                <div className="px-4 py-3 text-xs text-muted-foreground">
                  {searchHint || 'Data tidak ditemukan'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: date, notifications, theme palette, avatar */}
      <div className="relative flex items-center gap-1.5 md:gap-2.5 shrink-0">
        <div className="hidden sm:flex items-center gap-2 h-9 px-2.5 rounded-lg">
          <CalendarDays className="w-4 h-4 text-primary" />
          <span className="text-[13px] font-semibold text-foreground/85 whitespace-nowrap">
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
          <Palette className="w-[18px] h-[18px] text-primary" />
        </button>
        {themeOpen && (
          <div ref={themePanelRef} className="absolute top-full right-0 mt-2">
            <ThemePanel onClose={() => setThemeOpen(false)} />
          </div>
        )}

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            aria-label="Menu akun pengguna"
            className="w-9 h-9 rounded-full overflow-hidden bg-primary text-primary-foreground flex items-center justify-center text-xs font-extrabold tracking-wide shadow-sm ring-2 ring-primary/15 hover:opacity-95 transition-all active:scale-95"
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
                <div className="w-9 h-9 rounded-full overflow-hidden bg-primary text-primary-foreground flex items-center justify-center text-xs font-extrabold flex-shrink-0">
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
