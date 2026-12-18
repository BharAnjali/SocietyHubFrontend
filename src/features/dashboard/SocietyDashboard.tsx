import { CircleDashed, KeyRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { useSession } from '../../contexts/SessionContext';
import { useAnnouncements } from '../announcements/api';
import { useElections } from '../elections/api';
import { useBills } from '../finance/api';
import { formatINR } from '../../utils/money';
import { usePropertySummary, useFlats } from '../flats/api';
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

      {can('flats.view', 'ALL') && <PropertyStrip societyId={societyId} />}
      {can('flats.view') && !can('flats.view', 'ALL') && <MyHome societyId={societyId} />}

      {can('maintenance.view') && !can('maintenance.view', 'ALL') && <DuesCard societyId={societyId} />}
      {can('elections.cast_vote') && <OpenVotes societyId={societyId} />}
      {can('announcements.view') && <LatestNotices societyId={societyId} />}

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
          Dues, complaints and notices appear here as those features are switched on.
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


function PropertyStrip({ societyId }: { societyId: string }) {
  const p = usePropertySummary(societyId);
  if (!p.data || p.data.flats.total === 0) return null;
  const f = p.data.flats;
  const occupied = f.ownerOccupied + f.rented;
  return (
    <dl className="mb-6 grid grid-cols-2 divide-line rounded-[var(--radius-panel)] border border-line bg-panel sm:grid-cols-4 sm:divide-x [&>div]:border-line max-sm:[&>div:nth-child(n+3)]:border-t">
      <Stat label="Flats" value={f.total} link={{ to: `/s/${societyId}/flats`, label: `${p.data.towers} towers` }} />
      <Stat label="Occupied" value={occupied} link={{ to: `/s/${societyId}/flats`, label: `${f.rented} rented` }} />
      <Stat label="Vacant" value={f.vacant} />
      <Stat
        label="Residents"
        value={p.data.residents.residents}
        link={p.data.residents.pendingVerification ? { to: `/s/${societyId}/residents`, label: `${p.data.residents.pendingVerification} to verify` } : undefined}
      />
    </dl>
  );
}

function MyHome({ societyId }: { societyId: string }) {
  const flats = useFlats(societyId, { limit: 5 });
  if (!flats.data) return null;
  return (
    <Panel title="Your home" className="mb-6">
      {flats.data.items.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted">You’re not linked to a flat yet. Ask the society office to add you to your flat.</p>
      ) : (
        <ul className="divide-y divide-line">
          {flats.data.items.map((f) => (
            <li key={f.id}>
              <Link to={`/s/${societyId}/flats/${f.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-page">
                <span>
                  <span className="font-semibold tabular">Flat {f.number}</span>
                  <span className="block text-sm text-muted">{f.towerName}, {f.floorLabel.toLowerCase()}, {f.residentCount} {f.residentCount === 1 ? 'resident' : 'residents'}</span>
                </span>
                <span className="text-sm font-medium text-action">Open</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function OpenVotes({ societyId }: { societyId: string }) {
  const e = useElections(societyId);
  const open = (e.data ?? []).filter((x) => x.status === 'ACTIVE' && x.amEligible && x.myUnitsVoted === 0);
  if (!open.length) return null;
  return (
    <div role="status" className="mb-6 flex flex-col gap-2 rounded-[var(--radius-panel)] border border-action/30 bg-action-soft px-5 py-4">
      {open.map((x) => (
        <p key={x.id} className="flex flex-wrap items-center justify-between gap-3">
          <span><span className="font-semibold">Your vote is open:</span> {x.title}</span>
          <Link to={`/s/${societyId}/elections/${x.id}`} className="text-sm font-semibold text-action hover:underline">Vote now</Link>
        </p>
      ))}
    </div>
  );
}

function LatestNotices({ societyId }: { societyId: string }) {
  const a = useAnnouncements(societyId, 'PUBLISHED', 3);
  if (!a.data?.items.length) return null;
  return (
    <Panel title="Latest notices" className="mb-6" actions={<Link to={`/s/${societyId}/announcements`} className="text-sm font-medium text-action hover:underline">All notices</Link>}>
      <ul className="divide-y divide-line">
        {a.data.items.map((n) => (
          <li key={n.id} className="px-4 py-3">
            <p className="font-medium">{n.title}</p>
            <p className="line-clamp-2 text-sm text-muted">{n.body}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function DuesCard({ societyId }: { societyId: string }) {
  const bills = useBills(societyId, { status: 'OPEN', limit: 50 });
  const due = (bills.data?.items ?? []).reduce((s, b) => s + b.outstandingPaise, 0);
  const overdue = (bills.data?.items ?? []).some((b) => b.overdue);
  if (!bills.data || due === 0) return null;
  return (
    <div className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border px-5 py-4 ${overdue ? 'border-bad/30 bg-bad-soft' : 'border-line bg-panel'}`}>
      <p><span className="font-semibold">{overdue ? 'Overdue maintenance:' : 'Maintenance due:'}</span> <span className="tabular">{formatINR(due, true)}</span></p>
      <Link to={`/s/${societyId}/dues`} className="text-sm font-semibold text-action hover:underline">View and pay</Link>
    </div>
  );
}
