import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Landmark, Plus, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { PersonPicker } from '../../components/ui/Pickers';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { useRoles } from '../memberships/api';

interface CommitteeRow { id: string; name: string; kind: 'MANAGING' | 'SUB_COMMITTEE'; description: string | null; termStart: string; termEnd: string | null; status: 'ACTIVE' | 'DISSOLVED'; memberCount: number }
interface Member { id: string; userId: string; fullName: string; termStart: string; termEnd: string | null; appointedVia: string; responsibilities: string | null; endedOn: string | null; endReason: string | null; positionId: string }
interface CommitteeDetail extends CommitteeRow { positions: { id: string; title: string; seats: number; roleId: string | null; roleName: string | null; members: Member[] }[]; history: Member[] }

const today = () => new Date().toISOString().slice(0, 10);

export function CommitteesPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const [creating, setCreating] = useState(false);
  const list = useQuery({ queryKey: ['committees', societyId, showAll], queryFn: async () => (await api.get<CommitteeRow[]>(`/societies/${societyId}/committees`, { params: { includeDissolved: showAll } })).data });
  return (
    <>
      <PageHeader title="Committees" description="Who serves on which committee, for which term. Positions can carry a role, so access follows the term." actions={can('committees.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New committee</Button>} />
      <Panel>
        <label className="flex items-center gap-2 px-4 py-3 text-sm text-muted"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-4 accent-[var(--color-action)]" />Show dissolved committees</label>
        <DataTable<CommitteeRow>
          caption="Committees" rows={list.data} rowKey={(c) => c.id} loading={list.isPending} error={list.error} onRowClick={(c) => navigate(c.id)}
          empty={{ icon: Landmark, title: 'No committees yet' }}
          columns={[
            { key: 'n', header: 'Committee', cell: (c) => <div><p className="font-medium">{c.name}</p><p className="text-sm text-muted">{c.kind === 'MANAGING' ? 'Managing committee' : 'Sub-committee'}</p></div> },
            { key: 't', header: 'Term', wide: true, cell: (c) => <span className="text-sm">{formatDate(c.termStart)}{c.termEnd ? ` to ${formatDate(c.termEnd)}` : ''}</span> },
            { key: 'm', header: 'Members', className: 'tabular', cell: (c) => c.memberCount },
            { key: 's', header: 'Status', cell: (c) => <Badge tone={c.status === 'ACTIVE' ? 'good' : 'neutral'}>{c.status === 'ACTIVE' ? 'Active' : 'Dissolved'}</Badge> },
          ]}
        />
      </Panel>
      {creating && <CreateCommitteeDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(id)} />}
    </>
  );
}

function CreateCommitteeDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { societyId, can } = useAccess();
  const roles = useRoles(societyId, can('roles.view'));
  const [v, setV] = useState({ name: '', kind: 'MANAGING' as 'MANAGING' | 'SUB_COMMITTEE', description: '', termStart: today(), termEnd: '' });
  const [positions, setPositions] = useState([{ title: 'President', roleId: '', seats: 1 }, { title: 'Secretary', roleId: '', seats: 1 }, { title: 'Treasurer', roleId: '', seats: 1 }]);
  const create = useMutation({
    mutationFn: async () => (await api.post<{ id: string }>(`/societies/${societyId}/committees`, { ...v, description: v.description || undefined, termEnd: v.termEnd || undefined, positions: positions.filter((p) => p.title.trim()).map((p) => ({ title: p.title.trim(), seats: p.seats, roleId: p.roleId || undefined })) })).data,
    onSuccess: (c) => onCreated(c.id),
  });
  return (
    <Dialog open onClose={onClose} title="New committee" width="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={v.name.trim().length < 2}>Create committee</Button></>}>
      <div className="flex flex-col gap-4">
        {create.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(create.error)}</p>}
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Name">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />}</Field>
          <Field label="Kind">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as typeof v.kind })}><option value="MANAGING">Managing committee</option><option value="SUB_COMMITTEE">Sub-committee</option></Select>}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Term starts">{(p) => <Input {...p} type="date" value={v.termStart} onChange={(e) => setV({ ...v, termStart: e.target.value })} />}</Field>
          <Field label="Term ends" optional>{(p) => <Input {...p} type="date" value={v.termEnd} onChange={(e) => setV({ ...v, termEnd: e.target.value })} />}</Field>
        </div>
        <Field label="Purpose" optional>{(p) => <Textarea {...p} rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">Positions</legend>
          {positions.map((p, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[1.4fr_1.4fr_5rem_auto]">
              <Input aria-label="Position title" value={p.title} onChange={(e) => setPositions(positions.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <Select aria-label="Role granted" value={p.roleId} onChange={(e) => setPositions(positions.map((x, j) => (j === i ? { ...x, roleId: e.target.value } : x)))}>
                <option value="">No role</option>
                {roles.data?.filter((r) => r.isActive).map((r) => <option key={r.id} value={r.id}>Grants: {r.name}</option>)}
              </Select>
              <Input aria-label="Seats" type="number" min={1} max={50} value={p.seats} onChange={(e) => setPositions(positions.map((x, j) => (j === i ? { ...x, seats: Number(e.target.value) || 1 } : x)))} />
              <Button variant="ghost" size="sm" aria-label="Remove position" icon={<Trash2 className="size-4" />} onClick={() => setPositions(positions.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button variant="ghost" size="sm" className="self-start" icon={<Plus className="size-4" />} onClick={() => setPositions([...positions, { title: '', roleId: '', seats: 1 }])}>Add position</Button>
        </fieldset>
      </div>
    </Dialog>
  );
}

export function CommitteeDetailPage() {
  const { committeeId = '' } = useParams();
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const c = useQuery({ queryKey: ['committees', societyId, committeeId], queryFn: async () => (await api.get<CommitteeDetail>(`/societies/${societyId}/committees/${committeeId}`)).data });
  const [appointTo, setAppointTo] = useState<string | null>(null);
  const [ending, setEnding] = useState<Member | null>(null);
  const [reason, setReason] = useState('');
  const [dissolving, setDissolving] = useState(false);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['committees', societyId] });
  const end = useMutation({
    mutationFn: (m: Member) => api.post(`/societies/${societyId}/committees/${committeeId}/members/${m.id}/end`, { reason: reason || undefined }),
    onSuccess: () => { toast.success('Term ended'); setEnding(null); setReason(''); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const dissolve = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/committees/${committeeId}/dissolve`, {}),
    onSuccess: () => { toast.success('Committee dissolved'); setDissolving(false); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (c.isPending) return <Spinner />;
  if (c.isError) return <ErrorState error={c.error} onRetry={() => void c.refetch()} />;
  const d = c.data;
  const active = d.status === 'ACTIVE';
  return (
    <>
      <Link to={`/s/${societyId}/committees`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> All committees</Link>
      <PageHeader title={d.name} description={`${d.kind === 'MANAGING' ? 'Managing committee' : 'Sub-committee'}, term ${formatDate(d.termStart)}${d.termEnd ? ` to ${formatDate(d.termEnd)}` : ''}${active ? '' : '. Dissolved.'}`}
        actions={active && can('committees.manage') && <Button variant="secondary" onClick={() => setDissolving(true)}>Dissolve</Button>} />
      {d.description && <p className="-mt-3 mb-6 max-w-[65ch] text-muted">{d.description}</p>}
      <Panel title="Positions">
        <ul className="divide-y divide-line">
          {d.positions.map((p) => (
            <li key={p.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{p.title} <span className="text-sm font-normal text-muted tabular">{p.members.length} of {p.seats}</span>{p.roleName && <Badge className="ml-2">Grants {p.roleName}</Badge>}</p>
                {active && can('committees.assign_members') && p.members.length < p.seats && <Button size="sm" variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setAppointTo(p.id)}>Appoint</Button>}
              </div>
              {p.members.length === 0 ? <p className="mt-1 text-sm text-muted">Vacant</p> : (
                <ul className="mt-1.5 space-y-1">
                  {p.members.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 text-sm">
                      <span><span className="font-medium">{m.fullName}</span>, since {formatDate(m.termStart)}{m.appointedVia === 'ELECTION' && ', elected'}</span>
                      {active && can('committees.assign_members') && <Button size="sm" variant="ghost" icon={<UserMinus className="size-4" />} onClick={() => setEnding(m)}>End term</Button>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        {d.history.length > 0 && (
          <details className="border-t border-line px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium text-muted hover:text-ink">Past members ({d.history.length})</summary>
            <ul className="mt-2 space-y-1">
              {d.history.map((m) => <li key={m.id} className="flex justify-between gap-3"><span>{m.fullName}{m.endReason ? `, ${m.endReason.toLowerCase()}` : ''}</span><span className="text-muted tabular">{formatDate(m.termStart)} to {formatDate(m.endedOn)}</span></li>)}
            </ul>
          </details>
        )}
      </Panel>
      {appointTo && <AppointDialog committeeId={committeeId} positionId={appointTo} onClose={() => setAppointTo(null)} onDone={refresh} />}
      <ConfirmDialog open={!!ending} title={`End ${ending?.fullName}’s term?`} message="It stays in the committee’s history. Any role the position granted is removed now." confirmLabel="End term" tone="danger" loading={end.isPending} onConfirm={() => ending && end.mutate(ending)} onClose={() => setEnding(null)}>
        <Field label="Reason" optional>{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Term completed" />}</Field>
      </ConfirmDialog>
      <ConfirmDialog open={dissolving} title={`Dissolve ${d.name}?`} message="Every current term ends today and the roles they granted are removed. The record is kept." confirmLabel="Dissolve committee" tone="danger" loading={dissolve.isPending} onConfirm={() => dissolve.mutate()} onClose={() => setDissolving(false)} />
    </>
  );
}

function AppointDialog({ committeeId, positionId, onClose, onDone }: { committeeId: string; positionId: string; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [person, setPerson] = useState({ userId: '', name: '' });
  const [termStart, setTermStart] = useState(today());
  const [termEnd, setTermEnd] = useState('');
  const appoint = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/committees/${committeeId}/members`, { positionId, userId: person.userId, termStart, termEnd: termEnd || undefined }),
    onSuccess: () => { toast.success(`Appointed ${person.name}`); onDone(); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title="Appoint a member" description="If the position grants a role, they get it now and lose it when the term ends." footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => appoint.mutate()} loading={appoint.isPending} disabled={!person.userId}>Appoint</Button></>}>
      <div className="flex flex-col gap-4">
        {appoint.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(appoint.error)}</p>}
        <PersonPicker label="Member" userId={person.userId} name={person.name} allowNameOnly={false} onChange={setPerson} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Term starts">{(p) => <Input {...p} type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} />}</Field>
          <Field label="Term ends" optional>{(p) => <Input {...p} type="date" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} />}</Field>
        </div>
      </div>
    </Dialog>
  );
}
