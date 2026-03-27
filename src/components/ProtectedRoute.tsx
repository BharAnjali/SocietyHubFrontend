import { type ReactElement } from 'react';
import { Navigate } from 'react-router-dom';
import { useAppSelector } from '../app/hooks';

type ProtectedRouteProps = {
  children: ReactElement;
  allow?: string[];
};

export function ProtectedRoute({ children, allow }: ProtectedRouteProps) {
  const { user, token } = useAppSelector((state) => state.auth);

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!allow || allow.length === 0) {
    return children;
  }

  const effectiveRoles = [user.globalRole, user.societyRole].filter(Boolean) as string[];
  const canAccess = allow.some((role) => effectiveRoles.includes(role));

  if (!canAccess) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
}
