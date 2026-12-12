import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AdminRecord } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  admin: AdminRecord | null;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchAdminRecord(userId: string): Promise<{
  admin: AdminRecord | null;
  error: string | null;
}> {
  if (!supabase) {
    return { admin: null, error: 'Supabase client is not configured.' };
  }

  const { data, error } = await supabase
    .from('admins')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    const detail = error.code ? `${error.code}: ${error.message}` : error.message;
    return {
      admin: null,
      error: `Could not verify admin permissions (${detail}).`,
    };
  }

  if (!data) {
    return {
      admin: null,
      error: 'Access denied. This account is not registered as a gym admin.',
    };
  }

  return { admin: data, error: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [admin, setAdmin] = useState<AdminRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const handlingSignInRef = useRef<boolean>(false);

  const verifyAndSetSession = useCallback(async (nextSession: Session | null) => {
    if (!nextSession) {
      setSession(null);
      setAdmin(null);
      setLoading(false);
      return;
    }

    const { admin: verifiedAdmin, error } = await fetchAdminRecord(nextSession.user.id);
    if (!verifiedAdmin) {
      if (supabase) {
        await supabase.auth.signOut();
      }
      setSession(null);
      setAdmin(null);
      setAuthError(error);
      setLoading(false);
      return;
    }

    setSession(nextSession);
    setAdmin(verifiedAdmin);
    setAuthError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return () => {
        mounted = false;
      };
    }

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setAuthError('Unable to restore your session. Please sign in again.');
          setSession(null);
          setAdmin(null);
          setLoading(false);
          return;
        }
        void verifyAndSetSession(data.session);
      })
      .catch(() => {
        if (!mounted) return;
        setAuthError('Unable to reach authentication service.');
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setSession(null);
        setAdmin(null);
        setLoading(false);
        return;
      }
      if (event === 'TOKEN_REFRESHED' && nextSession) {
        setSession(nextSession);
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && !handlingSignInRef.current) {
        setTimeout(() => {
          if (mounted && !handlingSignInRef.current) {
            void verifyAndSetSession(nextSession);
          }
        }, 0);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [verifyAndSetSession]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      if (!supabase) {
        return {
          error:
            'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.',
        };
      }

      setAuthError(null);
      handlingSignInRef.current = true;

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          return { error: error.message || 'Invalid email or password.' };
        }

        if (!data.session) {
          return { error: 'Authentication succeeded but no session was returned.' };
        }

        const { admin: verifiedAdmin, error: adminErr } = await fetchAdminRecord(
          data.session.user.id,
        );

        if (!verifiedAdmin) {
          await supabase.auth.signOut();
          setSession(null);
          setAdmin(null);
          return { error: adminErr ?? 'Access denied. Admin account required.' };
        }

        setSession(data.session);
        setAdmin(verifiedAdmin);
        return { error: null };
      } finally {
        handlingSignInRef.current = false;
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setAdmin(null);
    setAuthError(null);
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        admin,
        loading,
        authError,
        signIn,
        signOut,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
