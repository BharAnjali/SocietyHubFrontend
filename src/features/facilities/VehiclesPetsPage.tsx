import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, PawPrint, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { FlatPicker } from '../../components/ui/Pickers';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate } from '../../utils/format';

interface Vehicle { id: string; flatNumber: string; kind: string; registrationNumber: string; makeModel: string | null; colour: string | null; stickerNumber: string | null; parkingSlot: string | null }
interface Pet { id: string; flatNumber: string; name: string; species: string; breed: string | null; vaccinationValidUntil: string | null; vaccinationDue: boolean }
const VEHICLE: Record<string, string> = { CAR: 'Car', BIKE: 'Motorbike', SCOOTER: 'Scooter', BICYCLE: 'Bicycle', OTHER: 'Other' };
const SPECIES: Record<string, string> = { DOG: 'Dog', CAT: 'Cat', BIRD: 'Bird', FISH: 'Fish', OTHER: 'Other' };
const title = (w: string) => w.charAt(0) + w.slice(1).toLowerCase();

export function VehiclesPetsPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'vehicles' | 'pets'>(can('vehicles.view') ? 'vehicles' : 'pets');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; label: string } | null>(null);
  const all = can(tab === 'vehicles' ? 'vehicles.view' : 'pets.view', 'ALL');
  const list = useQuery({
    queryKey: [tab, societyId, q, page],
    queryFn: async () => (await api.get<Page<Vehicle | Pet>>(`/societies/${societyId}/${tab}`, { params: { q: q || undefined, page, limit: 25 } })).data,
    placeholderData: (prev) => prev,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/societies/${societyId}/${tab}/${id}`),
    onSuccess: () => { toast.success('Removed'); setRemoving(null); void qc.invalidateQueries({ queryKey: [tab, societyId] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const canManage = can(tab === 'vehicles' ? 'vehicles.manage' : 'pets.manage');
  return (
    <>
      <PageHeader title="Vehicles & pets" description={all ? 'The society’s register. The gate can look up any vehicle by its number.' : 'Register your vehicles for a parking sticker, and your pets for the society’s records.'}
        actions={canManage && <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>{tab === 'vehicles' ? 'Add vehicle' : 'Add pet'}</Button>} />
      <Panel>
        <Tabs label="Register" value={tab} onChange={(t) => (setTab(t), setPage(1), setQ(''))} tabs={[...(can('vehicles.view') ? [{ value: 'vehicles' as const, label: 'Vehicles' }] : []), ...(can('pets.view') ? [{ value: 'pets' as const, label: 'Pets' }] : [])]} />
        {all && <div className="px-4 py-3"><SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder={tab === 'vehicles' ? 'Registration, sticker or flat' : 'Name, breed or flat'} label="Search" /></div>}
        {tab === 'vehicles' ? (
          <DataTable<Vehicle>
            caption="Vehicles" rows={list.data?.items as Vehicle[] | undefined} rowKey={(v) => v.id} loading={list.isPending} error={list.error}
            empty={{ icon: Car, title: 'No vehicles registered' }}
            columns={[
              { key: 'r', header: 'Registration', cell: (v) => <div><p className="tabular font-semibold">{v.registrationNumber}</p><p className="text-sm text-muted">{VEHICLE[v.kind]}{v.makeModel ? `, ${v.makeModel}` : ''}</p></div> },
              { key: 'f', header: 'Flat', className: 'tabular', cell: (v) => v.flatNumber },
              { key: 's', header: 'Sticker', wide: true, className: 'tabular text-sm', cell: (v) => v.stickerNumber ?? '—' },
              { key: 'p', header: 'Parking', wide: true, className: 'tabular text-sm', cell: (v) => v.parkingSlot ?? '—' },
              { key: 'x', header: '', className: 'text-right', cell: (v) => canManage && <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} aria-label={`Remove ${v.registrationNumber}`} onClick={() => setRemoving({ id: v.id, label: v.registrationNumber })} /> },
            ]}
          />
        ) : (
          <DataTable<Pet>
            caption="Pets" rows={list.data?.items as Pet[] | undefined} rowKey={(p) => p.id} loading={list.isPending} error={list.error}
            empty={{ icon: PawPrint, title: 'No pets registered' }}
            columns={[
              { key: 'n', header: 'Pet', cell: (p) => <div><p className="font-medium">{p.name}</p><p className="text-sm text-muted">{SPECIES[p.species]}{p.breed ? `, ${p.breed}` : ''}</p></div> },
              { key: 'f', header: 'Flat', className: 'tabular', cell: (p) => p.flatNumber },
              { key: 'v', header: 'Vaccination', className: 'text-sm', cell: (p) => p.vaccinationValidUntil ? (p.vaccinationDue ? <Badge tone="warn">Due since {formatDate(p.vaccinationValidUntil)}</Badge> : `Valid until ${formatDate(p.vaccinationValidUntil)}`) : <span className="text-muted">Not recorded</span> },
              { key: 'x', header: '', className: 'text-right', cell: (p) => canManage && <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} aria-label={`Remove ${p.name}`} onClick={() => setRemoving({ id: p.id, label: p.name })} /> },
            ]}
          />
        )}
        {list.data && <Pagination page={page} limit={25} total={list.data.total} onPage={setPage} />}
      </Panel>
      {adding && <AddDialog kind={tab} onClose={() => setAdding(false)} onDone={() => (setAdding(false), void qc.invalidateQueries({ queryKey: [tab, societyId] }))} />}
      <ConfirmDialog open={!!removing} title={`Remove ${removing?.label}?`} message={tab === 'vehicles' ? 'It will no longer be recognised at the gate. Its parking slot stays with the flat.' : 'It will be removed from the society’s pet register.'}
        confirmLabel="Remove" tone="danger" loading={remove.isPending} onConfirm={() => removing && remove.mutate(removing.id)} onClose={() => setRemoving(null)} />
    </>
  );
}

function AddDialog({ kind, onClose, onDone }: { kind: 'vehicles' | 'pets'; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({ flatId: '', kind: 'CAR', registrationNumber: '', makeModel: '', colour: '', stickerNumber: '', name: '', species: 'DOG', breed: '', vaccinationValidUntil: '' });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/${kind}`, kind === 'vehicles'
      ? { flatId: v.flatId, kind: v.kind, registrationNumber: v.registrationNumber, makeModel: v.makeModel.trim() || undefined, colour: v.colour.trim() || undefined, stickerNumber: v.stickerNumber.trim() || undefined }
      : { flatId: v.flatId, name: v.name.trim(), species: v.species, breed: v.breed.trim() || undefined, vaccinationValidUntil: v.vaccinationValidUntil || undefined }),
    onSuccess: () => { toast.success(kind === 'vehicles' ? 'Vehicle registered' : 'Pet registered'); onDone(); },
  });
  const ready = v.flatId && (kind === 'vehicles' ? v.registrationNumber.trim().length >= 4 : v.name.trim().length >= 2);
  return (
    <Dialog open onClose={onClose} title={kind === 'vehicles' ? 'Register a vehicle' : 'Register a pet'} width="md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!ready}>Register</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {go.isError && <p role="alert" className="text-sm text-bad sm:col-span-2">{errorMessage(go.error)}</p>}
        <div className="sm:col-span-2"><FlatPicker value={v.flatId} onChange={(flatId) => setV({ ...v, flatId })} /></div>
        {kind === 'vehicles' ? (<>
          <Field label="Registration number">{(p) => <Input {...p} value={v.registrationNumber} onChange={(e) => setV({ ...v, registrationNumber: e.target.value.toUpperCase() })} placeholder="MH12AB1234" />}</Field>
          <Field label="Type">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{Object.entries(VEHICLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Make and model" optional>{(p) => <Input {...p} value={v.makeModel} onChange={(e) => setV({ ...v, makeModel: e.target.value })} />}</Field>
          <Field label="Colour" optional>{(p) => <Input {...p} value={v.colour} onChange={(e) => setV({ ...v, colour: e.target.value })} />}</Field>
          <Field label="Sticker number" optional>{(p) => <Input {...p} value={v.stickerNumber} onChange={(e) => setV({ ...v, stickerNumber: e.target.value })} />}</Field>
        </>) : (<>
          <Field label="Name">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
          <Field label="Animal">{(p) => <Select {...p} value={v.species} onChange={(e) => setV({ ...v, species: e.target.value })}>{Object.entries(SPECIES).map(([k, l]) => <option key={k} value={k}>{title(l)}</option>)}</Select>}</Field>
          <Field label="Breed" optional>{(p) => <Input {...p} value={v.breed} onChange={(e) => setV({ ...v, breed: e.target.value })} />}</Field>
          <Field label="Vaccinated until" optional>{(p) => <Input {...p} type="date" value={v.vaccinationValidUntil} onChange={(e) => setV({ ...v, vaccinationValidUntil: e.target.value })} />}</Field>
        </>)}
      </div>
    </Dialog>
  );
}
