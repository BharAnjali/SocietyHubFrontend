import { Navigate } from 'react-router-dom';
import { Spinner } from '../../components/ui/States';
import { useSession } from '../../contexts/SessionContext';
import { LAST_SOCIETY_KEY, useMySocieties } from './api';

/** "/" sends people where they most likely want to be. */
export function HomeRedirect() {
  const { isPlatformUser } = useSession();
  const mine = useMySocieties();
  if (mine.isPending) return <Spinner />;
  const active = (mine.data ?? []).filter((m) => m.status === 'ACTIVE' && m.societyStatus === 'ACTIVE');
  const last = localStorage.getItem(LAST_SOCIETY_KEY);
  const target = active.find((m) => m.societyId === last) ?? active[0];
  if (target) return <Navigate to={`/s/${target.societyId}`} replace />;
  if (isPlatformUser) return <Navigate to="/platform" replace />;
  return <Navigate to="/societies" replace />;
}
