import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { api } from '../services/api';
import type { DataScope, SocietyAccess } from '../services/types';

export interface AccessValue {
  societyId: string;
  access: SocietyAccess;
  /** Does the user hold this permission in the current society (optionally with a scope)? */
  can: (key: string, scope?: DataScope) => boolean;
  scopes: (key: string) => DataScope[];
}

const AccessContext = createContext<AccessValue | null>(null);

export function useSocietyAccessQuery(societyId: string | undefined) {
  return useQuery({
    queryKey: ['access', 'society', societyId],
    queryFn: async () => (await api.get<SocietyAccess>(`/me/societies/${societyId}/access`)).data,
    enabled: !!societyId,
    staleTime: 15_000,
  });
}

export function buildAccess(societyId: string, access: SocietyAccess): AccessValue {
  const scopes = (key: string) => access.permissions[key] ?? [];
  return {
    societyId,
    access,
    scopes,
    can: (key, scope) => {
      const held = scopes(key);
      if (!held.length) return false;
      if (!scope) return true;
      return held.includes('ALL') || held.includes(scope);
    },
  };
}

/**
 * Permission state for the society in the URL. This drives what the UI shows;
 * the API enforces the same rules independently on every request.
 */
export function AccessProvider({ value, children }: { value: AccessValue; children: ReactNode }) {
  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess(): AccessValue {
  const v = useContext(AccessContext);
  if (!v) throw new Error('useAccess must be used inside a society route');
  return v;
}

export function useCan(key: string, scope?: DataScope): boolean {
  const v = useContext(AccessContext);
  return useMemo(() => (v ? v.can(key, scope) : false), [v, key, scope]);
}

/** Renders children only when the permission is held. */
export function Can({ permission, scope, children, fallback = null }: { permission: string; scope?: DataScope; children: ReactNode; fallback?: ReactNode }) {
  return useCan(permission, scope) ? <>{children}</> : <>{fallback}</>;
}
