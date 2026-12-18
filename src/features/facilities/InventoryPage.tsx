import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, Plus, Wrench } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, rupeesToPaise } from '../../utils/money';

type Condition = 'GOOD' | 'FAIR' | 'NEEDS_REPAIR' | 'OUT_OF_SERVICE' | 'DISPOSED';
interface Asset { id: string; name: string; category: string; quantity: number; unit: string | null; location: string | null; condition: Condition; purchaseDate: string | null; purchaseCostPaise: number | null; vendor: string | null; warrantyUntil: string | null; nextServiceDue: string | null; notes: string | null; serviceDue: boolean }
interface AssetDetail extends Asset { records: { id: string; performedOn: string; description: string; costPaise: number; vendor: string | null; recordedByName: string }[] }
const CONDITION: Record<Condition, { label: string; tone: Tone }> = {
  GOOD: { label: 'Good', tone: 'good' }, FAIR: { label: 'Fair', tone: 'neutral' }, NEEDS_REPAIR: { label: 'Needs repair', tone: 'warn' }, OUT_OF_SERVICE: { label: 'Out of service', tone: 'bad' }, DISPOSED: { label: 'Disposed', tone: 'neutral' },
};
const CATEGORY: Record<string, string> = { EQUIPMENT: 'Equipment', FURNITURE: 'Furniture', ELECTRICAL: 'Electrical', PLUMBING: 'Plumbing', SECURITY: 'Security', SPORTS: 'Sports', CLEANING: 'Cleaning', IT: 'IT', OTHER: 'Other' };
type Tab = '' | 'due' | 'attention';

export function InventoryPage() {
  const { societyId, can } = useAccess();
  const [tab, setTab] = useState<Tab>('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const list = useQuery({
    queryKey: ['assets', societyId, tab, q, page],
    queryFn: async () => (await api.get<Page<Asset> & { totals: Record<'assets' | 'valuePaise' | 'due' | 'attention', number> }>(`/societies/${societyId}/assets`, { params: { filter: tab || undefined, q: q || undefined, page, limit: 25 } })).data,
    placeholderData: (p) => p,
  });
  const t = list.data?.totals;
  return (
    <>
      <PageHeader title="Inventory & assets" description="What the society owns, where it is, and when it is next due for service."
        actions={can('inventory.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setOpen('new')}>Add asset</Button>} />
      <Panel>
        <Tabs<Tab> label="Assets" value={tab} onChange={(v) => (setTab(v), setPage(1))} tabs={[{ value: '', label: 'All', count: t?.assets }, { value: 'due', label: 'Service due', count: t?.due }, { value: 'attention', label: 'Needs attention', count: t?.attention }]} />
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-56 flex-1"><SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Name, location or vendor" label="Search assets" /></div>
          {t && t.valuePaise > 0 && <p className="text-sm text-muted">Recorded purchase value <span className="tabular font-semibold text-ink">{formatINR(t.valuePaise)}</span></p>}
        </div>
        <DataTable<Asset>
          caption="Assets" rows={list.data?.items} rowKey={(a) => a.id} loading={list.isPending} error={list.error} onRowClick={(a) => setOpen(a.id)}
          empty={{ icon: Boxes, title: tab ? 'Nothing here' : 'No assets recorded' }}
          columns={[
            { key: 'n', header: 'Asset', cell: (a) => <div><p className="font-medium">{a.name}</p><p className="text-sm text-muted">{CATEGORY[a.category]}{a.location ? `, ${a.location}` : ''}</p></div> },
            { key: 'q', header: 'Qty', className: 'tabular text-sm', cell: (a) => `${a.quantity}${a.unit ? ` ${a.unit}` : ''}` },
            { key: 's', header: 'Next service', className: 'text-sm', cell: (a) => a.nextServiceDue ? <span className={a.serviceDue ? 'font-medium text-warn' : ''}>{formatDate(a.nextServiceDue)}</span> : '—' },
            { key: 'c', header: 'Condition', cell: (a) => <Badge tone={CONDITION[a.condition].tone}>{CONDITION[a.condition].label}</Badge> },
          ]}
        />
        {list.data && <Pagination page={page} limit={25} total={list.data.total} onPage={setPage} />}
      </Panel>
      {open && <AssetDialog id={open === 'new' ? null : open} onClose={() => setOpen(null)} />}
    </>
  );
}

function AssetDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ['assets', societyId, 'one', id], queryFn: async () => (await api.get<AssetDetail>(`/societies/${societyId}/assets/${id}`)).data, enabled: !!id });
  if (id && !detail.data) return <Dialog open onClose={onClose} title="Asset"><Spinner /></Dialog>;
  return <AssetForm key={id ?? 'new'} asset={detail.data ?? null} editable={can('inventory.manage')} onClose={onClose} onSaved={() => void qc.invalidateQueries({ queryKey: ['assets', societyId] })} />;
}

function AssetForm({ asset, editable, onClose, onSaved }: { asset: AssetDetail | null; editable: boolean; onClose: () => void; onSaved: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({
    name: asset?.name ?? '', category: asset?.category ?? 'EQUIPMENT', quantity: String(asset?.quantity ?? 1), unit: asset?.unit ?? '', location: asset?.location ?? '',
    condition: asset?.condition ?? 'GOOD', purchaseDate: asset?.purchaseDate ?? '', cost: asset?.purchaseCostPaise ? String(asset.purchaseCostPaise / 100) : '', vendor: asset?.vendor ?? '',
    warrantyUntil: asset?.warrantyUntil ?? '', nextServiceDue: asset?.nextServiceDue ?? '', notes: asset?.notes ?? '',
  });
  const [svc, setSvc] = useState<{ performedOn: string; description: string; cost: string; nextServiceDue: string } | null>(null);
  const opt = (s: string) => s.trim() || undefined;
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: v.name.trim(), category: v.category, quantity: Number(v.quantity), unit: opt(v.unit), location: opt(v.location), condition: v.condition,
        purchaseDate: opt(v.purchaseDate), purchaseCostPaise: v.cost ? rupeesToPaise(v.cost) : undefined, vendor: opt(v.vendor), warrantyUntil: opt(v.warrantyUntil), nextServiceDue: opt(v.nextServiceDue), notes: opt(v.notes),
      };
      return asset ? api.patch(`/societies/${societyId}/assets/${asset.id}`, body) : api.post(`/societies/${societyId}/assets`, body);
    },
    onSuccess: () => { toast.success('Saved'); onSaved(); onClose(); },
  });
  const service = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/assets/${asset!.id}/service`, { performedOn: svc!.performedOn, description: svc!.description.trim(), costPaise: svc!.cost ? rupeesToPaise(svc!.cost) : 0, nextServiceDue: opt(svc!.nextServiceDue) }),
    onSuccess: () => { toast.success('Service recorded'); setSvc(null); onSaved(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const date = (k: 'purchaseDate' | 'warrantyUntil' | 'nextServiceDue', label: string) => <Field label={label} optional>{(p) => <Input {...p} type="date" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>;
  return (
    <Dialog open onClose={onClose} title={asset ? asset.name : 'Add an asset'} width="lg"
      footer={editable ? <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={v.name.trim().length < 2}>Save</Button></> : <Button onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-5">
        {save.isError && <p role="alert" className="text-sm text-bad">{errorMessage(save.error)}</p>}
        <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" className="sm:col-span-2">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
          <Field label="Category">{(p) => <Select {...p} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{Object.entries(CATEGORY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Quantity">{(p) => <Input {...p} type="number" min={0} value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value })} />}</Field>
          <Field label="Unit" optional>{(p) => <Input {...p} value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value })} />}</Field>
          <Field label="Condition">{(p) => <Select {...p} value={v.condition} onChange={(e) => setV({ ...v, condition: e.target.value as Condition })}>{(Object.keys(CONDITION) as Condition[]).map((k) => <option key={k} value={k}>{CONDITION[k].label}</option>)}</Select>}</Field>
          <Field label="Location" optional>{(p) => <Input {...p} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />}</Field>
          <Field label="Vendor" optional>{(p) => <Input {...p} value={v.vendor} onChange={(e) => setV({ ...v, vendor: e.target.value })} />}</Field>
          <Field label="Cost (₹)" optional>{(p) => <Input {...p} inputMode="decimal" value={v.cost} onChange={(e) => setV({ ...v, cost: e.target.value })} />}</Field>
          {date('purchaseDate', 'Bought on')}
          {date('warrantyUntil', 'Warranty until')}
          {date('nextServiceDue', 'Next service')}
          <Field label="Notes" optional className="sm:col-span-3">{(p) => <Textarea {...p} rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />}</Field>
        </fieldset>
        {asset && (
          <section className="border-t border-line pt-4">
            <div className="mb-2 flex items-center justify-between"><h3 className="font-medium">Service history</h3>{editable && !svc && <Button size="sm" variant="secondary" icon={<Wrench className="size-4" />} onClick={() => setSvc({ performedOn: new Date().toISOString().slice(0, 10), description: '', cost: '', nextServiceDue: '' })}>Record service</Button>}</div>
            {svc && (
              <div className="mb-3 grid gap-3 rounded-[var(--radius-control)] border border-line bg-wash p-3 sm:grid-cols-4 sm:items-end">
                <Field label="Done on">{(p) => <Input {...p} type="date" value={svc.performedOn} onChange={(e) => setSvc({ ...svc, performedOn: e.target.value })} />}</Field>
                <Field label="What was done" className="sm:col-span-3">{(p) => <Input {...p} value={svc.description} onChange={(e) => setSvc({ ...svc, description: e.target.value })} />}</Field>
                <Field label="Cost (₹)" optional>{(p) => <Input {...p} inputMode="decimal" value={svc.cost} onChange={(e) => setSvc({ ...svc, cost: e.target.value })} />}</Field>
                <Field label="Next due" optional>{(p) => <Input {...p} type="date" value={svc.nextServiceDue} onChange={(e) => setSvc({ ...svc, nextServiceDue: e.target.value })} />}</Field>
                <div className="flex gap-2 sm:col-span-2 sm:justify-end"><Button variant="secondary" size="sm" onClick={() => setSvc(null)}>Cancel</Button><Button size="sm" onClick={() => service.mutate()} loading={service.isPending} disabled={svc.description.trim().length < 3}>Save record</Button></div>
              </div>
            )}
            {asset.records.length === 0 ? <p className="text-sm text-muted">No service recorded yet.</p> : (
              <ul className="divide-y divide-line text-sm">
                {asset.records.map((r) => <li key={r.id} className="flex gap-3 py-2"><span className="w-28 shrink-0 text-muted">{formatDate(r.performedOn)}</span><span className="flex-1">{r.description}{r.vendor && <span className="text-muted">, {r.vendor}</span>}</span><span className="tabular">{r.costPaise ? formatINR(r.costPaise) : ''}</span></li>)}
              </ul>
            )}
          </section>
        )}
      </div>
    </Dialog>
  );
}
