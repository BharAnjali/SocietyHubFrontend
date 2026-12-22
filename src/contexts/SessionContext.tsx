import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { api, onSessionExpired, statusOf } from '../services/api';
import type { PlatformAccess, User } from '../services/types';
import { useRealtime } from '../features/notifications/useRealtime';

interface SessionValue {
  user: User | null;
  loading: boolean;
  platform: PlatformAccess | null;
  /** True when the user holds the platform permission (Super Admin holds all). */
  canPlatform: (key: string) => boolean;
  isPlatformUser: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  register: (input: { fullName: string; email: string; mobile?: string; password: string }) => Promise<User>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<unknown>;
}

const SessionContext = createContext<SessionValue | null>(null);

async function fetchMe(): Promise<User | null> {
  try {
    return (await api.get<User>('/me')).data;
  } catch (e) {
    if (statusOf(e) === 401) return null;
    throw e;
  }
}

/**
 * Forget everything cached for a previous session, then record the new user.
 * The 'me' query is kept (only its data replaced): removing it with qc.clear()
 * detached the mounted session observer, so the app never noticed the sign-in
 * and stayed on the login page until a reload.
 */
function startSession(qc: ReturnType<typeof useQueryClient>, user: User) {
  qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
  qc.setQueryData(['me'], user);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: 60_000 });
  const user = me.data ?? null;
  useRealtime(user?.id);
  const platform = useQuery({
    queryKey: ['access', 'platform', user?.id],
    queryFn: async () => (await api.get<PlatformAccess>('/me/access')).data,
    enabled: !!user,
  });

  useEffect(
    () =>
      onSessionExpired(() => {
        // Drop everything cached for the old session, but not the in-flight /me query
        // itself: clearing that would leave it pending forever (fetchMe resolves it to null).
        qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
        if (qc.getQueryState(['me'])?.status === 'success') qc.setQueryData(['me'], null);
      }),
    [qc],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<{ user: User }>('/auth/login', { email, password });
      startSession(qc, data.user);
      return data.user;
    },
    [qc],
  );

  const register = useCallback(
    async (input: { fullName: string; email: string; mobile?: string; password: string }) => {
      const { data } = await api.post<{ user: User }>('/auth/register', input);
      startSession(qc, data.user);
      return data.user;
    },
    [qc],
  );

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      qc.setQueryData(['me'], null);
    }
  }, [qc]);

  const value = useMemo<SessionValue>(() => {
    const p = platform.data ?? null;
    const canPlatform = (key: string) => !!p && (p.grantsAll || p.permissions.includes(key));
    return {
      user,
      loading: me.isPending || (!!user && platform.isPending),
      platform: p,
      canPlatform,
      isPlatformUser: !!p && (p.grantsAll || p.permissions.length > 0),
      signIn,
      register,
      signOut,
      refreshUser: () => qc.invalidateQueries({ queryKey: ['me'] }),
    };
  }, [user, me.isPending, platform.data, platform.isPending, signIn, register, signOut, qc]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const v = useContext(SessionContext);
  if (!v) throw new Error('useSession must be used inside SessionProvider');
  return v;
}
