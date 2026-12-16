import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spinner } from '../components/ui/States';
import { useAccess } from '../contexts/AccessContext';
import { useSession } from '../contexts/SessionContext';
import { ForbiddenPage } from '../features/auth/StatusPages';

/** Signed-in users only; remembers where they were going. */
export function RequireAuth() {
  const { user, loading } = useSession();
  const location = useLocation();
  if (loading) return <Spinner label="Checking your session" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

/** Signed-out pages (login, register) bounce signed-in users home. */
export function RedirectIfAuthed() {
  const { user, loading } = useSession();
  const from = (useLocation().state as { from?: string } | null)?.from;
  if (loading) return <Spinner />;
  if (user) return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  return <Outlet />;
}

/** Route-level permission check inside a society. The API enforces it too. */
export function RequirePermission({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { can } = useAccess();
  return anyOf.some((k) => can(k)) ? <>{children}</> : <ForbiddenPage />;
}

export function RequirePlatform({ anyOf, children }: { anyOf: string[]; children: ReactNode }) {
  const { canPlatform } = useSession();
  return anyOf.some(canPlatform) ? <>{children}</> : <ForbiddenPage />;
}
