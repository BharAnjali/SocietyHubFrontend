import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, Plus, Receipt, Settings2, Trash2, X } from 'lucide-react';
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
import { api, errorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, paiseToRupeesInput, rupeesToPaise } from '../../utils/money';
import { billTone, fileUrl, invalidateFinance, METHOD_LABEL, PAYMENT_STATUS, useBills, usePayments, type Bill, type Payment } from './api';
import { BillDialog, PayDialog, ProofLink, ReceiptLink } from './shared';

type Tab = 'bills' | 'payments' | 'rules';
const thisMonth = () => new Date().toISOString().slice(0, 7);

export function BillingPage() {
  const { can } = useAccess();
  const [tab, setTab] = useState<Tab>(can('maintenance.verify_payment') ? 'payments' : 'bills');
  return (
    <>
      <PageHeader title="Billing" description="Maintenance bills, payments to verify and the rules that set the charges." />
      <Panel>
        <Tabs<Tab> label="Billing" value={tab} onChange={setTab} tabs={[
          { value: 'payments', label: 'Payments' },
          { value: 'bills', label: 'Bills' },
          ...(can('maintenance.configure') ? [{ value: 'rules' as Tab, label: 'Rules' }] : []),
        ]} />
        {tab === 'bills' && <BillsTab />}
        {tab === 'payments' && <PaymentsTab />}
        {tab === 'rules' && <RulesTab />}
      </Panel>
    </>
  );
}

function BillsTab() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [period, setPeriod] = useState(thisMonth());
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const bills = useBills(societyId, { period: period || undefined, status: status || undefined, q: q || undefined, page, limit: 25 });
  const late = useMutation({
    mutationFn: async () => (await api.post<{ applied: number }>(`/societies/${societyId}/maintenance/bills/apply-late-fees`)).data,
    onSuccess: (r) => { toast.success(r.applied ? `Late fee added to ${r.applied} bill(s)` : 'No bill is due a late fee'); invalidateFinance(qc, societyId); },
  });
  const csv = `${fileUrl(societyId, 'maintenance/bills.csv')}?${new URLSearchParams({ ...(period ? { period } : {}), ...(status ? { status } : {}) })}`;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <label className="flex items-center gap-2 text-sm text-muted">Month<Input type="month" value={period} onChange={(e) => (setPeriod(e.target.value), setPage(1))} className="h-9 max-w-44 text-sm" /></label>
        <Select value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="h-9 max-w-40 text-sm" aria-label="Status">
          <option value="">Any status</option><option value="OPEN">Unpaid</option><option value="OVERDUE">Overdue</option><option value="PAID">Paid</option><option value="CANCELLED">Cancelled</option>
        </Select>
        <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Flat or bill number" label="Search bills" />
        <div className="flex-1" />
        {can('maintenance.export') && <a href={csv} className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong px-3 text-sm font-medium hover:bg-wash"><Download className="size-4" /> CSV</a>}
        {can('maintenance.edit') && <Button size="sm" variant="secondary" onClick={() => late.mutate()} loading={late.isPending}>Apply late fees</Button>}
        {can('maintenance.generate') && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setGenerating(true)}>Generate bills</Button>}
      </div>
      {bills.data && (
        <p className="px-4 pb-2 text-sm text-muted tabular">{bills.data.total} bills, {formatINR(bills.data.totals.billedPaise)} billed, {formatINR(bills.data.totals.paidPaise)} collected.</p>
      )}
      <DataTable<Bill>
        caption="Bills" rows={bills.data?.items} rowKey={(b) => b.id} loading={bills.isPending} error={bills.error} onRowClick={(b) => setOpen(b.id)}
        empty={{ icon: Receipt, title: 'No bills for this month', body: can('maintenance.generate') ? 'Generate them from a maintenance rule.' : undefined }}
        columns={[
          { key: 'f', header: 'Flat', cell: (b) => <span className="font-semibold tabular">{b.flatNumber}</span> },
          { key: 'n', header: 'Bill', wide: true, cell: (b) => <span className="text-sm text-muted tabular">{b.billNumber}</span> },
          { key: 'd', header: 'Due', wide: true, cell: (b) => <span className="text-sm">{formatDate(b.dueDate)}</span> },
          { key: 't', header: 'Amount', className: 'text-right tabular', cell: (b) => formatINR(b.totalPaise, true) },
          { key: 'o', header: 'Still due', className: 'text-right tabular', cell: (b) => (b.outstandingPaise ? formatINR(b.outstandingPaise, true) : '—') },
          { key: 's', header: 'Status', cell: (b) => { const t = billTone(b); return <Badge tone={t.tone}>{t.label}</Badge>; } },
        ]}
      />
      {bills.data && <Pagination page={page} limit={25} total={bills.data.total} onPage={setPage} />}
      {open && <BillDialog billId={open} onClose={() => setOpen(null)} />}
      {generating && <GenerateDialog initialPeriod={period || thisMonth()} onClose={() => setGenerating(false)} onDone={(p) => setPeriod(p)} />}
    </>
  );
}

interface Rule { id: string; name: string; cycleMonths: number; chargeMethod: 'EQUAL' | 'PER_SQFT' | 'CUSTOM'; amountPaise: number | null; ratePaisePerSqft: number | null; dueDay: number; graceDays: number; lateFeeType: 'NONE' | 'FLAT' | 'PERCENT'; lateFeeValue: number; isActive: boolean; items: { label: string; kind: string; amountPaise: number }[]; overrides: { flatId: string; flatNumber: string; amountPaise: number; reason: string | null }[] }
const useRules = (societyId: string, enabled: boolean) => useQuery({ queryKey: ['finance', societyId, 'rules'], queryFn: async () => (await api.get<Rule[]>(`/societies/${societyId}/maintenance/rules`)).data, enabled });

function GenerateDialog({ initialPeriod, onClose, onDone }: { initialPeriod: string; onClose: () => void; onDone: (period: string) => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const rules = useRules(societyId, can('maintenance.configure'));
  const [ruleId, setRuleId] = useState('');
  const [period, setPeriod] = useState(initialPeriod);
  const [result, setResult] = useState<{ created: number; alreadyBilled: number; skipped: { flat: string; reason: string }[]; totalPaise: number; dueDate: string } | null>(null);
  const gen = useMutation({
    mutationFn: async () => (await api.post(`/societies/${societyId}/maintenance/bills/generate`, { ruleId: ruleId || rules.data?.find((r) => r.isActive)?.id, period })).data,
    onSuccess: (r) => { setResult(r); invalidateFinance(qc, societyId); onDone(period); },
  });
  const active = rules.data?.filter((r) => r.isActive) ?? [];
  return (
    <Dialog open onClose={onClose} title="Generate bills" description="One bill per flat. Flats already billed for this month are skipped, so running it again is safe."
      footer={result ? <Button onClick={onClose}>Done</Button> : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => gen.mutate()} loading={gen.isPending} disabled={!active.length || !period}>Generate</Button></>}
    >
      {result ? (
        <div className="flex flex-col gap-2 text-ink-soft">
          <p><strong className="tabular">{result.created}</strong> bill(s) created for {formatINR(result.totalPaise)}, due {formatDate(result.dueDate)}. Residents have been notified.</p>
          {result.alreadyBilled > 0 && <p className="text-sm">{result.alreadyBilled} flat(s) already had a bill for this month.</p>}
          {result.skipped.length > 0 && (
            <div className="rounded-[var(--radius-control)] bg-warn-soft p-3 text-sm text-warn">
              <p className="font-medium">Skipped {result.skipped.length} flat(s):</p>
              <ul className="mt-1 list-inside list-disc">{result.skipped.slice(0, 8).map((s) => <li key={s.flat}>{s.flat}: {s.reason}</li>)}</ul>
              {result.skipped.length > 8 && <p>…and {result.skipped.length - 8} more.</p>}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {gen.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(gen.error)}</p>}
          {active.length === 0 && rules.data && <p className="text-sm text-bad">Create a maintenance rule first (Rules tab).</p>}
          <Field label="Rule">{(p) => <Select {...p} value={ruleId || active[0]?.id || ''} onChange={(e) => setRuleId(e.target.value)}>{active.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>}</Field>
          <Field label="Billing month">{(p) => <Input {...p} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />}</Field>
        </div>
      )}
    </Dialog>
  );
}

function PaymentsTab() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'SUBMITTED' | 'VERIFIED' | 'REJECTED' | ''>('SUBMITTED');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<{ kind: 'verify' | 'reject' | 'refund'; p: Payment } | null>(null);
  const [reason, setReason] = useState('');
  const [recording, setRecording] = useState(false);
  const [flatId, setFlatId] = useState('');
  const payments = usePayments(societyId, { status: status || undefined, page, limit: 25 });
  const act = useMutation({
    mutationFn: ({ kind, p }: NonNullable<typeof action>) => api.post(`/societies/${societyId}/payments/${p.id}/${kind}`, kind === 'verify' ? undefined : { reason }),
    onSuccess: (_, { kind }) => { toast.success(kind === 'verify' ? 'Verified, receipt issued' : kind === 'reject' ? 'Payment rejected' : 'Payment refunded'); setAction(null); setReason(''); invalidateFinance(qc, societyId); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <Select value={status} onChange={(e) => (setStatus(e.target.value as typeof status), setPage(1))} className="h-9 max-w-56 text-sm" aria-label="Status">
          <option value="SUBMITTED">Waiting for verification</option><option value="VERIFIED">Verified</option><option value="REJECTED">Not accepted</option><option value="">All</option>
        </Select>
        <div className="flex-1" />
        {can('maintenance.record_payment', 'ALL') && <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setRecording(true)}>Record a payment</Button>}
      </div>
      <DataTable<Payment>
        caption="Payments" rows={payments.data?.items} rowKey={(p) => p.id} loading={payments.isPending} error={payments.error}
        empty={{ icon: Receipt, title: status === 'SUBMITTED' ? 'Nothing waiting for verification' : 'No payments' }}
        columns={[
          { key: 'f', header: 'Flat', cell: (p) => <span className="font-semibold tabular">{p.flatNumber}</span> },
          { key: 'a', header: 'Amount', className: 'tabular', cell: (p) => formatINR(p.amountPaise, true) },
          { key: 'm', header: 'How', wide: true, cell: (p) => <span className="text-sm">{METHOD_LABEL[p.method]}{p.reference ? `, ${p.reference}` : ''}<span className="block text-muted">Paid {formatDate(p.paidOn)}, by {p.submittedByName}</span></span> },
          { key: 'x', header: '', wide: true, cell: (p) => <span className="flex gap-3">{p.hasProof && <ProofLink paymentId={p.id} />}{p.receiptNumber && <ReceiptLink paymentId={p.id} receiptNumber={p.receiptNumber} />}</span> },
          { key: 's', header: 'Status', cell: (p) => <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge> },
          {
            key: 'act', header: '', className: 'text-right',
            cell: (p) => can('maintenance.verify_payment') && (
              <div className="flex justify-end gap-1">
                {p.status === 'SUBMITTED' && <Button size="sm" icon={<Check className="size-4" />} onClick={() => setAction({ kind: 'verify', p })}>Verify</Button>}
                {p.status === 'SUBMITTED' && <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => setAction({ kind: 'reject', p })}>Reject</Button>}
                {p.status === 'VERIFIED' && <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'refund', p })}>Refund</Button>}
              </div>
            ),
          },
        ]}
      />
      {payments.data && <Pagination page={page} limit={25} total={payments.data.total} onPage={setPage} />}
      {action && (
        <ConfirmDialog open
          title={action.kind === 'verify' ? `Verify ${formatINR(action.p.amountPaise, true)} from ${action.p.flatNumber}?` : action.kind === 'reject' ? 'Reject this payment?' : 'Refund this payment?'}
          message={action.kind === 'verify' ? 'Only verify money you can see in the society’s account. It is applied to the oldest unpaid bills and a receipt is issued.' : action.kind === 'reject' ? 'The resident is told why. Their dues do not change.' : 'The bills it paid become unpaid again and the refund is recorded in the statement.'}
          confirmLabel={action.kind === 'verify' ? 'Verify payment' : action.kind === 'reject' ? 'Reject payment' : 'Refund payment'}
          tone={action.kind === 'verify' ? 'primary' : 'danger'} loading={act.isPending} onConfirm={() => act.mutate(action)} onClose={() => setAction(null)}
        >
          {action.kind !== 'verify' && <Field label="Reason" hint="Shown to the resident.">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />}</Field>}
        </ConfirmDialog>
      )}
      {recording && (flatId ? (
        <PayDialog flatId={flatId} flatNumber="" suggestedPaise={0} onClose={() => { setRecording(false); setFlatId(''); }} />
      ) : (
        <Dialog open onClose={() => setRecording(false)} title="Record a payment" width="sm" footer={<Button variant="secondary" onClick={() => setRecording(false)}>Cancel</Button>}>
          <FlatPicker value={flatId} onChange={setFlatId} label="Which flat paid?" />
        </Dialog>
      ))}
    </>
  );
}

function RulesTab() {
  const { societyId } = useAccess();
  const rules = useRules(societyId, true);
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const describe = (r: Rule) =>
    r.chargeMethod === 'EQUAL' ? `${formatINR(r.amountPaise ?? 0)} per flat` : r.chargeMethod === 'PER_SQFT' ? `${formatINR(r.ratePaisePerSqft ?? 0, true)} per sq ft` : 'Custom amount per flat';
  return (
    <>
      <div className="flex justify-end px-4 py-3"><Button size="sm" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>New rule</Button></div>
      <ul className="divide-y divide-line">
        {rules.data?.length === 0 && <li className="px-4 py-6 text-sm text-muted">No rules yet. A rule sets how much each flat pays and when.</li>}
        {rules.data?.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-semibold">{r.name} {!r.isActive && <Badge className="ml-1">Off</Badge>}</p>
              <p className="text-sm text-muted">
                {describe(r)}{r.items.map((i) => ` + ${i.label} ${formatINR(i.amountPaise)}`).join('')}, every {r.cycleMonths === 1 ? 'month' : `${r.cycleMonths} months`}, due on day {r.dueDay}
                {r.lateFeeType !== 'NONE' && `, late fee ${r.lateFeeType === 'PERCENT' ? `${r.lateFeeValue / 100}%` : formatINR(r.lateFeeValue)} after ${r.graceDays} day(s)`}
              </p>
              {r.overrides.length > 0 && <p className="text-sm text-muted">Custom amounts: {r.overrides.map((o) => `${o.flatNumber} ${formatINR(o.amountPaise)}`).join(', ')}</p>}
            </div>
            <Button size="sm" variant="secondary" icon={<Settings2 className="size-4" />} onClick={() => setEditing(r)}>Edit</Button>
          </li>
        ))}
      </ul>
      {editing && <RuleDialog rule={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function RuleDialog({ rule, onClose }: { rule?: Rule; onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const [v, setV] = useState({
    name: rule?.name ?? 'Monthly maintenance', cycleMonths: rule?.cycleMonths ?? 1, chargeMethod: rule?.chargeMethod ?? 'EQUAL',
    amount: rule?.amountPaise ? paiseToRupeesInput(rule.amountPaise) : '', rate: rule?.ratePaisePerSqft ? paiseToRupeesInput(rule.ratePaisePerSqft) : '',
    dueDay: rule?.dueDay ?? 10, graceDays: rule?.graceDays ?? 7, lateFeeType: rule?.lateFeeType ?? 'NONE',
    lateFee: rule ? (rule.lateFeeType === 'PERCENT' ? String(rule.lateFeeValue / 100) : paiseToRupeesInput(rule.lateFeeValue)) : '', isActive: rule?.isActive ?? true,
  });
  const [items, setItems] = useState(rule?.items.map((i) => ({ label: i.label, kind: i.kind, amount: paiseToRupeesInput(i.amountPaise) })) ?? []);
  const [ov, setOv] = useState({ flatId: '', amount: '' });
  const save = useMutation({
    mutationFn: () => {
      const lateFeeValue = v.lateFeeType === 'PERCENT' ? Math.round(Number(v.lateFee || 0) * 100) : v.lateFeeType === 'FLAT' ? rupeesToPaise(v.lateFee || '0') : 0;
      const body = {
        name: v.name, cycleMonths: v.cycleMonths, chargeMethod: v.chargeMethod, dueDay: v.dueDay, graceDays: v.graceDays, lateFeeType: v.lateFeeType, lateFeeValue, isActive: v.isActive,
        amountPaise: v.chargeMethod === 'EQUAL' ? rupeesToPaise(v.amount) ?? undefined : undefined,
        ratePaisePerSqft: v.chargeMethod === 'PER_SQFT' ? rupeesToPaise(v.rate) ?? undefined : undefined,
        items: items.filter((i) => i.label.trim() && rupeesToPaise(i.amount) !== null).map((i) => ({ label: i.label.trim(), kind: i.kind, amountPaise: rupeesToPaise(i.amount) })),
      };
      return rule ? api.put(`/societies/${societyId}/maintenance/rules/${rule.id}`, body) : api.post(`/societies/${societyId}/maintenance/rules`, body);
    },
    onSuccess: () => { toast.success('Rule saved. New bills use it; existing bills don’t change.'); invalidateFinance(qc, societyId); onClose(); },
  });
  const override = useMutation({
    mutationFn: (remove: boolean) => api.put(`/societies/${societyId}/maintenance/rules/${rule!.id}/overrides`, { flatId: ov.flatId, amountPaise: remove ? undefined : rupeesToPaise(ov.amount) }),
    onSuccess: () => { toast.success('Custom amount saved'); setOv({ flatId: '', amount: '' }); invalidateFinance(qc, societyId); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onClose={onClose} title={rule ? `Edit ${rule.name}` : 'New maintenance rule'} width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending}>Save rule</Button></>}
    >
      <div className="flex flex-col gap-4">
        {save.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(save.error)}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
          <Field label="Billed every">{(p) => <Select {...p} value={v.cycleMonths} onChange={(e) => setV({ ...v, cycleMonths: Number(e.target.value) })}><option value={1}>Month</option><option value={3}>Quarter</option><option value={6}>Six months</option><option value={12}>Year</option></Select>}</Field>
          <Field label="Charge">{(p) => <Select {...p} value={v.chargeMethod} onChange={(e) => setV({ ...v, chargeMethod: e.target.value as typeof v.chargeMethod })}><option value="EQUAL">Same amount for every flat</option><option value="PER_SQFT">By area (per sq ft)</option><option value="CUSTOM">Custom amount per flat</option></Select>}</Field>
          {v.chargeMethod === 'EQUAL' && <Field label="Amount per bill (₹)">{(p) => <Input {...p} inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />}</Field>}
          {v.chargeMethod === 'PER_SQFT' && <Field label="Rate per sq ft (₹)">{(p) => <Input {...p} inputMode="decimal" value={v.rate} onChange={(e) => setV({ ...v, rate: e.target.value })} />}</Field>}
          <Field label="Due on day" hint="Of the billing month, 1–28">{(p) => <Input {...p} type="number" min={1} max={28} value={v.dueDay} onChange={(e) => setV({ ...v, dueDay: Number(e.target.value) })} />}</Field>
          <Field label="Grace days">{(p) => <Input {...p} type="number" min={0} max={60} value={v.graceDays} onChange={(e) => setV({ ...v, graceDays: Number(e.target.value) })} />}</Field>
          <Field label="Late fee">{(p) => <Select {...p} value={v.lateFeeType} onChange={(e) => setV({ ...v, lateFeeType: e.target.value as typeof v.lateFeeType })}><option value="NONE">None</option><option value="PERCENT">Percent of what is unpaid</option><option value="FLAT">Fixed amount</option></Select>}</Field>
          {v.lateFeeType !== 'NONE' && <Field label={v.lateFeeType === 'PERCENT' ? 'Late fee (%)' : 'Late fee (₹)'}>{(p) => <Input {...p} inputMode="decimal" value={v.lateFee} onChange={(e) => setV({ ...v, lateFee: e.target.value })} />}</Field>}
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">Extra charges on every bill</legend>
          {items.map((it, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[1.5fr_1fr_8rem_auto]">
              <Input aria-label="Label" value={it.label} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Sinking fund" />
              <Select aria-label="Kind" value={it.kind} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))}><option value="SINKING_FUND">Sinking fund</option><option value="FACILITY">Facility</option><option value="OTHER">Other</option></Select>
              <Input aria-label="Amount (₹)" inputMode="decimal" value={it.amount} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} placeholder="₹" />
              <Button variant="ghost" size="sm" aria-label="Remove charge" icon={<Trash2 className="size-4" />} onClick={() => setItems(items.filter((_, j) => j !== i))} />
            </div>
          ))}
          <Button variant="ghost" size="sm" className="self-start" icon={<Plus className="size-4" />} onClick={() => setItems([...items, { label: '', kind: 'SINKING_FUND', amount: '' }])}>Add a charge</Button>
        </fieldset>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} className="size-4 accent-[var(--color-action)]" />Use this rule for new bills</label>
        {rule && (
          <fieldset className="flex flex-col gap-2 border-t border-line pt-4">
            <legend className="mb-1.5 text-sm font-medium">Custom amount for one flat</legend>
            <FlatPicker value={ov.flatId} onChange={(id) => setOv({ ...ov, flatId: id })} />
            <div className="flex gap-2">
              <Input aria-label="Custom amount (₹)" inputMode="decimal" placeholder="Amount per bill (₹)" value={ov.amount} onChange={(e) => setOv({ ...ov, amount: e.target.value })} />
              <Button variant="secondary" disabled={!ov.flatId || rupeesToPaise(ov.amount) === null} loading={override.isPending} onClick={() => override.mutate(false)}>Set</Button>
              <Button variant="ghost" disabled={!ov.flatId} onClick={() => override.mutate(true)}>Remove</Button>
            </div>
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
