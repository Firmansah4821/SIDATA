import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, renderHook } from '@testing-library/react';
import AuthPage from '@/pages/Auth';
import { useAuth } from '@/hooks/useAuth';

// ── Mock Supabase client (dikontrol per uji coba) ────────────────────────
const h = vi.hoisted(() => {
  const state: any = {
    listeners: [] as any[],
    rpcResult: { data: null, error: null },
    signInResult: { data: null, error: null },
    signInImpl: null as null | (() => Promise<any>),
    rolesResult: [] as any[],
    rolesPromise: null as Promise<any> | null,
    profileResult: { data: null, error: null },
    session: null as any,
    signOutCalls: 0,
    signInCalls: 0,
  };

  const supabase: any = {
    rpc: async () => state.rpcResult,
    auth: {
      onAuthStateChange: (cb: any) => {
        state.listeners.push(cb);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: async () => ({ data: { session: state.session, error: null }, error: null }),
      signInWithPassword: async () => {
        state.signInCalls++;
        if (state.signInImpl) return state.signInImpl();
        return state.signInResult;
      },
      signOut: async () => {
        state.signOutCalls++;
        state.session = null;
        state.listeners.forEach(l => l('SIGNED_OUT', null));
        return { error: null };
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => {
          if (table === 'profiles') {
            return { maybeSingle: async () => state.profileResult };
          }
          if (state.rolesPromise) return state.rolesPromise;
          return Promise.resolve({ data: state.rolesResult, error: null });
        },
      }),
    }),
  };

  return { state, supabase };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: h.supabase,
  isSupabaseConfigured: false,
}));

const resetState = () => {
  h.state.listeners.length = 0;
  h.state.rpcResult = { data: null, error: null };
  h.state.signInResult = { data: null, error: null };
  h.state.signInImpl = null;
  h.state.rolesResult = [];
  h.state.rolesPromise = null;
  h.state.profileResult = { data: null, error: null };
  h.state.session = null;
  h.state.signOutCalls = 0;
  h.state.signInCalls = 0;
};

// ── Halaman login (AuthPage) ─────────────────────────────────────────────
describe('AuthPage — 2-tahap Brankas Digital, split-screen, validasi & pesan', () => {
  const fillForm = (container: HTMLElement) => {
    fireEvent.change(container.querySelector('#login-username')!, { target: { value: 'bima' } });
    fireEvent.change(container.querySelector('#login-password')!, { target: { value: 'rahasia123' } });
  };

  it('Tahap 1 menampilkan splash ringkas 450px dengan tombol Akses Sistem Arsip & teks 1 baris, lalu Tahap 2 memekar halus ke 940px pada 0.95s dengan sub-judul Kantor Pertanahan Kab. Bima dan masuk loop 7s pada 1.65s', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<AuthPage onSignIn={vi.fn()} />);

      // Tahap 1 (Compact Splash Screen: w-full max-w-[450px] agar interpolasi max-width 450px->940px mulus)
      expect(container.querySelector('#login-role')).toBeNull();
      expect(screen.getByRole('heading', { name: 'SIDATA' })).toBeInTheDocument();
      expect(screen.getByText('Sistem Informasi Data Pertanahan')).toBeInTheDocument();
      expect(screen.getByText('KANTOR PERTANAHAN KABUPATEN BIMA')).toBeInTheDocument();

      const cardContainer = screen.getByTestId('login-card-container');
      const vaultPanel = screen.getByTestId('login-vault-panel');
      const formWrapper = screen.getByTestId('login-form-panel-wrapper');
      expect(cardContainer.className).toContain('w-full');
      expect(cardContainer.className).toContain('max-w-[450px]');
      expect(vaultPanel.className).toContain('md:w-full');
      expect(formWrapper.className).toContain('opacity-0');
      expect(formWrapper.className).toContain('pointer-events-none');
      expect(formWrapper).toHaveAttribute('aria-hidden', 'true');

      const accessBtn = screen.getByRole('button', { name: /Akses Sistem Arsip/i });
      expect(accessBtn).toBeInTheDocument();

      // Klik tombol Akses Sistem Arsip -> masuk fase opening
      fireEvent.click(accessBtn);
      expect(container.querySelector('[data-vault-stage="opening"]')).not.toBeNull();

      // Sebelum 0.95s form masih tersembunyi
      act(() => {
        vi.advanceTimersByTime(850);
      });
      expect(formWrapper.className).toContain('opacity-0');

      // Detik ke-0.95: kontainer mulai memekar halus ke 940px (2 kolom) & form login tampil
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(cardContainer.className).toContain('md:max-w-[940px]');
      expect(vaultPanel.className).toContain('md:w-1/2');
      expect(vaultPanel.className).toContain('px-5 py-6');
      expect(formWrapper.className).toContain('opacity-100');
      expect(formWrapper.className).toContain('pointer-events-auto');
      expect(formWrapper).toHaveAttribute('aria-hidden', 'false');
      expect(screen.getByText('Selamat Datang')).toBeInTheDocument();
      expect(screen.getByText('Kantor Pertanahan Kab. Bima')).toBeInTheDocument();
      expect(screen.getByText('Masuk Cepat (Operator)')).toBeInTheDocument();

      // Detik ke-1.65: masuk siklus buka-tutup 7 detik
      act(() => {
        vi.advanceTimersByTime(700);
      });
      expect(container.querySelector('[data-vault-stage="revealed"]')).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('submit kredensial memanggil onSignIn tanpa parameter peran manual', async () => {
    const onSignIn = vi.fn().mockResolvedValue(null);
    const { container } = render(<AuthPage onSignIn={onSignIn} />);
    fillForm(container);
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(onSignIn).toHaveBeenCalledWith('bima', 'rahasia123'));
  });

  it('kredensial salah menampilkan pesan error dan memicu animasi shake', async () => {
    const onSignIn = vi.fn().mockResolvedValue({ message: 'Invalid login credentials' });
    const { container } = render(<AuthPage onSignIn={onSignIn} />);
    fillForm(container);
    fireEvent.submit(container.querySelector('form')!);
    expect(await screen.findByText('Username atau kata sandi salah. Silakan coba lagi.')).toBeInTheDocument();
    expect(container.querySelector('form')?.className).toContain('animate-login-shake');
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('tombol Masuk Cepat (Operator) memanggil onSignIn dengan kredensial operator', async () => {
    const onSignIn = vi.fn().mockResolvedValue(null);
    render(<AuthPage onSignIn={onSignIn} />);
    fireEvent.click(screen.getByText(/Masuk Cepat \(Operator\)/i));
    await waitFor(() => expect(onSignIn).toHaveBeenCalledWith('petugas', 'petugas123'));
  });

  it('tombol MASUK menampilkan loading selama verifikasi berjalan', async () => {
    let resolveSignIn: (v: any) => void = () => {};
    const onSignIn = vi.fn(() => new Promise<any>(res => { resolveSignIn = res; }));
    const { container } = render(<AuthPage onSignIn={onSignIn} />);
    const submitBtn = container.querySelector('button[type="submit"]') as HTMLButtonElement;
    fillForm(container);
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(submitBtn).toBeDisabled());
    await act(async () => { resolveSignIn(null); });
    await waitFor(() => expect(submitBtn).not.toBeDisabled());
  });
});

// ── useAuth — deteksi peran otomatis dari database ───────────────────────
describe('useAuth.signIn — deteksi peran otomatis', () => {
  beforeEach(() => {
    resetState();
  });

  it('akun Admin terdeteksi otomatis dari user_roles setelah sign-in', async () => {
    let releaseRoles: () => void = () => {};
    h.state.rolesPromise = new Promise(res => {
      releaseRoles = () => res({ data: [{ role: 'admin' }], error: null });
    });
    h.state.signInImpl = async () => {
      h.state.listeners.forEach(l => l('SIGNED_IN', { user: { id: 'user-1' } }));
      return { data: { user: { id: 'user-1' } }, error: null };
    };

    const { result, unmount } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let pending!: Promise<any>;
    act(() => {
      pending = result.current.signIn('bima', 'rahasia123');
    });

    // Sesi ditahan sementara query user_roles berjalan agar tidak berkedip
    await new Promise(r => setTimeout(r, 20));
    expect(result.current.user).toBeNull();

    let err: any;
    await act(async () => {
      releaseRoles();
      err = await pending;
    });
    expect(err).toBeNull();
    await waitFor(() => expect(result.current.user?.id).toBe('user-1'));
    expect(result.current.isAdmin).toBe(true);
    unmount();
  });

  it('akun Operator terdeteksi otomatis dengan isAdmin = false', async () => {
    h.state.rolesResult = [{ role: 'operator' }];
    h.state.signInImpl = async () => {
      h.state.listeners.forEach(l => l('SIGNED_IN', { user: { id: 'user-2' } }));
      return { data: { user: { id: 'user-2' } }, error: null };
    };

    const { result, unmount } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let err: any;
    await act(async () => {
      err = await result.current.signIn('bima', 'rahasia123');
    });
    expect(err).toBeNull();
    await waitFor(() => expect(result.current.user?.id).toBe('user-2'));
    expect(result.current.isAdmin).toBe(false);
    unmount();
  });

  it('kredensial salah: mengembalikan error autentikasi apa adanya, tanpa signOut', async () => {
    h.state.signInResult = { data: null, error: { message: 'Invalid login credentials' } };

    const { result, unmount } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let err: any;
    await act(async () => {
      err = await result.current.signIn('bima', 'salah');
    });
    expect(err.message).toBe('Invalid login credentials');
    expect(h.state.signInCalls).toBe(1);
    expect(h.state.signOutCalls).toBe(0);
    expect(result.current.user).toBeNull();
    unmount();
  });
});
