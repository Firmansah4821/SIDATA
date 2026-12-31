import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import {
  QUICK_OPERATOR_USERNAME,
  getAppIdentity,
  syncAppIdentityFromRemote,
} from '@/lib/app-identity';
import type { User, Session } from '@supabase/supabase-js';

// ── Gerbang verifikasi peran login ──────────────────────────────────────
// Selama signIn() memverifikasi peran, listener onAuthStateChange menahan
// sesi (tidak memperbarui state) agar halaman tidak berpindah/berkedip ke
// Operator sebelum peran Admin selesai diverifikasi. Sesi diterapkan tepat
// satu kali secara atomik sebelum gerbang dibuka kembali.
let loginVerificationPending = false;
let heldSessionDuringVerification: Session | null = null;
let applySessionToState:
  | ((session: Session, knownIsAdmin?: boolean, knownProfile?: Profile) => Promise<void>)
  | null = null;

const QUICK_OPERATOR_LOCAL_SESSION_KEY = 'sidata_quick_operator_session_v1';
const VERIFIED_ROLE_CACHE_KEY = 'sidata_verified_role_v1';
const verifiedRoleMemory = new Map<string, boolean>();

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

function readCachedIsAdmin(userId: string): boolean | undefined {
  if (verifiedRoleMemory.has(userId)) {
    return verifiedRoleMemory.get(userId);
  }
  try {
    if (typeof sessionStorage === 'undefined') return undefined;
    const raw = sessionStorage.getItem(VERIFIED_ROLE_CACHE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { userId?: string; isAdmin?: boolean };
    if (parsed?.userId === userId && typeof parsed.isAdmin === 'boolean') {
      verifiedRoleMemory.set(userId, parsed.isAdmin);
      return parsed.isAdmin;
    }
  } catch {
    // Ignore storage errors
  }
  return undefined;
}

function writeCachedIsAdmin(userId: string, isAdmin: boolean): void {
  verifiedRoleMemory.set(userId, isAdmin);
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(VERIFIED_ROLE_CACHE_KEY, JSON.stringify({ userId, isAdmin }));
  } catch {
    // Ignore storage errors
  }
}

function clearCachedIsAdmin(): void {
  verifiedRoleMemory.clear();
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(VERIFIED_ROLE_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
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
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(QUICK_OPERATOR_LOCAL_SESSION_KEY) === '1'
    );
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

  // Sequence counter agar respons lambat/usang dari event lama tidak pernah menimpa state peran terbaru
  const authSeqRef = useRef(0);

  const fetchProfile = useCallback(async (userId: string): Promise<Profile> => {
    try {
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
    } catch {
      return { full_name: null, jabatan: null, username: null, avatar_url: null };
    }
  }, []);

  /**
   * Memverifikasi peran user dari tabel user_roles.
   * Jika baru saja login di jaringan mobile dan query pertama sempat gagal/kosong karena
   * propagasi token JWT yang tertunda sepersekian detik, lakukan 1x retry singkat (250ms)
   * sebelum menyimpulkan peran non-admin agar Admin tidak pernah berkedip ke halaman Operator.
   */
  const fetchRoleVerified = useCallback(
    async (userId: string, allowRetry = true): Promise<{ isAdmin: boolean; verified: boolean }> => {
      const queryOnce = async () => {
        const res = await supabase.from('user_roles').select('role').eq('user_id', userId);
        return {
          rows: Array.isArray(res.data) ? res.data : [],
          error: res.error,
        };
      };

      try {
        let first = await queryOnce();
        if (allowRetry && (first.error || first.rows.length === 0)) {
          await new Promise((r) => setTimeout(r, 250));
          first = await queryOnce();
        }
        if (first.error) {
          const cached = readCachedIsAdmin(userId);
          return { isAdmin: cached ?? false, verified: cached !== undefined };
        }
        const isAdmin = first.rows.some((r) => r.role === 'admin');
        writeCachedIsAdmin(userId, isAdmin);
        return { isAdmin, verified: true };
      } catch {
        const cached = readCachedIsAdmin(userId);
        return { isAdmin: cached ?? false, verified: cached !== undefined };
      }
    },
    []
  );

  const fetchProfileAndRole = useCallback(
    async (userId: string, knownIsAdmin?: boolean, knownProfile?: Profile) => {
      if (knownIsAdmin !== undefined && knownProfile !== undefined) {
        writeCachedIsAdmin(userId, knownIsAdmin);
        return { profile: knownProfile, isAdmin: knownIsAdmin };
      }

      if (knownIsAdmin !== undefined) {
        writeCachedIsAdmin(userId, knownIsAdmin);
        return { profile: await fetchProfile(userId), isAdmin: knownIsAdmin };
      }

      const [profile, roleResult] = await Promise.all([
        knownProfile !== undefined ? Promise.resolve(knownProfile) : fetchProfile(userId),
        fetchRoleVerified(userId, true),
      ]);

      return { profile, isAdmin: roleResult.isAdmin };
    },
    [fetchProfile, fetchRoleVerified]
  );

  useEffect(() => {
    let mounted = true;
    let initialResolved = false;

    const setUnauthed = () => {
      if (!mounted) return;
      authSeqRef.current += 1;
      if (readQuickOperatorLocalFlag() && getAppIdentity().quickOperatorEnabled) {
        setState(createQuickOperatorLocalState());
        return;
      }
      setState({ user: null, session: null, profile: null, isAdmin: false, loading: false });
    };

    const setAuthed = async (
      session: Session,
      knownIsAdmin?: boolean,
      knownProfile?: Profile
    ) => {
      const seq = ++authSeqRef.current;

      // Fast path: jika peran & profil sudah diverifikasi (mis. langsung dari signIn),
      // terapkan secara sinkron-atomik tanpa jeda jaringan tambahan.
      if (knownIsAdmin !== undefined && knownProfile !== undefined) {
        writeCachedIsAdmin(session.user.id, knownIsAdmin);
        if (!mounted || seq !== authSeqRef.current) return;
        setState({
          user: session.user,
          session,
          profile: knownProfile,
          isAdmin: knownIsAdmin,
          loading: false,
        });
        return;
      }

      try {
        const profileTimeout = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('profile_timeout')), 12000)
        );

        const { profile, isAdmin } = await Promise.race([
          fetchProfileAndRole(session.user.id, knownIsAdmin, knownProfile),
          profileTimeout,
        ]);

        if (!mounted || seq !== authSeqRef.current) return;
        setState({ user: session.user, session, profile, isAdmin, loading: false });
      } catch {
        if (!mounted || seq !== authSeqRef.current) return;
        // Jangan pernah menurunkan peran Admin menjadi false secara membabi buta saat timeout jaringan!
        const preservedIsAdmin = knownIsAdmin ?? readCachedIsAdmin(session.user.id);
        setState((prev) => ({
          user: session.user,
          session,
          profile: knownProfile ?? (prev.user?.id === session.user.id ? prev.profile : null),
          isAdmin:
            preservedIsAdmin !== undefined
              ? preservedIsAdmin
              : prev.user?.id === session.user.id
                ? prev.isAdmin
                : false,
          loading: false,
        }));
      }
    };

    applySessionToState = setAuthed;

    const safetyTimer = setTimeout(() => {
      if (!mounted) return;
      setState((s) => ({ ...s, loading: false }));
    }, 10000);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (session?.user) {
        // Tahan sesi selama verifikasi peran login masih berjalan agar tidak pernah berkedip ke Operator.
        if (loginVerificationPending) {
          heldSessionDuringVerification = session;
          return;
        }
        // Jika event TOKEN_REFRESHED datang untuk user yang sudah aktif & terverifikasi,
        // perbarui objek session tanpa mereset peran atau memicu loading ulang.
        if (event === 'TOKEN_REFRESHED') {
          const cachedRole = readCachedIsAdmin(session.user.id);
          if (cachedRole !== undefined) {
            setState((prev) =>
              prev.user?.id === session.user.id
                ? { ...prev, user: session.user, session, isAdmin: cachedRole, loading: false }
                : prev
            );
            return;
          }
        }
        initialResolved = true;
        void setAuthed(session);
      } else {
        if (loginVerificationPending) return;
        initialResolved = true;
        heldSessionDuringVerification = null;
        clearCachedIsAdmin();
        setUnauthed();
      }
    });

    const init = async () => {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('session_timeout')), 8000)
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

        // Jika login sedang berjalan atau onAuthStateChange sudah memproses sesi awal, jangan timpa!
        if (loginVerificationPending) return;

        if (error || !session?.user) {
          if (!initialResolved) setUnauthed();
          return;
        }

        if (!initialResolved) {
          initialResolved = true;
          await setAuthed(session);
        }
      } catch {
        if (!initialResolved && !loginVerificationPending) {
          setUnauthed();
        }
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
      const cleanUsername = username.trim();
      // Lewati RPC bila input sudah berbentuk email untuk menghemat 1 round-trip di jaringan mobile
      let loginEmail = cleanUsername;
      if (!cleanUsername.includes('@')) {
        const { data: email, error: rpcError } = await supabase.rpc('get_email_by_username', {
          _username: cleanUsername,
        });
        if (!rpcError && typeof email === 'string' && email) {
          loginEmail = email;
        }
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });
      if (error || !data.user) return error;

      // Verifikasi peran & profil SECARA PARALEL sebelum navigasi agar lebih cepat & tidak pernah berkedip ke Operator
      const [profile, roleResult] = await Promise.all([
        fetchProfile(data.user.id),
        fetchRoleVerified(data.user.id, true),
      ]);
      const isAdminUser = roleResult.isAdmin;

      // Gunakan session langsung dari respons signIn / event tertahan tanpa extra getSession() bila sudah ada
      let session = heldSessionDuringVerification ?? data.session ?? null;
      heldSessionDuringVerification = null;
      if (!session) {
        const { data: current } = await supabase.auth.getSession();
        session = current.session;
      }

      // Terapkan state SEBELUM membuka gerbang loginVerificationPending agar tidak ada celah race condition
      if (session && applySessionToState) {
        await applySessionToState(session, isAdminUser, profile);
      }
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
    clearCachedIsAdmin();
    loginVerificationPending = false;
    heldSessionDuringVerification = null;
    authSeqRef.current += 1;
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
