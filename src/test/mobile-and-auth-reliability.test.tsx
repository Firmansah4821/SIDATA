import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, renderHook } from '@testing-library/react';

type Listener = (event: string, session: unknown) => void;

const mockAuthState = vi.hoisted(() => ({
  listeners: [] as Listener[],
  roleAttempts: 0,
  roleSequence: [] as Array<{ data: Array<{ role: string }> | null; error: null | { message: string } }>,
  profileResult: {
    data: { full_name: 'Admin Bima', jabatan: 'Administrator', username: 'admin', avatar_url: null },
    error: null,
  },
  session: null as { user: { id: string } } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  isSupabaseConfigured: false,
  supabase: {
    rpc: async () => ({ data: 'admin@sidata.local', error: null }),
    auth: {
      onAuthStateChange: (cb: Listener) => {
        mockAuthState.listeners.push(cb);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: async () => ({ data: { session: mockAuthState.session }, error: null }),
      signInWithPassword: async () => {
        const session = { user: { id: 'admin-mobile-1' } };
        mockAuthState.session = session;
        mockAuthState.listeners.forEach((l) => l('SIGNED_IN', session));
        return { data: { user: session.user, session }, error: null };
      },
      signOut: async () => {
        mockAuthState.session = null;
        mockAuthState.listeners.forEach((l) => l('SIGNED_OUT', null));
        return { error: null };
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => {
          if (table === 'profiles') {
            return { maybeSingle: async () => mockAuthState.profileResult };
          }
          if (table === 'user_roles') {
            const idx = Math.min(mockAuthState.roleAttempts, mockAuthState.roleSequence.length - 1);
            mockAuthState.roleAttempts += 1;
            return Promise.resolve(mockAuthState.roleSequence[idx] ?? { data: [], error: null });
          }
          return Promise.resolve({ data: [], error: null });
        },
      }),
    }),
  },
}));

import AuthPage from '@/pages/Auth';
import { useAuth } from '@/hooks/useAuth';
import { markSessionExpired } from '@/hooks/useIdleTimeout';

describe('Reliabilitas Login Mobile, Peran Admin Anti-Kedip & Responsivitas', () => {
  beforeEach(() => {
    mockAuthState.listeners.length = 0;
    mockAuthState.roleAttempts = 0;
    mockAuthState.roleSequence = [];
    mockAuthState.session = null;
    sessionStorage.clear();
  });

  it('Admin tidak pernah berkedip ke halaman Operator meski query user_roles pertama sempat kosong saat login mobile', async () => {
    // Simulasikan kondisi mobile: query user_roles pertama tepat setelah signIn sempat kosong (JWT belum terpasang),
    // lalu retry singkat 250ms mengembalikan role admin.
    mockAuthState.roleSequence = [
      { data: [], error: null },
      { data: [{ role: 'admin' }], error: null },
    ];

    const observedStates: Array<{ hasUser: boolean; isAdmin: boolean }> = [];
    const { result, unmount } = renderHook(() => {
      const auth = useAuth();
      observedStates.push({ hasUser: Boolean(auth.user), isAdmin: auth.isAdmin });
      return auth;
    });

    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      const err = await result.current.signIn('admin', 'rahasia123');
      expect(err).toBeNull();
    });

    await waitFor(() => expect(result.current.user?.id).toBe('admin-mobile-1'));
    expect(result.current.isAdmin).toBe(true);
    expect(mockAuthState.roleAttempts).toBe(2);

    // Pastikan TIDAK PERNAH sekalipun berada di state (hasUser=true, isAdmin=false) yang menyebabkan halaman Operator tampil!
    expect(observedStates.some((s) => s.hasUser && !s.isAdmin)).toBe(false);

    // Simulasikan TOKEN_REFRESHED setelahnya — peran Admin harus tetap terjaga
    act(() => {
      mockAuthState.listeners.forEach((l) => l('TOKEN_REFRESHED', { user: { id: 'admin-mobile-1' } }));
    });
    expect(result.current.isAdmin).toBe(true);
    unmount();
  });

  it('input halaman Login ramah mobile (tanpa auto-capitalize, font 16px anti-zoom iOS) dan mencegah double-submit', async () => {
    let resolveLogin: () => void = () => {};
    const onSignIn = vi.fn(
      () =>
        new Promise<null>((resolve) => {
          resolveLogin = () => resolve(null);
        })
    );

    const { container, unmount } = render(<AuthPage onSignIn={onSignIn} />);
    const usernameInput = container.querySelector('#login-username') as HTMLInputElement;
    const passwordInput = container.querySelector('#login-password') as HTMLInputElement;

    expect(usernameInput.getAttribute('autocapitalize')).toBe('none');
    expect(usernameInput.getAttribute('autocorrect')).toBe('off');
    expect(usernameInput.className).toContain('text-[16px]');
    expect(passwordInput.className).toContain('text-[16px]');

    fireEvent.change(usernameInput, { target: { value: 'admin' } });
    fireEvent.change(passwordInput, { target: { value: 'rahasia123' } });

    // Submit dua kali berturut-turut di layar sentuh — hanya boleh memanggil onSignIn 1x
    const form = container.querySelector('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(onSignIn).toHaveBeenCalledTimes(1));

    // Jika AuthPage unmount saat pengguna menutup dialog Save Password dan dashboard langsung terbuka,
    // tidak boleh muncul error atau kebocoran timer
    unmount();
    await act(async () => {
      resolveLogin();
    });
  });

  it('saat sesi berakhir karena idle, AuthPage langsung menampilkan Tahap 2 agar pesan peringatan langsung terbaca', () => {
    markSessionExpired();
    render(<AuthPage onSignIn={vi.fn().mockResolvedValue(null)} />);

    const formWrapper = screen.getByTestId('login-form-panel-wrapper');
    expect(formWrapper.className).toContain('opacity-100');
    expect(formWrapper).toHaveAttribute('aria-hidden', 'false');
    expect(
      screen.getByText('Sesi berakhir karena tidak ada aktivitas, silakan login kembali')
    ).toBeInTheDocument();
  });
});
