import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { FlatPicker } from '../../components/ui/Pickers';
import { EmptyState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate } from '../../utils/format';

interface Slot { id: string; code: string; kind: string; location: string | null; status: 'AVAILABLE' | 'BLOCKED'; towerName: string | null; allocationId: string | null; flatNumber: string | null; since: string | null; vehicle: string | null }
const KIND: Record<string, string> = { COVERED: 'Covered', OPEN: 'Open', VISITOR: 'Visitor', EV: 'EV charging', TWO_WHEELER: 'Two-wheeler' };
type Filter = '' | 'free' | 'allocated' | 'blocked';

export function ParkingPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const manage = can('parking.manage');
  const [filter, setFilter] = useState<Filter>('');
  const [open, setOpen] = useState<Slot | null>(null);
  const [adding, setAdding] = useState(false);
  const summary = useQuery({ queryKey: ['parking', societyId, 'summary'], queryFn: async () => (await api.get<Record<'total' | 'allocated' | 'blocked' | 'free' | 'visitor', number>>(`/societies/${societyId}/parking/summary`)).data });
  const mine = useQuery({ queryKey: ['parking', societyId, 'mine'], queryFn: async () => (await api.get<{ code: string; kind: string; location: string | null; flatNumber: string; vehicle: string | null }[]>(`/societies/${societyId}/parking/mine`)).data, enabled: !manage });
  const slots = useQuery({ queryKey: ['parking', societyId, 'slots', filter], queryFn: async () => (await api.get<Slot[]>(`/societies/${societyId}/parking/slots`, { params: { state: filter || undefined } })).data });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['parking', societyId] });
  const groups = (slots.data ?? []).reduce<Record<string, Slot[]>>((acc, s) => ((acc[s.location ?? 'Other'] ??= []).push(s), acc), {});
  return (
    <>
      <PageHeader title="Parking" description={manage ? 'Who holds which slot. Allocating a slot keeps its history.' : 'Your allocated slots and the parking chart.'}
        actions={manage && <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add slot</Button>} />
      {!manage && (
        <Panel title="Your parking" className="mb-6">
          {mine.data?.length ? (
            <ul className="divide-y divide-line">{mine.data.map((s) => <li key={s.code} className="flex items-center gap-3 px-4 py-3"><span className="tabular rounded-[var(--radius-control)] bg-action px-2.5 py-1 font-semibold text-white">{s.code}</span><span className="text-sm">{KIND[s.kind]}{s.location ? `, ${s.location}` : ''} for {s.flatNumber}{s.vehicle && <span className="text-muted">, {s.vehicle}</span>}</span></li>)}</ul>
          ) : <p className="px-4 py-4 text-sm text-muted">No slot is allocated to your flat. Ask the office if you need one.</p>}
        </Panel>
      )}
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3" role="radiogroup" aria-label="Show">
          {([['', `All ${summary.data?.total ?? ''}`], ['free', `Free ${summary.data?.free ?? ''}`], ['allocated', `Allocated ${summary.data?.allocated ?? ''}`], ['blocked', `Blocked ${summary.data?.blocked ?? ''}`]] as [Filter, string][]).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={filter === k} onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 text-sm ${filter === k ? 'border-action bg-action text-white' : 'border-line-strong hover:bg-wash'}`}>{l}</button>
          ))}
        </div>
        {slots.isPending ? <Spinner /> : !slots.data?.length ? <EmptyState icon={Car} title="No slots" /> : (
          <div className="flex flex-col gap-5 p-4">
            {Object.entries(groups).map(([where, list]) => (
              <section key={where}>
                <h3 className="mb-2 text-sm font-medium text-muted">{where}</h3>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
                  {list.map((s) => {
                    const state = s.status === 'BLOCKED' ? 'Blocked' : s.allocationId ? s.flatNumber : s.kind === 'VISITOR' ? 'Visitors' : 'Free';
                    const tone = s.status === 'BLOCKED' ? 'border-line bg-wash text-muted' : s.allocationId ? 'border-action/40 bg-action-soft' : 'border-line-strong bg-panel';
                    return (
                      <li key={s.id}>
                        <button type="button" disabled={!manage} onClick={() => setOpen(s)} className={`flex w-full flex-col items-start rounded-[var(--radius-control)] border px-3 py-2 text-left ${tone} ${manage ? 'hover:border-action' : 'cursor-default'}`}>
                          <span className="tabular font-semibold">{s.code}</span>
                          <span className="text-sm">{state}</span>
                          <span className="text-xs text-muted">{s.vehicle ?? KIND[s.kind]}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>
      {open && <SlotDialog slot={open} onClose={() => setOpen(null)} onDone={() => (refresh(), setOpen(null))} />}
      {adding && <AddSlotDialog onClose={() => setAdding(false)} onDone={() => (refresh(), setAdding(false))} />}
    </>
  );
}

function SlotDialog({ slot, onClose, onDone }: { slot: Slot; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [flatId, setFlatId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const vehicles = useQuery({
    queryKey: ['vehicles', societyId, 'flat', flatId],
    queryFn: async () => (await api.get<Page<{ id: string; registrationNumber: string; makeModel: string | null }>>(`/societies/${societyId}/vehicles`, { params: { flatId, limit: 50 } })).data.items,
    enabled: !!flatId,
  });
  const history = useQuery({ queryKey: ['parking', societyId, 'history', slot.id], queryFn: async () => (await api.get<{ flatNumber: string; startDate: string; endDate: string | null }[]>(`/societies/${societyId}/parking/slots/${slot.id}/history`)).data });
  const act = useMutation({
    mutationFn: (what: 'allocate' | 'release' | 'block' | 'unblock') =>
      what === 'allocate' ? api.post(`/societies/${societyId}/parking/slots/${slot.id}/allocate`, { flatId, vehicleId: vehicleId || undefined })
      : what === 'release' ? api.post(`/societies/${societyId}/parking/slots/${slot.id}/release`)
      : api.post(`/societies/${societyId}/parking/slots/${slot.id}/status`, { status: what === 'block' ? 'BLOCKED' : 'AVAILABLE' }),
    onSuccess: (_, what) => { toast.success({ allocate: 'Allocated', release: 'Released', block: 'Blocked', unblock: 'Available again' }[what]); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title={`Slot ${slot.code}`} description={`${KIND[slot.kind]}${slot.location ? `, ${slot.location}` : ''}`} width="md" footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-4">
        {act.isError && <p role="alert" className="text-sm text-bad">{errorMessage(act.error)}</p>}
        {slot.allocationId ? (
          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-line p-3">
            <p className="text-sm">Allocated to <span className="font-semibold">{slot.flatNumber}</span> since {formatDate(slot.since)}{slot.vehicle && `, ${slot.vehicle}`}</p>
            <Button size="sm" variant="secondary" onClick={() => act.mutate('release')} loading={act.isPending}>Release</Button>
          </div>
        ) : slot.status === 'BLOCKED' ? (
          <div className="flex items-center justify-between gap-3"><Badge>Blocked</Badge><Button size="sm" variant="secondary" onClick={() => act.mutate('unblock')}>Make available</Button></div>
        ) : slot.kind === 'VISITOR' ? <p className="text-sm text-muted">Visitor slots are not allocated to flats.</p> : (
          <>
            <FlatPicker value={flatId} onChange={(id) => (setFlatId(id), setVehicleId(''))} label="Allocate to flat" />
            {flatId && (
              <Field label="Vehicle" optional>{(p) => <Select {...p} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}><option value="">No specific vehicle</option>{vehicles.data?.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}{v.makeModel ? `, ${v.makeModel}` : ''}</option>)}</Select>}</Field>
            )}
            <div className="flex justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => act.mutate('block')}>Block this slot</Button>
              <Button onClick={() => act.mutate('allocate')} loading={act.isPending} disabled={!flatId}>Allocate</Button>
            </div>
          </>
        )}
        {!!history.data?.length && (
          <div>
            <p className="mb-1 text-sm font-medium">History</p>
            <ul className="text-sm text-ink-soft">{history.data.map((h, i) => <li key={i}>{h.flatNumber}: {formatDate(h.startDate)} to {h.endDate ? formatDate(h.endDate) : 'now'}</li>)}</ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function AddSlotDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({ code: '', kind: 'COVERED', location: '' });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/parking/slots`, { code: v.code.trim(), kind: v.kind, location: v.location.trim() || undefined }),
    onSuccess: () => { toast.success(`Slot ${v.code.toUpperCase()} added`); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title="Add a parking slot" width="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!v.code.trim()}>Add slot</Button></>}>
      <div className="flex flex-col gap-4">
        {go.isError && <p role="alert" className="text-sm text-bad">{errorMessage(go.error)}</p>}
        <Field label="Slot number" hint="Letters, digits and dashes, e.g. B1-014">{(p) => <Input {...p} value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} autoFocus />}</Field>
        <Field label="Type">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="Where" optional>{(p) => <Input {...p} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} placeholder="e.g. Basement 1" />}</Field>
      </div>
    </Dialog>
  );
}
