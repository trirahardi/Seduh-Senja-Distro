import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isSupabaseConfigured, supabase, SUPABASE_CONFIG_ERROR } from '../lib/supabase';

const AuthContext = createContext(null);

function buildFallbackProfile(authUser) {
  return {
    id: authUser.id,
    nama:
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.name ||
      authUser.email?.split('@')[0] ||
      'Staf',
    email: authUser.email || '',
    role: null,
    is_active: false,
    is_fallback: true,
  };
}

function runWithTimeout(promise, timeoutMs) {
  let timerId = null;
  const timeoutPromise = new Promise((resolve) => {
    timerId = window.setTimeout(() => resolve({ timedOut: true }), timeoutMs);
  });

  return Promise.race([
    promise
      .then((result) => ({ timedOut: false, result }))
      .catch((error) => ({ timedOut: false, error })),
    timeoutPromise,
  ]).finally(() => {
    if (timerId) window.clearTimeout(timerId);
  });
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState(false);

  const isMountedRef = useRef(true);
  const sessionRef = useRef(null);
  const profileRef = useRef(null);
  const inFlightProfileRef = useRef(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const fetchUserProfile = useCallback(
    async (authUser, { retries = 2, silent = false, timeoutMs = 4000 } = {}) => {
      if (!authUser || !isSupabaseConfigured) {
        inFlightProfileRef.current = null;
        if (isMountedRef.current) {
          setProfile(null);
          setProfileLoading(false);
        }
        return null;
      }

      // Gabungkan request profil paralel untuk user yang sama agar tidak saling membatalkan.
      if (inFlightProfileRef.current?.userId === authUser.id) {
        return inFlightProfileRef.current.promise;
      }

      if (!silent && isMountedRef.current) {
        setProfileLoading(true);
      }

      const task = (async () => {
        try {
          const deadline = Date.now() + timeoutMs;
          let attempt = 0;
          let loaded = null;

          while (attempt <= retries) {
            const remainingMs = deadline - Date.now();
            if (remainingMs <= 0) break;

            const outcome = await runWithTimeout(
              supabase
                .from('users')
                .select('id, nama, email, role, is_active, created_at')
                .eq('id', authUser.id)
                .maybeSingle(),
              remainingMs
            );

            if (outcome.timedOut || outcome.error || outcome.result?.error) {
              break;
            }

            if (outcome.result?.data) {
              loaded = outcome.result.data;
              break;
            }

            if (attempt < retries && deadline - Date.now() > 350) {
              await new Promise((resolve) => window.setTimeout(resolve, 300));
            }
            attempt += 1;
          }

          const resolvedProfile = loaded || buildFallbackProfile(authUser);
          if (isMountedRef.current) {
            setProfile(resolvedProfile);
          }
          return resolvedProfile;
        } catch {
          const fallback = buildFallbackProfile(authUser);
          if (isMountedRef.current) {
            setProfile(fallback);
          }
          return fallback;
        } finally {
          if (inFlightProfileRef.current?.promise === task) {
            inFlightProfileRef.current = null;
          }
          if (isMountedRef.current) {
            setProfileLoading(false);
          }
        }
      })();

      inFlightProfileRef.current = { userId: authUser.id, promise: task };
      return task;
    },
    []
  );

  useEffect(() => {
    isMountedRef.current = true;

    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      setProfileLoading(false);
      return undefined;
    }

    let initialized = false;
    let deferredTimer = null;
    let fallbackInitTimer = null;

    function applySession(event, nextSession) {
      if (!isMountedRef.current) return;
      initialized = true;

      if (deferredTimer) {
        window.clearTimeout(deferredTimer);
        deferredTimer = null;
      }

      if (event === 'SIGNED_OUT' || !nextSession?.user) {
        inFlightProfileRef.current = null;
        sessionRef.current = null;
        setSession(null);
        setProfile(null);
        setProfileLoading(false);
        setAuthLoading(false);
        return;
      }

      sessionRef.current = nextSession;
      setSession(nextSession);
      setAuthLoading(false);

      const isSameLoadedUser = profileRef.current?.id === nextSession.user.id;
      if (event === 'TOKEN_REFRESHED' && isSameLoadedUser) {
        deferredTimer = window.setTimeout(() => {
          fetchUserProfile(nextSession.user, { retries: 0, silent: true, timeoutMs: 3000 });
        }, 0);
        return;
      }

      if (!isSameLoadedUser) {
        setProfileLoading(true);
      }

      // Tunda query database ke tick berikutnya agar tidak menahan lock internal Supabase Auth v2.
      deferredTimer = window.setTimeout(() => {
        fetchUserProfile(nextSession.user, {
          retries: event === 'SIGNED_IN' ? 2 : 0,
          silent: isSameLoadedUser,
          timeoutMs: 4000,
        });
      }, 0);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      applySession(event, nextSession);
    });

    fallbackInitTimer = window.setTimeout(async () => {
      if (!isMountedRef.current || initialized) return;
      try {
        const { data } = await supabase.auth.getSession();
        if (!isMountedRef.current || initialized) return;
        applySession('INITIAL_SESSION', data?.session || null);
      } catch {
        if (isMountedRef.current) {
          setAuthLoading(false);
          setProfileLoading(false);
        }
      }
    }, 800);

    return () => {
      isMountedRef.current = false;
      inFlightProfileRef.current = null;
      if (deferredTimer) window.clearTimeout(deferredTimer);
      if (fallbackInitTimer) window.clearTimeout(fallbackInitTimer);
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  const signIn = useCallback(
    async ({ email, password }) => {
      if (!isSupabaseConfigured) {
        throw new Error(SUPABASE_CONFIG_ERROR);
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      sessionRef.current = data.session;
      setSession(data.session);
      const loadedProfile = data.user
        ? await fetchUserProfile(data.user, { retries: 2, timeoutMs: 4000 })
        : null;
      return { user: data.user, profile: loadedProfile };
    },
    [fetchUserProfile]
  );

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured) {
      throw new Error(SUPABASE_CONFIG_ERROR);
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (error) throw error;
    return data;
  }, []);

  const signOut = useCallback(async () => {
    inFlightProfileRef.current = null;
    if (!isSupabaseConfigured) {
      sessionRef.current = null;
      setSession(null);
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    sessionRef.current = null;
    setSession(null);
    setProfile(null);
    setProfileLoading(false);
  }, []);

  const refreshProfile = useCallback(
    async (authUserOverride, options) => {
      const targetUser = authUserOverride || sessionRef.current?.user;
      if (!targetUser) return null;
      return fetchUserProfile(targetUser, options);
    },
    [fetchUserProfile]
  );

  const value = useMemo(() => {
    const user = session?.user || null;
    const role = profile?.role || null;
    const isActive = Boolean(profile?.is_active);
    return {
      session,
      user,
      profile,
      role,
      isActive,
      isAdmin: Boolean(user && isActive && role === 'admin'),
      loading: authLoading || profileLoading,
      signIn,
      signInWithGoogle,
      signOut,
      refreshProfile,
    };
  }, [
    session,
    profile,
    authLoading,
    profileLoading,
    signIn,
    signInWithGoogle,
    signOut,
    refreshProfile,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
