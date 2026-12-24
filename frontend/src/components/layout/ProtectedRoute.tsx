import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../features/auth/AuthContext';
import { LoadingState } from '../ui/Feedback';
import type { Role } from '../../types';

/** Gate for authenticated routes. Frontend guard for UX only — the API enforces access. */
export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingState label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

/** Restrict a route subtree to specific roles (redirects unauthorized users to the dashboard). */
export function RoleRoute({ allow }: { allow: Role[] }) {
  const { user } = useAuth();
  if (user && !allow.includes(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}
