/**
 * Auth context. Loads/refreshes session on mount and exposes user + profile + role.
 */
import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';

import {
  loadSession,
  onAuthChange,
  signIn as supaSignIn,
  signOut as supaSignOut,
  signUp as supaSignUp,
  SupabaseSession,
} from './supabase';
import { getMyProfile } from './db';
import type { Profile } from './types';

interface AuthContextValue {
  session: SupabaseSession | null;
  profile: Profile | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName?: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async (userId: string) => {
    try {
      const p = await getMyProfile(userId);
      setProfile(p);
    } catch (e) {
      console.warn('[auth] profile fetch failed', e);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const s = await loadSession();
      if (!mounted) return;
      setSession(s);
      if (s?.user?.id) await fetchProfile(s.user.id);
      setLoading(false);
    })();
    const unsub = onAuthChange(async (s) => {
      setSession(s);
      if (s?.user?.id) await fetchProfile(s.user.id);
      else setProfile(null);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [fetchProfile]);

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) await fetchProfile(session.user.id);
  }, [session, fetchProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    await supaSignIn(email, password);
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName?: string) => {
    await supaSignUp(email, password, fullName);
  }, []);

  const signOut = useCallback(async () => {
    await supaSignOut();
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      loading,
      isAdmin: profile?.role === 'admin',
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [session, profile, loading, signIn, signUp, signOut, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
