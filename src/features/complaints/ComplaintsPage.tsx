import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, MessageSquareWarning, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { FlatPicker } from '../../components/ui/Pickers';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { timeAgo } from '../../utils/format';
import { CATEGORIES, dueLabel, PRIORITY, STATUS, type ComplaintRow, type ComplaintStats, type Priority } from './api';

type Tab = 'active' | 'assigned' | 'overdue' | 'done' | 'all';

export function ComplaintsPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const office = can('complaints.assign') || can('complaints.view', 'ALL');
  const worker = can('complaints.update', 'ASSIGNED') && !can('complaints.update', 'ALL');
  const [tab, setTab] = useState<Tab>(worker ? 'assigned' : 'active');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [raising, setRaising] = useState(false);
  const params = {
    state: tab === 'active' ? 'active' : tab === 'done' ? 'done' : undefined,
    mine: tab === 'assigned' ? 'assigned' : undefined,
    overdue: tab === 'overdue' ? true : undefined,
    category: category || undefined,
    q: q || undefined,
    page,
    limit: 25,
  };
  const list = useQuery({
    queryKey: ['complaints', societyId, 'list', params],
    queryFn: async () => (await api.get<Page<ComplaintRow>>(`/societies/${societyId}/complaints`, { params })).data,
    placeholderData: (prev) => prev,
  });
  const stats = useQuery({
    queryKey: ['complaints', societyId, 'stats'],
    queryFn: async () => (await api.get<ComplaintStats>(`/societies/${societyId}/complaints/stats`)).data,
    enabled: can('complaints.assign') || can('reports.operational'),
  });
  const tabs: { value: Tab; label: string }[] = [
    { value: 'active', label: 'Pending' },
    ...(can('complaints.update') ? [{ value: 'assigned' as Tab, label: 'Assigned to me' }] : []),
    ...(office ? [{ value: 'overdue' as Tab, label: 'Overdue' }] : []),
    { value: 'done', label: 'Resolved' },
    { value: 'all', label: 'All' },
  ];
  return (
    <>
      <PageHeader
        title="Complaints"
        description={office ? 'Every ticket runs on a clock set by its priority. Overdue tickets escalate to whoever assigns work.' : 'Report a problem in your home or the common areas and follow it until it is fixed.'}
        actions={can('complaints.create') && <Button icon={<Plus className="size-4" />} onClick={() => setRaising(true)}>Raise a complaint</Button>}
      />
      {stats.data && (
        <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line sm:grid-cols-4">
          {[
            ['Pending', String(stats.data.open)],
            ['Overdue', String(stats.data.overdue)],
            ['Typical fix time', stats.data.avgResolutionHours === null ? '—' : stats.data.avgResolutionHours < 48 ? `${stats.data.avgResolutionHours} h` : `${Math.round(stats.data.avgResolutionHours / 24)} days`],
            ['Rating', stats.data.avgRating === null ? '—' : `${stats.data.avgRating} / 5 (${stats.data.ratings})`],
          ].map(([k, v]) => (
            <div key={k} className="bg-panel px-4 py-3">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className={`tabular text-2xl font-semibold ${k === 'Overdue' && v !== '0' ? 'text-bad' : ''}`}>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <Panel>
        <Tabs<Tab> label="Complaint list" value={tab} onChange={(t) => (setTab(t), setPage(1))} tabs={tabs} />
        <div className="flex flex-wrap items-end gap-3 px-4 py-3">
          <div className="min-w-56 flex-1"><SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Title or ticket number" label="Search complaints" /></div>
          <Select aria-label="Category" className="h-10 max-w-48" value={category} onChange={(e) => (setCategory(e.target.value), setPage(1))}>
            <option value="">All categories</option>
            {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <DataTable<ComplaintRow>
          caption="Complaints" rows={list.data?.items} rowKey={(c) => c.id} loading={list.isPending} error={list.error}
          onRowClick={(c) => navigate(`/s/${societyId}/complaints/${c.id}`)}
          empty={{ icon: MessageSquareWarning, title: tab === 'overdue' ? 'Nothing is overdue' : 'No complaints here' }}
          columns={[
            {
              key: 't', header: 'Complaint',
              cell: (c) => (
                <div>
                  <p className="font-medium">{c.title}</p>
                  <p className="text-sm text-muted"><span className="tabular">{c.ticketNumber}</span>, {CATEGORIES[c.category] ?? c.category}{c.flatNumber ? `, ${c.flatNumber}` : ''}, {timeAgo(c.createdAt)}</p>
                </div>
              ),
            },
            { key: 'p', header: 'Priority', wide: true, cell: (c) => <Badge tone={PRIORITY[c.priority].tone}>{PRIORITY[c.priority].label}</Badge> },
            { key: 'a', header: 'With', wide: true, className: 'text-sm', cell: (c) => c.assigneeName ?? <span className="text-muted">Not assigned</span> },
            {
              key: 'd', header: 'Clock', className: 'text-sm',
              cell: (c) => ['RESOLVED', 'CLOSED'].includes(c.status) ? <span className="text-muted">Done</span>
                : <span className={c.overdue ? 'inline-flex items-center gap-1 font-medium text-bad' : 'text-ink-soft'}>{c.overdue && <AlarmClock className="size-3.5" aria-hidden />}{dueLabel(c.dueAt)}</span>,
            },
            { key: 's', header: 'Status', cell: (c) => <Badge tone={STATUS[c.status].tone}>{STATUS[c.status].label}</Badge> },
          ]}
        />
        {list.data && <Pagination page={page} limit={25} total={list.data.total} onPage={setPage} />}
      </Panel>
      {raising && <RaiseDialog onClose={() => setRaising(false)} onCreated={(id) => navigate(`/s/${societyId}/complaints/${id}`)} />}
    </>
  );
}

function RaiseDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const [where, setWhere] = useState<'flat' | 'common'>('flat');
  const [v, setV] = useState({ title: '', description: '', category: 'PLUMBING', priority: 'MEDIUM' as Priority, flatId: '', location: '' });
  const create = useMutation({
    mutationFn: async () =>
      (await api.post<{ id: string; ticketNumber: string }>(`/societies/${societyId}/complaints`, {
        title: v.title.trim(),
        description: v.description.trim(),
        category: v.category,
        priority: v.priority,
        flatId: where === 'flat' ? v.flatId : undefined,
        location: v.location.trim() || undefined,
      })).data,
    onSuccess: (c) => { toast.success(`Raised as ${c.ticketNumber}`); void qc.invalidateQueries({ queryKey: ['complaints', societyId] }); onCreated(c.id); },
  });
  const ready = v.title.trim().length >= 5 && v.description.trim().length >= 5 && (where === 'common' || v.flatId);
  return (
    <Dialog open onClose={onClose} title="Raise a complaint" width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={!ready}>Raise complaint</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {create.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad sm:col-span-2">{errorMessage(create.error)}</p>}
        <Field label="What is wrong" className="sm:col-span-2">{(p) => <Input {...p} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="e.g. Water leaking from the bathroom ceiling" autoFocus maxLength={150} />}</Field>
        <Field label="Details" hint="When it started, how bad it is, when someone can visit." className="sm:col-span-2">{(p) => <Textarea {...p} rows={4} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
        <Field label="Category">{(p) => <Select {...p} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="How urgent" hint={v.priority === 'URGENT' ? 'For safety risks and outages only.' : undefined}>{(p) => <Select {...p} value={v.priority} onChange={(e) => setV({ ...v, priority: e.target.value as Priority })}>{(Object.keys(PRIORITY) as Priority[]).map((k) => <option key={k} value={k}>{PRIORITY[k].label}</option>)}</Select>}</Field>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Where</legend>
          <div role="radiogroup" className="flex gap-5 text-sm">
            {(['flat', 'common'] as const).map((w) => (
              <label key={w} className="flex items-center gap-1.5"><input type="radio" checked={where === w} onChange={() => setWhere(w)} className="accent-[var(--color-action)]" />{w === 'flat' ? 'In a flat' : 'A common area'}</label>
            ))}
          </div>
        </fieldset>
        {where === 'flat' ? (
          <div className="sm:col-span-2"><FlatPicker value={v.flatId} onChange={(flatId) => setV({ ...v, flatId })} /></div>
        ) : (
          <Field label="Location" className="sm:col-span-2">{(p) => <Input {...p} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} placeholder="e.g. Tower B lift lobby" maxLength={150} />}</Field>
        )}
      </div>
    </Dialog>
  );
}
