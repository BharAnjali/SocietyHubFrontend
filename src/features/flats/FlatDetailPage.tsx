import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BadgeCheck, CircleDashed, EyeOff, LogOut, Pencil, Phone, Plus, Trash2, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { PersonPicker } from '../../components/ui/Pickers';
import { ErrorState, Spinner } from '../../components/ui/States';
import { Can, useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { DocumentList } from '../documents/DocumentList';
import { FlatDues } from '../finance/DuesPage';
import { invalidateResidents } from '../residents/invalidate';
import { ResidentDialog } from '../residents/ResidentDialogs';
import { useFlat, useFlatResidents } from './api';
import { FLAT_TYPES, OCCUPANCY, OCCUPANCY_LABEL, OCCUPANCY_TONE, RESIDENT_CATEGORY_LABEL, type FlatDetail, type Ownership, type Resident, type Tenancy } from './types';

const isoToday = () => new Date().toISOString().slice(0, 10);

export function FlatDetailPage() {
  const { flatId = '' } = useParams();
  const { societyId, can } = useAccess();
  const flat = useFlat(societyId, flatId);
  const [editing, setEditing] = useState(false);
  if (flat.isPending) return <Spinner />;
  if (flat.isError) return <ErrorState error={flat.error} onRetry={() => void flat.refetch()} />;
  const f = flat.data;
  return (
    <>
      <Link to={`/s/${societyId}/flats`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {can('flats.view', 'ALL') ? 'All flats' : 'My home'}
      </Link>
      <PageHeader
        title={`Flat ${f.number}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={OCCUPANCY_TONE[f.occupancyStatus]}>{OCCUPANCY_LABEL[f.occupancyStatus]}</Badge>
            <span>
              {f.tower.name}, {f.floor.label.toLowerCase()}, {f.flatType}
              {f.areaSqft ? `, ${f.areaSqft} sq ft` : ''}
            </span>
          </span>
        }
        actions={
          <Can permission="flats.edit">
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
              Edit flat
            </Button>
          </Can>
        }
      />
      {f.notes && <p className="-mt-3 mb-6 max-w-[65ch] text-sm text-muted">{f.notes}</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <OwnersPanel flat={f} />
        <TenancyPanel flat={f} />
        <div className="lg:col-span-2">
          <HouseholdPanel flat={f} />
        </div>
        {can('maintenance.view') && (
          <div className="lg:col-span-2">
            <Panel title="Dues & payments" padded>
              <FlatDues flatId={f.id} flatNumber={f.number} />
            </Panel>
          </div>
        )}
        <div className="lg:col-span-2">
          <Panel title="Flat documents">
            <DocumentList fixed={{ flatId: f.id, entityType: 'FLAT' }} uploadFor={{ entityType: 'FLAT', flatId: f.id, flatNumber: f.number }} compact />
          </Panel>
        </div>
      </div>
      {editing && <EditFlatDialog flat={f} onClose={() => setEditing(false)} />}
    </>
  );
}

function useFlatMutation(flatId: string) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  return (done: string) => ({
    onSuccess: () => {
      toast.success(done);
      invalidateResidents(qc, societyId, flatId);
    },
  });
}

function Row({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">{children}</div>
      {aside}
    </li>
  );
}

function History({ title, items }: { title: string; items: { key: string; text: string; when: string }[] }) {
  if (!items.length) return null;
  return (
    <details className="border-t border-line px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium text-muted hover:text-ink">{title} ({items.length})</summary>
      <ul className="mt-2 space-y-1.5">
        {items.map((i) => (
          <li key={i.key} className="flex justify-between gap-3">
            <span>{i.text}</span>
            <span className="shrink-0 text-muted tabular">{i.when}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function OwnersPanel({ flat }: { flat: FlatDetail }) {
  const { societyId, can } = useAccess();
  const [adding, setAdding] = useState(false);
  const [ending, setEnding] = useState<Ownership | null>(null);
  const manage = can('flats.manage_occupancy');
  return (
    <Panel title="Owners" actions={manage && <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add owner</Button>}>
      {flat.owners.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted">No owner recorded.</p>
      ) : (
        <ul className="divide-y divide-line">
          {flat.owners.map((o) => (
            <Row key={o.id} aside={manage && <Button size="sm" variant="ghost" onClick={() => setEnding(o)}>End ownership</Button>}>
              <p className="font-medium">
                {o.ownerName}
                {o.isPrimary && <Badge className="ml-2">Primary</Badge>}
                {!o.userId && <span className="ml-2 text-sm font-normal text-muted">not on SocietyHub</span>}
              </p>
              <p className="text-sm text-muted">
                Since {formatDate(o.startDate)}
                {o.sharePercent !== null && `, ${o.sharePercent}% share`}
              </p>
            </Row>
          ))}
        </ul>
      )}
      <History title="Past owners" items={flat.ownershipHistory.map((o) => ({ key: o.id, text: `${o.ownerName}${o.endReason ? `, ${o.endReason.toLowerCase()}` : ''}`, when: `${formatDate(o.startDate)} to ${formatDate(o.endDate)}` }))} />
      {adding && <AddOwnerDialog flat={flat} onClose={() => setAdding(false)} />}
      {ending && <EndDialog kind="ownership" flatId={flat.id} id={ending.id} name={ending.ownerName} since={ending.startDate} onClose={() => setEnding(null)} societyId={societyId} />}
    </Panel>
  );
}

function TenancyPanel({ flat }: { flat: FlatDetail }) {
  const { societyId, can } = useAccess();
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState<Tenancy | null>(null);
  const manage = can('flats.manage_occupancy');
  const t = flat.tenancy;
  return (
    <Panel title="Tenancy" actions={manage && !t && <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setStarting(true)}>Start tenancy</Button>}>
      {t ? (
        <ul>
          <Row aside={manage && <Button size="sm" variant="ghost" onClick={() => setEnding(t)}>End tenancy</Button>}>
            <p className="font-medium">{t.tenantName}</p>
            <p className="text-sm text-muted">
              From {formatDate(t.startDate)}
              {t.agreedEndDate && `, agreement until ${formatDate(t.agreedEndDate)}`}
            </p>
          </Row>
        </ul>
      ) : (
        <p className="px-4 py-6 text-sm text-muted">Not rented out.</p>
      )}
      <History title="Past tenants" items={flat.tenancyHistory.map((x) => ({ key: x.id, text: x.tenantName, when: `${formatDate(x.startDate)} to ${formatDate(x.endDate)}` }))} />
      {starting && <StartTenancyDialog flat={flat} onClose={() => setStarting(false)} />}
      {ending && <EndDialog kind="tenancy" flatId={flat.id} id={ending.id} name={ending.tenantName} since={ending.startDate} onClose={() => setEnding(null)} societyId={societyId} />}
    </Panel>
  );
}

function HouseholdPanel({ flat }: { flat: FlatDetail }) {
  const { societyId, can } = useAccess();
  const residents = useFlatResidents(societyId, flat.id, can('residents.view'));
  const [dialog, setDialog] = useState<{ kind: 'add' } | { kind: 'edit'; r: Resident } | { kind: 'move'; r: Resident } | { kind: 'delete'; r: Resident } | null>(null);
  const [moveDate, setMoveDate] = useState(isoToday());
  const opts = useFlatMutation(flat.id);
  const qc = useQueryClient();
  const act = useMutation({
    mutationFn: async (a: { kind: 'move' | 'delete' | 'verify'; r: Resident; status?: string }) => {
      const base = `/societies/${societyId}/residents/${a.r.id}`;
      if (a.kind === 'move') return api.post(`${base}/move-out`, { moveOutDate: moveDate });
      if (a.kind === 'delete') return api.delete(base);
      return api.post(`${base}/verify`, { status: a.status });
    },
    ...opts('Saved'),
    onSettled: () => {
      setDialog(null);
      invalidateResidents(qc, societyId, flat.id);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!can('residents.view')) return null;
  const current = residents.data?.filter((r) => !r.moveOutDate) ?? [];
  const past = residents.data?.filter((r) => r.moveOutDate) ?? [];
  const canAdd = can('residents.create');
  return (
    <Panel title="Who lives here" actions={canAdd && <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setDialog({ kind: 'add' })}>Add household member</Button>}>
      {residents.isError && <ErrorState error={residents.error} onRetry={() => void residents.refetch()} />}
      {current.length === 0 && residents.data && <p className="px-4 py-6 text-sm text-muted">Nobody is recorded as living here.</p>}
      <ul className="divide-y divide-line">
        {current.map((r) => (
          <Row
            key={r.id}
            aside={
              <div className="flex shrink-0 flex-wrap justify-end gap-1">
                {r.verificationStatus === 'PENDING' && can('residents.approve') && (
                  <Button size="sm" variant="secondary" icon={<BadgeCheck className="size-4" />} onClick={() => act.mutate({ kind: 'verify', r, status: 'VERIFIED' })}>
                    Verify
                  </Button>
                )}
                {(can('residents.edit') || r.isMe) && <Button size="sm" variant="ghost" aria-label={`Edit ${r.fullName}`} icon={<Pencil className="size-4" />} onClick={() => setDialog({ kind: 'edit', r })} />}
                {can('residents.delete') && <Button size="sm" variant="ghost" aria-label={`Record ${r.fullName} moving out`} icon={<LogOut className="size-4" />} onClick={() => setDialog({ kind: 'move', r })} />}
              </div>
            }
          >
            <p className="flex flex-wrap items-center gap-2 font-medium">
              <UserRound className="size-4 text-muted" aria-hidden />
              {r.fullName}
              {r.isMe && <Badge tone="info">You</Badge>}
              {r.verificationStatus === 'PENDING' && <Badge tone="warn" icon={CircleDashed}>Awaiting verification</Badge>}
            </p>
            <p className="text-sm text-muted">
              {RESIDENT_CATEGORY_LABEL[r.category]}
              {r.relationship && `, ${r.relationship.toLowerCase()}`}
              {r.moveInDate && `, since ${formatDate(r.moveInDate)}`}
            </p>
            {r.contactHidden ? (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-faint"><EyeOff className="size-3.5" aria-hidden /> Contact details are private</p>
            ) : (
              (r.phone || r.email) && (
                <p className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                  {r.phone && <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 text-action hover:underline"><Phone className="size-3.5" aria-hidden />{r.phone}</a>}
                  {r.email && <span className="text-ink-soft">{r.email}</span>}
                </p>
              )
            )}
          </Row>
        ))}
      </ul>
      <History title="Moved out" items={past.map((r) => ({ key: r.id, text: `${r.fullName}, ${RESIDENT_CATEGORY_LABEL[r.category].toLowerCase()}`, when: formatDate(r.moveOutDate) }))} />

      {dialog?.kind === 'add' && <ResidentDialog flatId={flat.id} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && <ResidentDialog flatId={flat.id} resident={dialog.r} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'move' && (
        <ConfirmDialog
          open
          title={`${dialog.r.fullName} is moving out`}
          message="They stay in the flat’s history. If the entry was a mistake, delete it instead."
          confirmLabel="Record move-out"
          loading={act.isPending}
          onConfirm={() => act.mutate({ kind: 'move', r: dialog.r })}
          onClose={() => setDialog(null)}
        >
          <Field label="Moved out on">{(p) => <Input {...p} type="date" value={moveDate} onChange={(e) => setMoveDate(e.target.value)} />}</Field>
          <button type="button" className="mt-3 inline-flex items-center gap-1.5 text-sm text-bad hover:underline" onClick={() => setDialog({ kind: 'delete', r: dialog.r })}>
            <Trash2 className="size-3.5" /> Delete this entry instead
          </button>
        </ConfirmDialog>
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          open
          title={`Delete ${dialog.r.fullName}’s entry?`}
          message="Use this only for entries made by mistake."
          confirmLabel="Delete entry"
          tone="danger"
          loading={act.isPending}
          onConfirm={() => act.mutate({ kind: 'delete', r: dialog.r })}
          onClose={() => setDialog(null)}
        />
      )}
    </Panel>
  );
}

function AddOwnerDialog({ flat, onClose }: { flat: FlatDetail; onClose: () => void }) {
  const { societyId } = useAccess();
  const [person, setPerson] = useState({ userId: '', name: '' });
  const [startDate, setStartDate] = useState(isoToday());
  const [share, setShare] = useState('');
  const [livesHere, setLivesHere] = useState(!flat.tenancy);
  const opts = useFlatMutation(flat.id);
  const add = useMutation({
    mutationFn: () =>
      api.post(`/societies/${societyId}/flats/${flat.id}/ownerships`, {
        userId: person.userId || undefined, ownerName: person.userId ? undefined : person.name || undefined,
        startDate, sharePercent: share ? Number(share) : undefined, livesHere,
      }),
    ...opts('Owner recorded'),
    onSettled: undefined,
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Add an owner of ${flat.number}`}
      description={flat.owners.length ? 'Add a co-owner. To record a sale, end the current ownership first.' : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => add.mutate(undefined, { onSuccess: onClose })} loading={add.isPending} disabled={!person.userId && person.name.trim().length < 2}>Add owner</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {add.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(add.error)}</p>}
        <PersonPicker label="Owner" userId={person.userId} name={person.name} onChange={setPerson} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Owner since">{(p) => <Input {...p} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}</Field>
          <Field label="Share" optional hint="Percent, for co-owners">{(p) => <Input {...p} type="number" min={0} max={100} value={share} onChange={(e) => setShare(e.target.value)} />}</Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={livesHere} onChange={(e) => setLivesHere(e.target.checked)} className="size-4 accent-[var(--color-action)]" />
          They live in this flat
        </label>
      </div>
    </Dialog>
  );
}

function StartTenancyDialog({ flat, onClose }: { flat: FlatDetail; onClose: () => void }) {
  const { societyId } = useAccess();
  const [person, setPerson] = useState({ userId: '', name: '' });
  const [startDate, setStartDate] = useState(isoToday());
  const [until, setUntil] = useState('');
  const opts = useFlatMutation(flat.id);
  const start = useMutation({
    mutationFn: () =>
      api.post(`/societies/${societyId}/flats/${flat.id}/tenancies`, {
        tenantUserId: person.userId || undefined, tenantName: person.userId ? undefined : person.name || undefined,
        startDate, agreedEndDate: until || undefined,
      }),
    ...opts('Tenancy started'),
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Rent out ${flat.number}`}
      description="The tenant is added to the household. Upload the rental agreement under Flat documents."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => start.mutate(undefined, { onSuccess: onClose })} loading={start.isPending} disabled={!person.userId && person.name.trim().length < 2}>Start tenancy</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {start.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(start.error)}</p>}
        <PersonPicker label="Tenant" userId={person.userId} name={person.name} onChange={setPerson} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Moves in on">{(p) => <Input {...p} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />}</Field>
          <Field label="Agreement ends" optional>{(p) => <Input {...p} type="date" value={until} onChange={(e) => setUntil(e.target.value)} />}</Field>
        </div>
      </div>
    </Dialog>
  );
}

function EndDialog({ kind, flatId, id, name, since, societyId, onClose }: { kind: 'ownership' | 'tenancy'; flatId: string; id: string; name: string; since: string; societyId: string; onClose: () => void }) {
  const [endDate, setEndDate] = useState(isoToday());
  const [reason, setReason] = useState('');
  const opts = useFlatMutation(flatId);
  const end = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/flats/${flatId}/${kind === 'ownership' ? 'ownerships' : 'tenancies'}/${id}/end`, { endDate, reason: reason || undefined }),
    ...opts(kind === 'ownership' ? 'Ownership ended' : 'Tenancy ended'),
  });
  return (
    <ConfirmDialog
      open
      title={kind === 'ownership' ? `${name} no longer owns this flat` : `${name} is moving out`}
      message={kind === 'ownership' ? 'The ownership stays in the flat’s history. If they lived here, they are recorded as moved out.' : 'The tenant’s household is recorded as moved out on the same day.'}
      confirmLabel={kind === 'ownership' ? 'End ownership' : 'End tenancy'}
      loading={end.isPending}
      onConfirm={() => end.mutate(undefined, { onSuccess: onClose })}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <Field label="Last day" hint={`Since ${formatDate(since)}`}>{(p) => <Input {...p} type="date" min={since} value={endDate} onChange={(e) => setEndDate(e.target.value)} />}</Field>
        <Field label="Reason" optional>{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={kind === 'ownership' ? 'Sold the flat' : 'Agreement ended'} />}</Field>
        {end.isError && <p role="alert" className="text-sm text-bad">{errorMessage(end.error)}</p>}
      </div>
    </ConfirmDialog>
  );
}

function EditFlatDialog({ flat, onClose }: { flat: FlatDetail; onClose: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({ flatType: flat.flatType, bedrooms: flat.bedrooms ?? '', areaSqft: flat.areaSqft ?? '', occupancyStatus: flat.occupancyStatus, notes: flat.notes ?? '' });
  const opts = useFlatMutation(flat.id);
  const save = useMutation({
    mutationFn: () =>
      api.patch(`/societies/${societyId}/flats/${flat.id}`, {
        flatType: v.flatType, bedrooms: v.bedrooms === '' ? undefined : Number(v.bedrooms), areaSqft: v.areaSqft === '' ? undefined : Number(v.areaSqft),
        occupancyStatus: v.occupancyStatus, notes: v.notes,
      }),
    ...opts('Flat saved'),
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Edit flat ${flat.number}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate(undefined, { onSuccess: onClose })} loading={save.isPending}>Save flat</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {save.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad sm:col-span-2">{errorMessage(save.error)}</p>}
        <Field label="Type">{(p) => <Select {...p} value={v.flatType} onChange={(e) => setV({ ...v, flatType: e.target.value as typeof v.flatType })}>{FLAT_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>}</Field>
        <Field label="Occupancy" hint="Updated automatically when tenancies start and end">
          {(p) => <Select {...p} value={v.occupancyStatus} onChange={(e) => setV({ ...v, occupancyStatus: e.target.value as typeof v.occupancyStatus })}>{OCCUPANCY.map((o) => <option key={o} value={o}>{OCCUPANCY_LABEL[o]}</option>)}</Select>}
        </Field>
        <Field label="Bedrooms" optional>{(p) => <Input {...p} type="number" min={0} max={20} value={v.bedrooms} onChange={(e) => setV({ ...v, bedrooms: e.target.value })} />}</Field>
        <Field label="Area (sq ft)" optional>{(p) => <Input {...p} type="number" min={50} value={v.areaSqft} onChange={(e) => setV({ ...v, areaSqft: e.target.value })} />}</Field>
        <Field label="Notes" optional className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} maxLength={500} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}

