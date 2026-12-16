import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../components/ui/Badge';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Spinner } from '../../components/ui/States';
import { api } from '../../services/api';
import { timeAgo } from '../../utils/format';

interface Dashboard {
  societies: { total: number; active: number; suspended: number };
  users: { total: number; active: number; newLast30Days: number };
  memberships: { active: number; pending: number };
  recentSocieties: { id: string; name: string; code: string; city: string; status: string; createdAt: string }[];
  recentUsers: { id: string; fullName: string; email: string; createdAt: string }[];
  registrationsByMonth: { month: string; users: number }[];
  topSocieties: { id: string; name: string; code: string; members: number }[];
}

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });

export function PlatformDashboard() {
  const d = useQuery({ queryKey: ['platform-dashboard'], queryFn: async () => (await api.get<Dashboard>('/platform/dashboard')).data });
  if (d.isPending) return <Spinner />;
  if (d.isError) return <ErrorState error={d.error} onRetry={() => void d.refetch()} />;
  const x = d.data;
  const stats = [
    { label: 'Societies', value: x.societies.total, note: `${x.societies.active} active, ${x.societies.suspended} suspended` },
    { label: 'Registered people', value: x.users.total, note: `${x.users.newLast30Days} joined in the last 30 days` },
    { label: 'Active memberships', value: x.memberships.active, note: `${x.memberships.pending} waiting for approval` },
  ];
  return (
    <>
      <PageHeader title="Platform overview" description="How SocietyHub is being used across every society." />
      <dl className="mb-6 grid grid-cols-1 divide-y divide-line rounded-[var(--radius-panel)] border border-line bg-panel sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stats.map((s) => (
          <div key={s.label} className="px-5 py-4">
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="mt-1 tabular text-[1.75rem] leading-none font-semibold">{s.value}</dd>
            <dd className="mt-2 text-sm text-muted">{s.note}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="New accounts per month" padded>
          <div className="h-56" role="img" aria-label={`New accounts per month: ${x.registrationsByMonth.map((r) => `${monthLabel(r.month)} ${r.users}`).join(', ')}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={x.registrationsByMonth} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap="30%">
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 13 }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 13 }} />
                <Tooltip
                  cursor={{ fill: 'var(--color-wash)' }}
                  labelFormatter={(m) => monthLabel(String(m))}
                  formatter={(v) => [v, 'New accounts']}
                  contentStyle={{ borderRadius: 8, border: '1px solid var(--color-line)', color: 'var(--color-ink)' }}
                />
                <Bar dataKey="users" fill="var(--color-action)" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Largest societies">
          <ol className="divide-y divide-line">
            {x.topSocieties.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <Link to={`/s/${s.id}`} className="min-w-0 truncate font-medium hover:text-action hover:underline">
                  {s.name} <span className="font-normal text-muted tabular">{s.code}</span>
                </Link>
                <span className="text-sm text-muted tabular">{s.members} members</span>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Recently registered societies">
          <ul className="divide-y divide-line">
            {x.recentSocieties.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{s.name}</p>
                  <p className="text-sm text-muted">{s.city}, {timeAgo(s.createdAt)}</p>
                </div>
                <StatusBadge status={s.status} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Newest accounts">
          <ul className="divide-y divide-line">
            {x.recentUsers.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{u.fullName}</p>
                  <p className="truncate text-sm text-muted">{u.email}</p>
                </div>
                <span className="shrink-0 text-sm text-muted">{timeAgo(u.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
