import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gauge, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, rupeesToPaise } from '../../utils/money';

interface Record_ { id: string; kind: string; readingDate: string; quantity: number | null; unit: string | null; costPaise: number; vendor: string | null; notes: string | null; recordedByName: string }
interface Summary { month: string; kind: string; costPaise: number; quantity: number | null; unit: string | null; entries: number }
const KIND: Record<string, { label: string; unit: string }> = {
  WATER_TANKER: { label: 'Water tankers', unit: 'litres' }, ELECTRICITY: { label: 'Electricity', unit: 'kWh' }, GENERATOR: { label: 'Generator diesel', unit: 'litres' },
  WATER_METER: { label: 'Water meter', unit: 'kL' }, GAS: { label: 'Gas', unit: 'kg' }, OTHER: { label: 'Other', unit: '' },
};
const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' });

export function UtilitiesPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [kind, setKind] = useState('');
  const [adding, setAdding] = useState(false);
  const summary = useQuery({ queryKey: ['utilities', societyId, 'summary'], queryFn: async () => (await api.get<Summary[]>(`/societies/${societyId}/utilities/summary`)).data });
  const records = useQuery({ queryKey: ['utilities', societyId, 'records', kind], queryFn: async () => (await api.get<Record_[]>(`/societies/${societyId}/utilities`, { params: { kind: kind || undefined } })).data });
  const remove = useMutation({
    mutationFn: (r: Record_) => api.delete(`/societies/${societyId}/utilities/${r.id}`),
    onSuccess: () => { toast.success('Removed'); void qc.invalidateQueries({ queryKey: ['utilities', societyId] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  // Months as rows, kinds as columns: a plain table of what was spent where.
  const table = useMemo(() => {
    const kinds = [...new Set((summary.data ?? []).map((s) => s.kind))];
    const months = [...new Set((summary.data ?? []).map((s) => s.month))].sort().reverse();
    const cell = (m: string, k: string) => summary.data?.find((s) => s.month === m && s.kind === k);
    return { kinds, months, cell };
  }, [summary.data]);
  return (
    <>
      <PageHeader title="Utilities" description="Water tankers, electricity and generator diesel: what was used and what it cost."
        actions={can('utilities.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add record</Button>} />
      {table.months.length > 0 && (
        <Panel title="Monthly cost" className="mb-6">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Utility cost by month and kind</caption>
              <thead><tr className="border-b border-line text-left text-muted"><th className="px-4 py-2 font-medium">Month</th>{table.kinds.map((k) => <th key={k} className="px-4 py-2 text-right font-medium">{KIND[k]?.label ?? k}</th>)}<th className="px-4 py-2 text-right font-medium">Total</th></tr></thead>
              <tbody>
                {table.months.map((m) => {
                  const total = table.kinds.reduce((s, k) => s + (table.cell(m, k)?.costPaise ?? 0), 0);
                  return (
                    <tr key={m} className="border-b border-line last:border-0">
                      <th scope="row" className="px-4 py-2 text-left font-medium">{monthFmt.format(new Date(`${m}-01T00:00:00`))}</th>
                      {table.kinds.map((k) => {
                        const c = table.cell(m, k);
                        return <td key={k} className="tabular px-4 py-2 text-right">{c ? <>{formatINR(c.costPaise)}{c.quantity !== null && <span className="block text-xs text-muted">{c.quantity.toLocaleString('en-IN')} {c.unit ?? ''}</span>}</> : <span className="text-muted">—</span>}</td>;
                      })}
                      <td className="tabular px-4 py-2 text-right font-semibold">{formatINR(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <Panel title="Records" actions={<Select aria-label="Kind" className="h-9 max-w-48 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All kinds</option>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}</Select>}>
        <DataTable<Record_>
          caption="Utility records" rows={records.data} rowKey={(r) => r.id} loading={records.isPending} error={records.error}
          empty={{ icon: Gauge, title: 'No records yet' }}
          columns={[
            { key: 'd', header: 'Date', className: 'text-sm', cell: (r) => formatDate(r.readingDate) },
            { key: 'k', header: 'Kind', cell: (r) => <div><p className="font-medium">{KIND[r.kind]?.label ?? r.kind}</p>{(r.vendor || r.notes) && <p className="text-sm text-muted">{[r.vendor, r.notes].filter(Boolean).join(', ')}</p>}</div> },
            { key: 'q', header: 'Quantity', className: 'tabular text-sm', cell: (r) => (r.quantity !== null ? `${r.quantity.toLocaleString('en-IN')} ${r.unit ?? ''}` : '—') },
            { key: 'c', header: 'Cost', className: 'tabular', cell: (r) => formatINR(r.costPaise) },
            { key: 'x', header: '', className: 'text-right', cell: (r) => can('utilities.manage') && <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} aria-label="Remove record" onClick={() => remove.mutate(r)} /> },
          ]}
        />
      </Panel>
      {adding && <AddDialog onClose={() => setAdding(false)} onDone={() => (setAdding(false), void qc.invalidateQueries({ queryKey: ['utilities', societyId] }))} />}
    </>
  );
}

function AddDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({ kind: 'WATER_TANKER', readingDate: new Date().toISOString().slice(0, 10), quantity: '', unit: 'litres', cost: '', vendor: '', notes: '' });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/utilities`, {
      kind: v.kind, readingDate: v.readingDate, quantity: v.quantity ? Number(v.quantity) : undefined, unit: v.unit.trim() || undefined,
      costPaise: rupeesToPaise(v.cost || '0'), vendor: v.vendor.trim() || undefined, notes: v.notes.trim() || undefined,
    }),
    onSuccess: () => { toast.success('Recorded'); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title="Add a utility record" width="md" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!v.readingDate || rupeesToPaise(v.cost || '0') === null}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {go.isError && <p role="alert" className="text-sm text-bad sm:col-span-2">{errorMessage(go.error)}</p>}
        <Field label="Kind">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value, unit: KIND[e.target.value]!.unit })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l.label}</option>)}</Select>}</Field>
        <Field label="Date">{(p) => <Input {...p} type="date" value={v.readingDate} onChange={(e) => setV({ ...v, readingDate: e.target.value })} />}</Field>
        <Field label="Quantity" optional>{(p) => <Input {...p} inputMode="decimal" value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value })} />}</Field>
        <Field label="Unit" optional>{(p) => <Input {...p} value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value })} />}</Field>
        <Field label="Cost (₹)">{(p) => <Input {...p} inputMode="decimal" value={v.cost} onChange={(e) => setV({ ...v, cost: e.target.value })} />}</Field>
        <Field label="Vendor" optional>{(p) => <Input {...p} value={v.vendor} onChange={(e) => setV({ ...v, vendor: e.target.value })} />}</Field>
        <Field label="Notes" optional className="sm:col-span-2">{(p) => <Input {...p} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}
