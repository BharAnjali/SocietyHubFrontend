import { ShieldAlert } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';
import { SocietyPlaque } from '../components/layout/SocietyPlaque';
import { EmptyState, ErrorState, Spinner } from '../components/ui/States';
import { AccessProvider, buildAccess, useSocietyAccessQuery } from '../contexts/AccessContext';
import { SOCIETY_NAV, visibleGroups } from '../features/navigation';
import { LAST_SOCIETY_KEY, useMySocieties } from '../features/societies/api';
import { statusOf } from '../services/api';
import { AppShell } from './AppShell';

/** Everything under /s/:societyId: loads the user's access for that society. */
export function SocietyLayout() {
  const { societyId = '' } = useParams();
  const accessQ = useSocietyAccessQuery(societyId);
  const mine = useMySocieties();
  const membership = mine.data?.find((m) => m.societyId === societyId);

  useEffect(() => {
    if (accessQ.data && !accessQ.data.viaPlatformAuthority) localStorage.setItem(LAST_SOCIETY_KEY, societyId);
  }, [accessQ.data, societyId]);

  const value = useMemo(() => (accessQ.data ? buildAccess(societyId, accessQ.data) : null), [accessQ.data, societyId]);

  if (accessQ.isPending) return <Spinner label="Loading society" />;
  if (accessQ.isError || !value) {
    const s = statusOf(accessQ.error);
    return (
      <div className="grid min-h-dvh place-items-center bg-page p-6">
        {s === 403 || s === 404 ? (
          <EmptyState
            icon={ShieldAlert}
            title="You’re not an active member of this society"
            action={
              <Link to="/societies" className="font-medium text-action hover:underline">
                See your societies
              </Link>
            }
          >
            Your membership may be pending, suspended or ended, or the society may be suspended.
          </EmptyState>
        ) : (
          <ErrorState error={accessQ.error} onRetry={() => void accessQ.refetch()} />
        )}
      </div>
    );
  }

  const groups = visibleGroups(SOCIETY_NAV, (k, s) => value.can(k, s));
  const society = value.access.society!;
  return (
    <AccessProvider value={value}>
      <AppShell
        base={`/s/${societyId}`}
        groups={groups}
        plaque={<SocietyPlaque current={{ id: society.id, name: society.name, code: membership?.societyCode ?? 'Administrative access' }} />}
        banner={
          value.access.viaPlatformAuthority ? (
            <div role="status" className="bg-warn-soft px-4 py-2 text-center text-sm text-warn sm:px-6">
              <ShieldAlert className="mr-1.5 inline size-4 align-[-3px]" aria-hidden />
              Administrative access to {society.name}. Opening private records is recorded in the audit log.
            </div>
          ) : undefined
        }
      >
        <Outlet />
      </AppShell>
    </AccessProvider>
  );
}
