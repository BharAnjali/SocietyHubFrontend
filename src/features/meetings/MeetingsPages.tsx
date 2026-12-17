import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, CheckCircle2, ListTodo, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { PersonPicker } from '../../components/ui/Pickers';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate, formatDateTime, timeAgo } from '../../utils/format';
import { useMembers } from '../memberships/api';

const KIND = { COMMITTEE: 'Committee meeting', GENERAL_BODY: 'General body meeting', SPECIAL: 'Special meeting', EVENT: 'Event' } as const;
type Kind = keyof typeof KIND;
interface MeetingRow { id: string; title: string; kind: Kind; location: string | null; startsAt: string; endsAt: string | null; status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'; committeeName: string | null; minutesVersions: number; openActions: number }
interface ActionItem { id: string; title: string; status: 'OPEN' | 'DONE' | 'CANCELLED'; dueDate: string | null; meetingId: string | null; meetingTitle: string | null; assigneeUserId: string; assigneeName: string; mine: boolean }
interface MeetingDetail extends MeetingRow { committeeId: string | null; agenda: string | null; attendance: { userId: string; fullName: string; status: string }[]; minutes: { id: string; version: number; body: string; createdAt: string; recordedByName: string }[]; actionItems: ActionItem[] }

export function MeetingsPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: ['meetings', societyId, when], queryFn: async () => (await api.get<MeetingRow[]>(`/societies/${societyId}/meetings`, { params: { when } })).data });
  return (
    <>
      <PageHeader title="Meetings & events" actions={can('meetings.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Schedule meeting</Button>} />
      <Panel>
        <Tabs label="Meetings" value={when} onChange={setWhen} tabs={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
        <DataTable<MeetingRow>
          caption="Meetings" rows={list.data} rowKey={(m) => m.id} loading={list.isPending} error={list.error} onRowClick={(m) => navigate(m.id)}
          empty={{ icon: CalendarDays, title: when === 'upcoming' ? 'Nothing scheduled' : 'No past meetings' }}
          columns={[
            { key: 't', header: 'Meeting', cell: (m) => <div><p className="font-medium">{m.title}</p><p className="text-sm text-muted">{m.committeeName ?? KIND[m.kind]}</p></div> },
            { key: 'w', header: 'When', cell: (m) => <span className="text-sm">{formatDateTime(m.startsAt)}{m.location ? `, ${m.location}` : ''}</span> },
            { key: 'x', header: 'Minutes', wide: true, cell: (m) => <span className="text-sm">{m.minutesVersions ? `Recorded${m.minutesVersions > 1 ? `, ${m.minutesVersions} versions` : ''}` : '—'}</span> },
            { key: 's', header: 'Status', cell: (m) => <Badge tone={m.status === 'CANCELLED' ? 'bad' : m.status === 'COMPLETED' ? 'good' : 'info'}>{m.status === 'SCHEDULED' ? 'Scheduled' : m.status === 'COMPLETED' ? 'Held' : 'Cancelled'}</Badge> },
          ]}
        />
      </Panel>
      {creating && <MeetingDialog onClose={() => setCreating(false)} onSaved={(id) => navigate(id)} />}
    </>
  );
}

const toLocal = (iso: string) => new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function MeetingDialog({ existing, onClose, onSaved }: { existing?: MeetingDetail; onClose: () => void; onSaved: (id: string) => void }) {
  const { societyId, can } = useAccess();
  const committees = useQuery({ queryKey: ['committees', societyId, false], queryFn: async () => (await api.get<{ id: string; name: string }[]>(`/societies/${societyId}/committees`)).data, enabled: can('committees.view') });
  const [v, setV] = useState(() => ({
    title: existing?.title ?? '', kind: (existing?.kind ?? 'GENERAL_BODY') as Kind, committeeId: existing?.committeeId ?? '', agenda: existing?.agenda ?? '', location: existing?.location ?? '',
    startsAt: existing ? toLocal(existing.startsAt) : toLocal(new Date(Date.now() + 7 * 86400_000).toISOString()), endsAt: existing?.endsAt ? toLocal(existing.endsAt) : '',
  }));
  const save = useMutation({
    mutationFn: async () => {
      const body = { ...v, committeeId: v.committeeId || undefined, agenda: v.agenda || undefined, location: v.location || undefined, startsAt: new Date(v.startsAt).toISOString(), endsAt: v.endsAt ? new Date(v.endsAt).toISOString() : undefined };
      return (existing ? await api.patch<{ id: string }>(`/societies/${societyId}/meetings/${existing.id}`, body) : await api.post<{ id: string }>(`/societies/${societyId}/meetings`, body)).data;
    },
    onSuccess: (m) => { toast.success(existing ? 'Meeting updated' : 'Meeting scheduled. Invitees were notified.'); onSaved(m.id); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title={existing ? 'Edit meeting' : 'Schedule a meeting'} width="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={v.title.trim().length < 3 || (v.kind === 'COMMITTEE' && !v.committeeId)}>{existing ? 'Save' : 'Schedule'}</Button></>}>
      <div className="flex flex-col gap-4">
        {save.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(save.error)}</p>}
        <Field label="Title">{(p) => <Input {...p} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kind">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Kind })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          {v.kind === 'COMMITTEE' && <Field label="Committee">{(p) => <Select {...p} value={v.committeeId} onChange={(e) => setV({ ...v, committeeId: e.target.value })}><option value="">Choose</option>{committees.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Starts">{(p) => <Input {...p} type="datetime-local" value={v.startsAt} onChange={(e) => setV({ ...v, startsAt: e.target.value })} />}</Field>
          <Field label="Ends" optional>{(p) => <Input {...p} type="datetime-local" value={v.endsAt} onChange={(e) => setV({ ...v, endsAt: e.target.value })} />}</Field>
          <Field label="Where" optional>{(p) => <Input {...p} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} placeholder="Clubhouse" />}</Field>
        </div>
        <Field label="Agenda" optional>{(p) => <Textarea {...p} rows={5} value={v.agenda} onChange={(e) => setV({ ...v, agenda: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}

export function MeetingDetailPage() {
  const { meetingId = '' } = useParams();
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ['meetings', societyId, 'one', meetingId], queryFn: async () => (await api.get<MeetingDetail>(`/societies/${societyId}/meetings/${meetingId}`)).data });
  const [editing, setEditing] = useState(false);
  const [minutes, setMinutes] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['meetings', societyId] });
  const status = useMutation({
    mutationFn: (s: 'complete' | 'cancel') => api.post(`/societies/${societyId}/meetings/${meetingId}/${s}`),
    onSuccess: (_, s) => { toast.success(s === 'complete' ? 'Marked as held' : 'Meeting cancelled. Invitees were notified.'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const saveMinutes = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/meetings/${meetingId}/minutes`, { body: minutes }),
    onSuccess: () => { toast.success('Minutes saved as a new version'); setMinutes(null); setVersion(0); refresh(); },
  });
  if (m.isPending) return <Spinner />;
  if (m.isError) return <ErrorState error={m.error} onRetry={() => void m.refetch()} />;
  const d = m.data;
  const shown = d.minutes[version];
  return (
    <>
      <Link to={`/s/${societyId}/meetings`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> All meetings</Link>
      <PageHeader title={d.title} description={`${d.committeeName ?? KIND[d.kind]}, ${formatDateTime(d.startsAt)}${d.location ? `, ${d.location}` : ''}${d.status === 'CANCELLED' ? '. Cancelled.' : d.status === 'COMPLETED' ? '. Held.' : ''}`}
        actions={d.status === 'SCHEDULED' && can('meetings.manage') && (<><Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button><Button variant="secondary" onClick={() => status.mutate('cancel')}>Cancel meeting</Button><Button icon={<CheckCircle2 className="size-4" />} onClick={() => status.mutate('complete')}>Mark as held</Button></>)} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-6">
          <Panel title="Agenda" padded>{d.agenda ? <p className="whitespace-pre-line text-ink-soft">{d.agenda}</p> : <p className="text-sm text-muted">No agenda published.</p>}</Panel>
          <Panel title="Minutes" actions={can('meetings.record_minutes') && minutes === null && <Button size="sm" variant="secondary" onClick={() => setMinutes(shown?.body ?? '')}>{shown ? 'Revise' : 'Record minutes'}</Button>}>
            {minutes !== null ? (
              <div className="flex flex-col gap-3 p-4">
                <Textarea aria-label="Minutes" rows={10} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
                {saveMinutes.isError && <p role="alert" className="text-sm text-bad">{errorMessage(saveMinutes.error)}</p>}
                <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setMinutes(null)}>Cancel</Button><Button onClick={() => saveMinutes.mutate()} loading={saveMinutes.isPending} disabled={minutes.trim().length < 3}>Save as version {(d.minutes[0]?.version ?? 0) + 1}</Button></div>
              </div>
            ) : shown ? (
              <div className="p-4">
                {d.minutes.length > 1 && (
                  <Select aria-label="Version" className="mb-3 h-9 max-w-64 text-sm" value={version} onChange={(e) => setVersion(Number(e.target.value))}>
                    {d.minutes.map((x, i) => <option key={x.id} value={i}>Version {x.version}, {x.recordedByName}, {timeAgo(x.createdAt)}</option>)}
                  </Select>
                )}
                <p className="whitespace-pre-line text-ink-soft">{shown.body}</p>
              </div>
            ) : (
              <p className="px-4 py-5 text-sm text-muted">Not recorded yet.</p>
            )}
          </Panel>
        </div>
        <div className="flex flex-col gap-6">
          <AttendancePanel d={d} onSaved={refresh} />
          <ActionItemsPanel items={d.actionItems} meetingId={d.id} onChange={refresh} />
        </div>
      </div>
      {editing && <MeetingDialog existing={d} onClose={() => setEditing(false)} onSaved={refresh} />}
    </>
  );
}

function AttendancePanel({ d, onSaved }: { d: MeetingDetail; onSaved: () => void }) {
  const { societyId, can } = useAccess();
  const [editing, setEditing] = useState(false);
  const members = useMembers(societyId, { status: 'ACTIVE', limit: 100 }, editing);
  const [marks, setMarks] = useState<Record<string, string>>(() => Object.fromEntries(d.attendance.map((a) => [a.userId, a.status])));
  const save = useMutation({
    mutationFn: () => api.put(`/societies/${societyId}/meetings/${d.id}/attendance`, { entries: Object.entries(marks).filter(([, s]) => s).map(([userId, status]) => ({ userId, status })) }),
    onSuccess: () => { toast.success('Attendance saved'); setEditing(false); onSaved(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const present = d.attendance.filter((a) => a.status === 'PRESENT').length;
  return (
    <Panel title="Attendance" actions={can('meetings.manage') && !editing && d.status !== 'CANCELLED' && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>Record</Button>}>
      {editing ? (
        <div className="flex flex-col gap-2 p-4">
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {members.data?.items.map((mb) => (
              <li key={mb.userId} className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate">{mb.fullName}</span>
                <Select aria-label={`Attendance of ${mb.fullName}`} className="h-8 max-w-36 text-sm" value={marks[mb.userId] ?? ''} onChange={(e) => setMarks({ ...marks, [mb.userId]: e.target.value })}>
                  <option value="">Not recorded</option><option value="PRESENT">Present</option><option value="EXCUSED">Excused</option><option value="ABSENT">Absent</option>
                </Select>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2"><Button size="sm" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button><Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>Save attendance</Button></div>
        </div>
      ) : d.attendance.length ? (
        <>
          <p className="px-4 pt-3 text-sm text-muted tabular">{present} present of {d.attendance.length} recorded</p>
          <ul className="divide-y divide-line">{d.attendance.map((a) => <li key={a.userId} className="flex justify-between px-4 py-2 text-sm"><span>{a.fullName}</span><span className="text-muted">{a.status === 'PRESENT' ? 'Present' : a.status === 'EXCUSED' ? 'Excused' : 'Absent'}</span></li>)}</ul>
        </>
      ) : (
        <p className="px-4 py-5 text-sm text-muted">Not recorded yet.</p>
      )}
    </Panel>
  );
}

function ActionItemsPanel({ items, meetingId, onChange }: { items: ActionItem[]; meetingId?: string; onChange: () => void }) {
  const { can } = useAccess();
  const [adding, setAdding] = useState(false);
  if (!can('meetings.manage_action_items')) return null;
  return (
    <Panel title="Action items" actions={can('meetings.manage_action_items', 'ALL') && <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add</Button>}>
      <ActionList items={items} onChange={onChange} />
      {adding && <ActionDialog meetingId={meetingId} onClose={() => setAdding(false)} onDone={onChange} />}
    </Panel>
  );
}

function ActionList({ items, onChange }: { items: ActionItem[]; onChange: () => void }) {
  const { societyId, can } = useAccess();
  const set = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/societies/${societyId}/action-items/${id}`, { status }),
    onSuccess: onChange,
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!items.length) return <p className="px-4 py-5 text-sm text-muted">No action items.</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((a) => (
        <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className={`font-medium ${a.status !== 'OPEN' ? 'text-muted line-through' : ''}`}>{a.title}</p>
            <p className="text-sm text-muted">{a.mine ? 'You' : a.assigneeName}{a.dueDate ? `, due ${formatDate(a.dueDate)}` : ''}{a.meetingTitle ? `, from ${a.meetingTitle}` : ''}</p>
          </div>
          {a.status === 'OPEN' && (a.mine || can('meetings.manage_action_items', 'ALL')) && (
            <Button size="sm" variant="secondary" onClick={() => set.mutate({ id: a.id, status: 'DONE' })}>Mark done</Button>
          )}
          {a.status !== 'OPEN' && <Badge tone={a.status === 'DONE' ? 'good' : 'neutral'}>{a.status === 'DONE' ? 'Done' : 'Cancelled'}</Badge>}
        </li>
      ))}
    </ul>
  );
}

function ActionDialog({ meetingId, onClose, onDone }: { meetingId?: string; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [title, setTitle] = useState('');
  const [person, setPerson] = useState({ userId: '', name: '' });
  const [due, setDue] = useState('');
  const add = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/action-items`, { title: title.trim(), assigneeUserId: person.userId, dueDate: due || undefined, meetingId }),
    onSuccess: () => { toast.success(`Assigned to ${person.name}`); onDone(); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title="New action item" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => add.mutate()} loading={add.isPending} disabled={title.trim().length < 3 || !person.userId}>Assign</Button></>}>
      <div className="flex flex-col gap-4">
        {add.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(add.error)}</p>}
        <Field label="What needs doing">{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
        <PersonPicker label="Who" userId={person.userId} name={person.name} allowNameOnly={false} onChange={setPerson} />
        <Field label="Due" optional>{(p) => <Input {...p} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

export function TasksPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'OPEN' | 'DONE'>('OPEN');
  const items = useQuery({ queryKey: ['meetings', societyId, 'actions', status], queryFn: async () => (await api.get<ActionItem[]>(`/societies/${societyId}/action-items`, { params: { status } })).data });
  return (
    <>
      <PageHeader title={can('meetings.manage_action_items', 'ALL') ? 'Action items' : 'My tasks'} description="Follow-ups agreed in meetings." />
      <Panel>
        <Tabs label="Task status" value={status} onChange={setStatus} tabs={[{ value: 'OPEN', label: 'Open' }, { value: 'DONE', label: 'Done' }]} />
        {items.isPending ? <Spinner /> : items.isError ? <ErrorState error={items.error} /> : items.data.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted"><ListTodo className="size-4" aria-hidden />Nothing here.</p>
        ) : (
          <ActionList items={items.data} onChange={() => void qc.invalidateQueries({ queryKey: ['meetings', societyId] })} />
        )}
      </Panel>
    </>
  );
}
