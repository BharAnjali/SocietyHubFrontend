import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, DoorOpen, KeyRound, LogOut, Plus, ShieldAlert, Siren, Ticket, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { FlatPicker } from '../../components/ui/Pickers';
import { EmptyState } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDateTime, timeAgo } from '../../utils/format';

type Kind = 'GUEST' | 'DELIVERY' | 'CAB' | 'SERVICE';
const KIND: Record<Kind, string> = { GUEST: 'Guest', DELIVERY: 'Delivery', CAB: 'Cab', SERVICE: 'Service' };
type Approval = 'PREAPPROVED' | 'RESIDENT_APPROVED' | 'PENDING' | 'DENIED' | 'EMERGENCY_OVERRIDE';
const APPROVAL: Record<Approval, { label: string; tone: Tone }> = {
  PREAPPROVED: { label: 'Had a pass', tone: 'good' },
  RESIDENT_APPROVED: { label: 'Approved', tone: 'good' },
  PENDING: { label: 'Waiting at gate', tone: 'warn' },
  DENIED: { label: 'Turned away', tone: 'bad' },
  EMERGENCY_OVERRIDE: { label: 'Emergency entry', tone: 'bad' },
};

interface Entry { id: string; flatId: string; flatNumber: string; visitorName: string; visitorPhone: string | null; kind: Kind; purpose: string | null; approvalStatus: Approval; vehicleNumber: string | null; entryAt: string | null; exitAt: string | null; createdAt: string; notes: string | null; registeredByName: string; approvedByName: string | null }
interface Pass { id: string; flatNumber: string; visitorName: string; kind: Kind; purpose: string | null; validFrom: string; validUntil: string; maxEntries: number; usedEntries: number; status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED'; createdByName: string }

const useInvalidate = () => {
  const qc = useQueryClient();
  const { societyId } = useAccess();
  return () => void qc.invalidateQueries({ queryKey: ['visitors', societyId] });
};

export function VisitorsPage() {
  const { can } = useAccess();
  return can('visitors.register') ? <GateConsole /> : <Household />;
}

// ── Gate ─────────────────────────────────────────────────────────────────

function GateConsole() {
  const { societyId, can } = useAccess();
  const refresh = useInvalidate();
  const [tab, setTab] = useState<'inside' | 'pending' | 'all'>('inside');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [registering, setRegistering] = useState(false);
  const [overriding, setOverriding] = useState<Entry | null>(null);
  const summary = useQuery({ queryKey: ['visitors', societyId, 'summary'], queryFn: async () => (await api.get<Record<'inside' | 'pending' | 'today' | 'deliveries' | 'overrides', number>>(`/societies/${societyId}/visitors/summary`)).data, refetchInterval: 30_000 });
  const params = { state: tab, q: q || undefined, page, limit: 25 };
  const list = useQuery({
    queryKey: ['visitors', societyId, 'entries', params],
    queryFn: async () => (await api.get<Page<Entry>>(`/societies/${societyId}/visitors/entries`, { params })).data,
    placeholderData: (prev) => prev,
    refetchInterval: 30_000,
  });
  const checkout = useMutation({
    mutationFn: (e: Entry) => api.post(`/societies/${societyId}/visitors/entries/${e.id}/checkout`),
    onSuccess: () => { toast.success('Exit recorded'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageHeader title="Gate" description="Check in visitors with a pass, or register unexpected visitors and wait for the household to answer."
        actions={<Button icon={<UserPlus className="size-4" />} onClick={() => setRegistering(true)}>Register visitor</Button>} />
      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_1.6fr]">
        <PassCheckIn onDone={refresh} />
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line sm:grid-cols-4">
          {([['Inside now', 'inside'], ['Waiting', 'pending'], ['Entered today', 'today'], ['Deliveries today', 'deliveries']] as const).map(([label, k]) => (
            <div key={k} className="bg-panel px-4 py-3">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className={`tabular text-3xl font-semibold ${k === 'pending' && summary.data?.pending ? 'text-warn' : ''}`}>{summary.data?.[k] ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Panel>
        <Tabs label="Visitors" value={tab} onChange={(t) => (setTab(t), setPage(1))} tabs={[{ value: 'inside', label: 'Inside now' }, { value: 'pending', label: 'Waiting for approval', count: summary.data?.pending }, { value: 'all', label: 'All entries' }]} />
        <div className="px-4 py-3"><SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Name, vehicle or flat" label="Search visitors" /></div>
        <DataTable<Entry>
          caption="Visitor entries" rows={list.data?.items} rowKey={(e) => e.id} loading={list.isPending} error={list.error}
          empty={{ icon: DoorOpen, title: tab === 'inside' ? 'Nobody is inside right now' : tab === 'pending' ? 'Nobody is waiting' : 'No visitors yet' }}
          columns={[
            { key: 'v', header: 'Visitor', cell: (e) => <div><p className="font-medium">{e.visitorName}</p><p className="text-sm text-muted">{KIND[e.kind]}{e.purpose ? `, ${e.purpose}` : ''}{e.vehicleNumber ? `, ${e.vehicleNumber}` : ''}</p></div> },
            { key: 'f', header: 'Flat', className: 'tabular font-medium', cell: (e) => e.flatNumber },
            { key: 't', header: 'Time', className: 'text-sm', cell: (e) => e.entryAt ? <span>In {formatDateTime(e.entryAt)}{e.exitAt && <><br /><span className="text-muted">Out {formatDateTime(e.exitAt)}</span></>}</span> : <span className="text-muted">Arrived {timeAgo(e.createdAt)}</span> },
            { key: 's', header: 'Status', cell: (e) => <Badge tone={APPROVAL[e.approvalStatus].tone}>{APPROVAL[e.approvalStatus].label}</Badge> },
            {
              key: 'a', header: '', className: 'text-right',
              cell: (e) => (
                <div className="flex justify-end gap-1">
                  {e.approvalStatus === 'PENDING' && <Button size="sm" variant="secondary" icon={<Siren className="size-4" />} onClick={() => setOverriding(e)}>Emergency entry</Button>}
                  {e.entryAt && !e.exitAt && can('visitors.checkout') && <Button size="sm" variant="secondary" icon={<LogOut className="size-4" />} onClick={() => checkout.mutate(e)}>Record exit</Button>}
                </div>
              ),
            },
          ]}
        />
        {list.data && <Pagination page={page} limit={25} total={list.data.total} onPage={setPage} />}
      </Panel>
      {registering && <RegisterDialog onClose={() => setRegistering(false)} onDone={() => (refresh(), setRegistering(false), setTab('pending'))} />}
      {overriding && <OverrideDialog e={overriding} onClose={() => setOverriding(null)} onDone={() => (refresh(), setOverriding(null))} />}
    </>
  );
}

function PassCheckIn({ onDone }: { onDone: () => void }) {
  const { societyId } = useAccess();
  const [code, setCode] = useState('');
  const [vehicle, setVehicle] = useState('');
  const go = useMutation({
    mutationFn: async () => (await api.post<Entry>(`/societies/${societyId}/visitors/check-in`, { passCode: code, vehicleNumber: vehicle.trim() || undefined })).data,
    onSuccess: (e) => { toast.success(`${e.visitorName} checked in for ${e.flatNumber}`); setCode(''); setVehicle(''); onDone(); },
  });
  return (
    <Panel title="Check in with a pass" padded>
      <form className="flex flex-col gap-3" onSubmit={(ev) => (ev.preventDefault(), go.mutate())}>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
          <Field label="Pass code">{(p) => <Input {...p} inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="tabular text-xl tracking-[0.3em]" placeholder="000000" />}</Field>
          <Field label="Vehicle" optional>{(p) => <Input {...p} value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} maxLength={20} />}</Field>
        </div>
        {go.isError && <p role="alert" className="text-sm text-bad">{errorMessage(go.error)}</p>}
        <Button type="submit" icon={<KeyRound className="size-4" />} loading={go.isPending} disabled={code.length !== 6}>Check in</Button>
      </form>
    </Panel>
  );
}

function RegisterDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({ flatId: '', visitorName: '', visitorPhone: '', kind: 'GUEST' as Kind, purpose: '', vehicleNumber: '' });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/visitors/entries`, {
      flatId: v.flatId, visitorName: v.visitorName.trim(), kind: v.kind,
      visitorPhone: v.visitorPhone.trim() || undefined, purpose: v.purpose.trim() || undefined, vehicleNumber: v.vehicleNumber.trim() || undefined,
    }),
    onSuccess: () => { toast.success('The household has been asked to approve'); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title="Register a visitor" description="The household gets an alert and answers from their phone." width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!v.flatId || v.visitorName.trim().length < 2}>Ask the household</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {go.isError && <p role="alert" className="text-sm text-bad sm:col-span-2">{errorMessage(go.error)}</p>}
        <div className="sm:col-span-2"><FlatPicker value={v.flatId} onChange={(flatId) => setV({ ...v, flatId })} label="Visiting flat" /></div>
        <Field label="Visitor name">{(p) => <Input {...p} value={v.visitorName} onChange={(e) => setV({ ...v, visitorName: e.target.value })} />}</Field>
        <Field label="Type">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Kind })}>{(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</Select>}</Field>
        <Field label="Phone" optional>{(p) => <Input {...p} type="tel" value={v.visitorPhone} onChange={(e) => setV({ ...v, visitorPhone: e.target.value })} />}</Field>
        <Field label="Vehicle" optional>{(p) => <Input {...p} value={v.vehicleNumber} onChange={(e) => setV({ ...v, vehicleNumber: e.target.value.toUpperCase() })} />}</Field>
        <Field label="Purpose" optional className="sm:col-span-2">{(p) => <Input {...p} value={v.purpose} onChange={(e) => setV({ ...v, purpose: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}

function OverrideDialog({ e, onClose, onDone }: { e: Entry; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [reason, setReason] = useState('');
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/visitors/entries/${e.id}/override`, { reason: reason.trim() }),
    onSuccess: () => { toast.success('Entry recorded. The household and the audit log have been told.'); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title={`Let ${e.visitorName} in without approval?`} width="sm"
      description="Use this only in an emergency, such as an ambulance or fire. The household is alerted and your name is recorded."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" icon={<ShieldAlert className="size-4" />} onClick={() => go.mutate()} loading={go.isPending} disabled={reason.trim().length < 5}>Let in</Button></>}>
      {go.isError && <p role="alert" className="mb-2 text-sm text-bad">{errorMessage(go.error)}</p>}
      <Field label="Reason">{(p) => <Textarea {...p} rows={3} value={reason} onChange={(ev) => setReason(ev.target.value)} autoFocus />}</Field>
    </Dialog>
  );
}

// ── Household ────────────────────────────────────────────────────────────

function Household() {
  const { societyId, can } = useAccess();
  const refresh = useInvalidate();
  const [creating, setCreating] = useState(false);
  const [issued, setIssued] = useState<(Pass & { passCode: string }) | null>(null);
  const waiting = useQuery({
    queryKey: ['visitors', societyId, 'entries', 'pending'],
    queryFn: async () => (await api.get<Page<Entry>>(`/societies/${societyId}/visitors/entries`, { params: { state: 'pending', limit: 20 } })).data,
    refetchInterval: 15_000,
  });
  const recent = useQuery({
    queryKey: ['visitors', societyId, 'entries', 'recent'],
    queryFn: async () => (await api.get<Page<Entry>>(`/societies/${societyId}/visitors/entries`, { params: { state: 'all', limit: 20 } })).data,
  });
  const passes = useQuery({
    queryKey: ['visitors', societyId, 'passes'],
    queryFn: async () => (await api.get<Pass[]>(`/societies/${societyId}/visitors/passes`)).data,
    enabled: can('visitors.view'),
  });
  const decide = useMutation({
    mutationFn: ({ e, decision }: { e: Entry; decision: 'APPROVE' | 'DENY' }) => api.post(`/societies/${societyId}/visitors/entries/${e.id}/decide`, { decision }),
    onSuccess: (_, { decision }) => { toast.success(decision === 'APPROVE' ? 'The gate will let them in' : 'The gate has been told not to let them in'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const revoke = useMutation({
    mutationFn: (p: Pass) => api.post(`/societies/${societyId}/visitors/passes/${p.id}/revoke`),
    onSuccess: () => { toast.success('Pass cancelled'); refresh(); },
  });
  const pending = waiting.data?.items ?? [];
  return (
    <>
      <PageHeader title="Visitors" description="Give guests a pass code before they arrive, or answer the gate when someone turns up."
        actions={can('visitors.preapprove') && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>Create a pass</Button>} />
      {pending.length > 0 && can('visitors.approve') && (
        <section aria-label="Waiting at the gate" className="mb-6 flex flex-col gap-3">
          {pending.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center gap-4 rounded-[var(--radius-panel)] border-2 border-warn bg-warn-soft px-4 py-3">
              <DoorOpen className="size-6 text-warn" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{e.visitorName} is at the gate for {e.flatNumber}</p>
                <p className="text-sm text-ink-soft">{KIND[e.kind]}{e.purpose ? `, ${e.purpose}` : ''}, {timeAgo(e.createdAt)}</p>
              </div>
              <Button icon={<Check className="size-4" />} onClick={() => decide.mutate({ e, decision: 'APPROVE' })}>Let in</Button>
              <Button variant="secondary" icon={<X className="size-4" />} onClick={() => decide.mutate({ e, decision: 'DENY' })}>Turn away</Button>
            </div>
          ))}
        </section>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Passes">
          {passes.data?.length === 0 ? (
            <EmptyState icon={Ticket} title="No active passes">Create a pass and share the code with your guest.</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {passes.data?.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.visitorName} <span className="font-normal text-muted">({KIND[p.kind]}, {p.flatNumber})</span></p>
                    <p className="text-sm text-muted">Until {formatDateTime(p.validUntil)}; used {p.usedEntries} of {p.maxEntries}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => revoke.mutate(p)}>Cancel pass</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Recent visitors">
          {recent.data?.items.length === 0 ? <EmptyState icon={DoorOpen} title="No visitors yet" /> : (
            <ul className="divide-y divide-line">
              {recent.data?.items.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{e.visitorName} <span className="font-normal text-muted">({KIND[e.kind]}, {e.flatNumber})</span></p>
                    <p className="text-sm text-muted">{e.entryAt ? `In ${formatDateTime(e.entryAt)}` : `Arrived ${timeAgo(e.createdAt)}`}{e.exitAt ? `, out ${formatDateTime(e.exitAt)}` : ''}</p>
                    {e.notes && <p className="text-sm text-bad">{e.notes}</p>}
                  </div>
                  <Badge tone={APPROVAL[e.approvalStatus].tone}>{APPROVAL[e.approvalStatus].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      {creating && <PassDialog onClose={() => setCreating(false)} onCreated={(p) => (refresh(), setCreating(false), setIssued(p))} />}
      {issued && (
        <Dialog open onClose={() => setIssued(null)} title={`Pass for ${issued.visitorName}`} width="sm" footer={<Button onClick={() => setIssued(null)}>Done</Button>}>
          <p className="text-sm text-ink-soft">Share this code with your guest. The guard enters it at the gate. It is shown only once.</p>
          <p className="tabular my-5 text-center text-5xl font-semibold tracking-[0.25em]" aria-label={`Pass code ${issued.passCode.split('').join(' ')}`}>{issued.passCode}</p>
          <p className="text-center text-sm text-muted">Valid until {formatDateTime(issued.validUntil)}, {issued.maxEntries} entr{issued.maxEntries === 1 ? 'y' : 'ies'}</p>
          <div className="mt-4 flex justify-center">
            <Button size="sm" variant="secondary" onClick={() => void navigator.clipboard?.writeText(issued.passCode).then(() => toast.success('Copied'))}>Copy code</Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function PassDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (p: Pass & { passCode: string }) => void }) {
  const { societyId } = useAccess();
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const [v, setV] = useState(() => ({ flatId: '', visitorName: '', visitorPhone: '', kind: 'GUEST' as Kind, purpose: '', validUntil: local(new Date(Date.now() + 6 * 3600_000)), maxEntries: '1' }));
  const go = useMutation({
    mutationFn: async () => (await api.post<Pass & { passCode: string }>(`/societies/${societyId}/visitors/passes`, {
      flatId: v.flatId, visitorName: v.visitorName.trim(), kind: v.kind, visitorPhone: v.visitorPhone.trim() || undefined,
      purpose: v.purpose.trim() || undefined, validUntil: new Date(v.validUntil).toISOString(), maxEntries: Number(v.maxEntries),
    })).data,
    onSuccess: onCreated,
  });
  return (
    <Dialog open onClose={onClose} title="Create a visitor pass" width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!v.flatId || v.visitorName.trim().length < 2}>Create pass</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {go.isError && <p role="alert" className="text-sm text-bad sm:col-span-2">{errorMessage(go.error)}</p>}
        <div className="sm:col-span-2"><FlatPicker value={v.flatId} onChange={(flatId) => setV({ ...v, flatId })} label="For flat" /></div>
        <Field label="Visitor name">{(p) => <Input {...p} value={v.visitorName} onChange={(e) => setV({ ...v, visitorName: e.target.value })} />}</Field>
        <Field label="Type">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as Kind })}>{(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</Select>}</Field>
        <Field label="Valid until">{(p) => <Input {...p} type="datetime-local" value={v.validUntil} onChange={(e) => setV({ ...v, validUntil: e.target.value })} />}</Field>
        <Field label="Number of entries" hint="More than one for a cook or a cleaner who comes daily.">{(p) => <Input {...p} type="number" min={1} max={50} value={v.maxEntries} onChange={(e) => setV({ ...v, maxEntries: e.target.value })} />}</Field>
        <Field label="Phone" optional>{(p) => <Input {...p} type="tel" value={v.visitorPhone} onChange={(e) => setV({ ...v, visitorPhone: e.target.value })} />}</Field>
        <Field label="Purpose" optional>{(p) => <Input {...p} value={v.purpose} onChange={(e) => setV({ ...v, purpose: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}
