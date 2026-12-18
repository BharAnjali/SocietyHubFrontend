import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Input } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR } from '../../utils/money';

interface Report {
  range: { from: string; to: string };
  billedPaise: number; collectedPaise: number; expensesPaise: number; netPaise: number; outstandingPaise: number; flatsWithDues: number;
  overdue: { bills: number; paise: number }; pendingVerification: { payments: number; paise: number };
  monthly: { month: string; billedPaise: number; collectedPaise: number; expensesPaise: number }[];
  expensesByCategory: { category: string; paise: number }[];
  topDues: { flatId: string; flatNumber: string; balancePaise: number; oldestDue: string | null }[];
}

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
const fyStart = () => { const d = new Date(); const y = d.getUTCMonth() < 3 ? d.getUTCFullYear() - 1 : d.getUTCFullYear(); return `${y}-04-01`; };

/** One measure per chart (collections; spending by category): no dual axes, no colour-coded series to decode. */
export function FinanceOverview() {
  const { societyId } = useAccess();
  const [from, setFrom] = useState(fyStart());
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const r = useQuery({ queryKey: ['finance', societyId, 'report', from, to], queryFn: async () => (await api.get<Report>(`/societies/${societyId}/reports/finance`, { params: { from, to } })).data });
  return (
    <>
      <PageHeader title="Finance overview" description="Money in, money out and what is still owed."
        actions={<div className="flex items-center gap-2 text-sm text-muted"><Input type="date" aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 max-w-40 text-sm" />to<Input type="date" aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 max-w-40 text-sm" /></div>} />
      {r.isPending ? <Spinner /> : r.isError ? <ErrorState error={r.error} onRetry={() => void r.refetch()} /> : <Report r={r.data} societyId={societyId} />}
    </>
  );
}

function Report({ r, societyId }: { r: Report; societyId: string }) {
  const stats = [
    { label: 'Collected', value: r.collectedPaise, note: `of ${formatINR(r.billedPaise)} billed` },
    { label: 'Spent', value: r.expensesPaise, note: `net ${r.netPaise >= 0 ? '' : '−'}${formatINR(Math.abs(r.netPaise))}` },
    { label: 'Owed to the society', value: r.outstandingPaise, note: `${r.flatsWithDues} flat${r.flatsWithDues === 1 ? '' : 's'}, ${formatINR(r.overdue.paise)} overdue` },
    { label: 'Waiting for verification', value: r.pendingVerification.paise, note: `${r.pendingVerification.payments} payment${r.pendingVerification.payments === 1 ? '' : 's'}`, link: `/s/${societyId}/billing` },
  ];
  const maxCat = Math.max(1, ...r.expensesByCategory.map((c) => c.paise));
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-1 divide-y divide-line rounded-[var(--radius-panel)] border border-line bg-panel sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {stats.map((s) => (
          <div key={s.label} className="px-5 py-4">
            <dt className="text-sm text-muted">{s.label}</dt>
            <dd className="mt-1 tabular text-[1.5rem] leading-tight font-semibold">{formatINR(s.value)}</dd>
            <dd className="mt-1 text-sm text-muted">{s.link ? <Link to={s.link} className="text-action hover:underline">{s.note}</Link> : s.note}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Collections, last 12 months" padded>
          <div className="h-60" role="img" aria-label={`Collections by month: ${r.monthly.map((m) => `${monthLabel(m.month)} ${formatINR(m.collectedPaise)}`).join(', ')}`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={r.monthly.map((m) => ({ ...m, collected: m.collectedPaise / 100 }))} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 12 }} />
                <YAxis tickFormatter={(v: number) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} tickLine={false} axisLine={false} width={44} tick={{ fill: 'var(--color-muted)', fontSize: 12 }} />
                <Tooltip cursor={{ fill: 'var(--color-wash)' }} labelFormatter={(m) => monthLabel(String(m))} formatter={(v) => [formatINR(Number(v) * 100), 'Collected']} contentStyle={{ borderRadius: 8, border: '1px solid var(--color-line)' }} />
                <Bar dataKey="collected" fill="var(--color-action)" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Spending by category" padded>
          {r.expensesByCategory.length === 0 ? <p className="text-sm text-muted">No paid expenses in this period.</p> : (
            <ul className="flex flex-col gap-3">
              {r.expensesByCategory.map((c) => (
                <li key={c.category}>
                  <div className="mb-1 flex justify-between text-sm"><span>{c.category}</span><span className="tabular">{formatINR(c.paise)}</span></div>
                  <div className="h-2 rounded-full bg-wash"><div className="h-2 rounded-full bg-ink-soft" style={{ width: `${(c.paise / maxCat) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="Largest balances due">
        <ul className="divide-y divide-line">
          {r.topDues.length === 0 && <li className="px-4 py-5 text-sm text-muted">No flat owes anything.</li>}
          {r.topDues.map((d) => (
            <li key={d.flatId} className="flex justify-between gap-3 px-4 py-2.5">
              <Link to={`/s/${societyId}/flats/${d.flatId}`} className="font-medium tabular hover:text-action hover:underline">{d.flatNumber}</Link>
              <span className="text-sm"><span className="tabular font-medium">{formatINR(d.balancePaise)}</span>{d.oldestDue && <span className="text-muted">, oldest due {formatDate(d.oldestDue)}</span>}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
