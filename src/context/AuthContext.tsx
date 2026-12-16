import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import type { Profile } from '../types';

interface AuthValue {
  loading: boolean;
  user: { id: string; email: string } | null;
  profile: Profile | null;
  isAdmin: boolean;
  isSeller: boolean;
  canSell: boolean;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    username: string;
    display_name?: string;
    country?: string;
    currency?: string;
    locale?: string;
    role?: 'buyer' | 'seller';
  }) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const refresh = useCallback(async () => {
    const session = await api.auth.getSession();
    setUser(session);
    if (session) {
      const p = await api.profile.get(session.id);
      setProfile(p);
    } else {
      setProfile(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
    const unsubscribe = api.auth.onAuthChange((nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        void api.profile.get(nextUser.id).then(setProfile);
      } else {
        setProfile(null);
      }
    });
    return unsubscribe;
  }, [refresh]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await api.auth.signIn(email, password);
      await refresh();
    },
    [refresh],
  );

  const signUp = useCallback<AuthValue['signUp']>(
    async (input) => {
      await api.auth.signUp(input);
      // Supabase may require email confirmation before a session exists.
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    await api.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const updateProfile = useCallback<AuthValue['updateProfile']>(
    async (patch) => {
      if (!user) return;
      const updated = await api.profile.update(user.id, patch);
      setProfile(updated);
    },
    [user],
  );

  const value = useMemo<AuthValue>(() => {
    const role = profile?.role ?? 'buyer';
    const sellerApproved =
      profile?.seller_status === 'approved' || profile?.seller_status === 'pending';
    return {
      loading,
      user,
      profile,
      isAdmin: role === 'admin',
      isSeller: role === 'seller' && sellerApproved,
      canSell: role === 'seller',
      refresh,
      signIn,
      signUp,
      signOut,
      updateProfile,
    };
  }, [loading, user, profile, refresh, signIn, signUp, signOut, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
