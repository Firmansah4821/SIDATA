import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import {
  QUICK_OPERATOR_USERNAME,
  getAppIdentity,
  syncAppIdentityFromRemote,
} from '@/lib/app-identity';
import type { User, Session } from '@supabase/supabase-js';

// ── Gerbang verifikasi peran login ──────────────────────────────────────
// Selama signIn() memverifikasi peran, listener onAuthStateChange menahan
// sesi (tidak memperbarui state) agar halaman tidak berpindah/berkedip
// sebelum verifikasi selesai. Sesi yang ditahan diterapkan tepat satu kali
// setelah verifikasi lolos.
let loginVerificationPending = false;
let heldSessionDuringVerification: Session | null = null;
let applySessionToState: ((session: Session, knownIsAdmin?: boolean) => Promise<void>) | null = null;

const QUICK_OPERATOR_LOCAL_SESSION_KEY = 'sidata_quick_operator_session_v1';

export interface Profile {
  full_name: string | null;
  jabatan: string | null;
  username: string | null;
  avatar_url: string | null;
}

export interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
}

function createQuickOperatorLocalState(): AuthState {
  const quickUser = {
    id: 'quick-operator-local',
    email: 'operator@sidata.local',
    app_metadata: { provider: 'quick_operator' },
    user_metadata: { full_name: 'Operator Cepat', username: 'operator' },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
  } as unknown as User;

  return {
    user: quickUser,
    session: null,
    profile: {
      full_name: 'Operator Cepat',
      jabatan: 'Akses Cepat Operator',
      username: 'operator',
      avatar_url: null,
    },
    isAdmin: false,
    loading: false,
  };
}

function readQuickOperatorLocalFlag(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(QUICK_OPERATOR_LOCAL_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function setQuickOperatorLocalFlag(active: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (active) {
      sessionStorage.setItem(QUICK_OPERATOR_LOCAL_SESSION_KEY, '1');
    } else {
      sessionStorage.removeItem(QUICK_OPERATOR_LOCAL_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    profile: null,
    isAdmin: false,
    loading: true,
  });

  // Query profil — hanya satu tempat agar tidak dobel saat login maupun muat ulang.
  const fetchProfile = useCallback(async (userId: string): Promise<Profile> => {
    const { data } = await supabase
      .from('profiles')
      .select('full_name, jabatan, username, avatar_url')
      .eq('user_id', userId)
      .maybeSingle();
    return data
      ? {
          full_name: data.full_name,
          jabatan: data.jabatan,
          username: data.username || null,
          avatar_url: data.avatar_url || null,
        }
      : { full_name: null, jabatan: null, username: null, avatar_url: null };
  }, []);

  const fetchProfileAndRole = useCallback(
    async (userId: string, knownIsAdmin?: boolean) => {
      // Saat login, peran sudah diverifikasi oleh signIn() → lewati query user_roles
      // kedua agar tidak ada fetch berlebih sebelum dashboard tampil.
      if (knownIsAdmin !== undefined) {
        return { profile: await fetchProfile(userId), isAdmin: knownIsAdmin };
      }

      const [profile, roleRes] = await Promise.all([
        fetchProfile(userId),
        supabase.from('user_roles').select('role').eq('user_id', userId),
      ]);

      const isAdmin = (roleRes.data || []).some((r) => r.role === 'admin');

      return { profile, isAdmin };
    },
    [fetchProfile]
  );

  useEffect(() => {
    let mounted = true;

    const setUnauthed = () => {
      if (!mounted) return;
      if (readQuickOperatorLocalFlag() && getAppIdentity().quickOperatorEnabled) {
        setState(createQuickOperatorLocalState());
        return;
      }
      setState({ user: null, session: null, profile: null, isAdmin: false, loading: false });
    };

    const setAuthed = async (session: Session, knownIsAdmin?: boolean) => {
      try {
        const profileTimeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('profile_timeout')), 5000)
        );

        const { profile, isAdmin } = await Promise.race([
          fetchProfileAndRole(session.user.id, knownIsAdmin),
          profileTimeout,
        ]);

        if (!mounted) return;
        setState({ user: session.user, session, profile, isAdmin, loading: false });
      } catch {
        if (!mounted) return;
        setState({ user: session.user, session, profile: null, isAdmin: false, loading: false });
      }
    };

    applySessionToState = setAuthed;

    const safetyTimer = setTimeout(() => {
      if (!mounted) return;
      setState((s) => ({ ...s, loading: false }));
    }, 8000);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      if (session?.user) {
        // Tahan sesi selama verifikasi peran login masih berjalan.
        if (loginVerificationPending) {
          heldSessionDuringVerification = session;
          return;
        }
        void setAuthed(session);
      } else {
        heldSessionDuringVerification = null;
        setUnauthed();
      }
    });

    const init = async () => {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('session_timeout')), 5000)
      );

      try {
        const result = (await Promise.race([
          supabase.auth.getSession(),
          timeout,
        ])) as Awaited<ReturnType<typeof supabase.auth.getSession>>;

        if (!mounted) return;
        const {
          data: { session },
          error,
        } = result;

        if (error || !session?.user) {
          setUnauthed();
          return;
        }

        await setAuthed(session);
      } catch {
        setUnauthed();
      } finally {
        clearTimeout(safetyTimer);
      }
    };

    void init();

    return () => {
      mounted = false;
      applySessionToState = null;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, [fetchProfileAndRole]);

  const signIn = async (username: string, password: string) => {
    setQuickOperatorLocalFlag(false);
    loginVerificationPending = true;
    heldSessionDuringVerification = null;
    try {
      // Look up email by username using RPC (100% preserved existing logic)
      const { data: email, error: rpcError } = await supabase.rpc('get_email_by_username', {
        _username: username,
      });

      const loginEmail = !rpcError && typeof email === 'string' && email ? email : username;
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });
      if (error || !data.user) return error;

      // Deteksi peran pengguna secara otomatis dari tabel user_roles di database
      const { data: roles } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id);
      const isAdminUser = (roles || []).some((r) => r.role === 'admin');

      // Rilis gerbang lalu terapkan sesi (navigasi satu kali ke dashboard sesuai peran).
      loginVerificationPending = false;
      let session = heldSessionDuringVerification;
      heldSessionDuringVerification = null;
      if (!session) {
        const { data: current } = await supabase.auth.getSession();
        session = current.session;
      }
      if (session && applySessionToState) await applySessionToState(session, isAdminUser);
      return null;
    } finally {
      loginVerificationPending = false;
    }
  };

  /**
   * Auto-login Operator 1 klik tanpa perlu username/kata sandi (dikontrol tombol ON/OFF di Identitas Aplikasi).
   * Akun Admin & Operator terdaftar tetap masuk melalui signIn(username, password) seperti biasa.
   */
  const signInQuickOperator = async (): Promise<{ message?: string } | null> => {
    const latest = isSupabaseConfigured ? await syncAppIdentityFromRemote(true) : getAppIdentity();
    if (!latest.quickOperatorEnabled) {
      return { message: 'Masuk Cepat (Operator) sedang dinonaktifkan oleh Admin.' };
    }

    // Mode lokal/offline: langsung auto-login akun petugas lokal
    if (!isSupabaseConfigured) {
      return signIn('petugas', 'petugas123');
    }

    // 1. Jika kunci auto-login operator telah disiapkan oleh Admin, masuk sebagai akun operator_cepat_sys (full Supabase RLS)
    if (latest.quickOperatorKey) {
      const err = await signIn(QUICK_OPERATOR_USERNAME, latest.quickOperatorKey);
      if (!err) return null;
    }

    // 2. Coba Supabase Anonymous Auth (jika diaktifkan di proyek Supabase)
    try {
      const authApi = supabase.auth as unknown as {
        signInAnonymously?: () => Promise<{ data: { session: Session | null }; error: unknown }>;
      };
      if (typeof authApi.signInAnonymously === 'function') {
        const { data, error } = await authApi.signInAnonymously();
        if (!error && data?.session && applySessionToState) {
          await applySessionToState(data.session, false);
          return null;
        }
      }
    } catch {
      // Lanjut ke fallback sesi operator cepat
    }

    // 3. Fallback auto-login langsung ke Dashboard Operator tanpa meminta password
    setQuickOperatorLocalFlag(true);
    setState(createQuickOperatorLocalState());
    return null;
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    return error;
  };

  const signOut = async () => {
    setQuickOperatorLocalFlag(false);
    loginVerificationPending = false;
    heldSessionDuringVerification = null;
    // Langsung kosongkan state UI agar tombol KELUAR merespons instan tanpa jeda jaringan.
    setState({ user: null, session: null, profile: null, isAdmin: false, loading: false });
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network errors — local session already cleared
      }
    }
  };

  const refreshProfile = async () => {
    if (!state.user || state.user.id === 'quick-operator-local') return;
    const { profile, isAdmin } = await fetchProfileAndRole(state.user.id);
    setState((s) => ({ ...s, profile, isAdmin }));
  };

  return { ...state, signIn, signInQuickOperator, signUp, signOut, refreshProfile };
}
