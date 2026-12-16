import { CircleDashed, KeyRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { useSession } from '../../contexts/SessionContext';
import { useSocietyProfile } from '../societies/api';

/**
 * The society home. Every block is shown only when the viewer's permissions
 * allow it, so a guard, a treasurer and a resident each see their own page.
 */
export function SocietyDashboard() {
  const { societyId, can, access } = useAccess();
  const { user } = useSession();
  const profile = useSocietyProfile(societyId);
  const firstName = user?.fullName.split(' ')[0];

  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
  const s = profile.data;

  return (
    <>
      <PageHeader
        title={`Hello, ${firstName}`}
        description={s ? `${s.name}, ${s.city}` : <Skeleton className="h-5 w-48" />}
      />

      {can('memberships.view') && s && (
        <dl className="mb-6 grid grid-cols-1 divide-y divide-line rounded-[var(--radius-panel)] border border-line bg-panel sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Stat label="Active members" value={s.activeMembers ?? 0} />
          <Stat
            label="Waiting for approval"
            value={s.pendingRequests ?? 0}
            link={s.pendingRequests ? { to: `/s/${societyId}/members?tab=PENDING`, label: 'Review requests' } : undefined}
          />
          <Stat label="Roles defined" value={s.roleCount ?? 0} link={can('roles.view') ? { to: `/s/${societyId}/roles`, label: 'Manage roles' } : undefined} />
        </dl>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Panel title="About the society" padded>
          {!s ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : (
            <div className="space-y-4">
              {s.description && <p className="max-w-[65ch] text-ink-soft">{s.description}</p>}
              <p className="text-sm text-muted">
                {s.addressLine1}
                {s.addressLine2 ? `, ${s.addressLine2}` : ''}, {s.city}, {s.state} {s.pinCode}
              </p>
              {s.facilities.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Facilities">
                  {s.facilities.map((f) => (
                    <li key={f}>
                      <Badge>{f}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Panel>

        <Panel title="Your access here" padded>
          {access.roles.length === 0 ? (
            <p className="text-sm text-muted">You don’t hold any role yet. An administrator can assign one.</p>
          ) : (
            <ul className="space-y-2">
              {access.roles.map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <KeyRound className="size-4 text-muted" aria-hidden />
                  {r.name}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 border-t border-line pt-4 text-sm text-muted">
            {access.viaPlatformAuthority ? (
              <>You are viewing this society as a platform administrator.</>
            ) : (
              <>Society code {s ? <span className="tabular font-medium text-ink">{s.code}</span> : '…'}. Share it with neighbours so they can request to join.</>
            )}
          </p>
        </Panel>
      </div>

      {!can('memberships.view') && (
        <p className="mt-6 flex items-center gap-2 text-sm text-muted">
          <CircleDashed className="size-4" aria-hidden />
          More of your society — dues, complaints, notices — appears here as those features are switched on.
        </p>
      )}
    </>
  );
}

function Stat({ label, value, link }: { label: string; value: number; link?: { to: string; label: string } }) {
  return (
    <div className="px-5 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 flex items-baseline justify-between gap-3">
        <span className="tabular text-[1.75rem] leading-none font-semibold">{value}</span>
        {link && (
          <Link to={link.to} className="text-sm font-medium text-action hover:underline">
            {link.label}
          </Link>
        )}
      </dd>
    </div>
  );
}

