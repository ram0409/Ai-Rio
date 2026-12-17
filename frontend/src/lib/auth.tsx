'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { post, refreshSession, setAccessToken, setSignedOutHandler } from './api';
import type { User } from './types';

interface AuthState {
  /** undefined while the session is being restored. */
  user: User | null | undefined;
  signIn: (email: string, password: string) => Promise<User>;
  signUp: (input: { fullName: string; email: string; password: string }) => Promise<User>;
  signOut: () => Promise<void>;
  setUser: (user: User | null) => void;
}

const Context = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const queries = useQueryClient();

  useEffect(() => {
    setSignedOutHandler(() => setUser(null));
    refreshSession().then(setUser, () => setUser(null));
  }, []);

  const start = useCallback(
    async (path: string, body: unknown) => {
      const { data } = await post<{ accessToken: string; user: User }>(path, body);
      queries.clear();
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    },
    [queries],
  );

  const value = useMemo<AuthState>(
    () => ({
      user,
      setUser,
      signIn: (email, password) => start('/auth/login', { email, password }),
      signUp: (input) =>
        start('/auth/register', { ...input, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      signOut: async () => {
        await window.healthmate?.disconnect();
        await post('/auth/logout').catch(() => undefined);
        setAccessToken(null);
        queries.clear();
        setUser(null);
      },
    }),
    [user, start, queries],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth() {
  const context = useContext(Context);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
