import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Download, FileText, IndianRupee, Plus, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, rupeesToPaise } from '../../utils/money';
import { fileUrl, METHOD_LABEL } from './api';

interface Expense { id: string; title: string; category: string; amountPaise: number; expenseDate: string; vendorName: string | null; status: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'PAID' | 'CANCELLED'; requiredApprovals: number; approvals: number; hasInvoice: boolean; createdByName: string; iDecided: boolean; mine: boolean }
const STATUS: Record<Expense['status'], { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Awaiting approval', tone: 'warn' }, APPROVED: { label: 'Approved, to pay', tone: 'info' }, PAID: { label: 'Paid', tone: 'good' },
  REJECTED: { label: 'Rejected', tone: 'bad' }, CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};
type Tab = 'SUBMITTED' | 'APPROVED' | 'PAID' | '';

export function ExpensesPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('SUBMITTED');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<Expense | null>(null);
  const list = useQuery({
    queryKey: ['finance', societyId, 'expenses', tab, q, page],
    queryFn: async () => (await api.get<Page<Expense>>(`/societies/${societyId}/expenses`, { params: { status: tab || undefined, q: q || undefined, page, limit: 25 } })).data,
    placeholderData: (prev) => prev,
  });
  const decide = useMutation({
    mutationFn: ({ e, decision }: { e: Expense; decision: 'APPROVED' | 'REJECTED' }) => api.post(`/societies/${societyId}/expenses/${e.id}/decision`, { decision }),
    onSuccess: (_, { decision }) => { toast.success(decision === 'APPROVED' ? 'Approved' : 'Rejected'); void qc.invalidateQueries({ queryKey: ['finance', societyId] }); },
    onError: (err) => toast.error(errorMessage(err)),
  });
  return (
    <>
      <PageHeader title="Expenses" description="Spending is approved by someone other than the person who records it; large amounts need more than one approver."
        actions={<>
          {can('expenses.export') && <a href={fileUrl(societyId, 'expenses/export.csv')} className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-panel px-4 font-medium hover:bg-wash"><Download className="size-4" /> CSV</a>}
          {can('expenses.create') && <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Record expense</Button>}
        </>}
      />
      <Panel>
        <Tabs<Tab> label="Expense status" value={tab} onChange={(t) => (setTab(t), setPage(1))} tabs={[{ value: 'SUBMITTED', label: 'Awaiting approval' }, { value: 'APPROVED', label: 'To pay' }, { value: 'PAID', label: 'Paid' }, { value: '', label: 'All' }]} />
        <div className="px-4 py-3"><SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Title or vendor" label="Search expenses" /></div>
        <DataTable<Expense>
          caption="Expenses" rows={list.data?.items} rowKey={(e) => e.id} loading={list.isPending} error={list.error}
          empty={{ icon: IndianRupee, title: 'Nothing here' }}
          columns={[
            { key: 't', header: 'Expense', cell: (e) => <div><p className="font-medium">{e.title}</p><p className="text-sm text-muted">{e.category}{e.vendorName ? `, ${e.vendorName}` : ''}, {formatDate(e.expenseDate)}</p></div> },
            { key: 'a', header: 'Amount', className: 'tabular', cell: (e) => formatINR(e.amountPaise, true) },
            { key: 'ap', header: 'Approvals', wide: true, className: 'tabular text-sm', cell: (e) => `${e.approvals} of ${e.requiredApprovals}` },
            { key: 'i', header: '', wide: true, cell: (e) => e.hasInvoice && <a href={fileUrl(societyId, `expenses/${e.id}/invoice`)} className="inline-flex items-center gap-1 text-sm font-medium text-action hover:underline"><FileText className="size-3.5" />Invoice</a> },
            { key: 's', header: 'Status', cell: (e) => <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge> },
            {
              key: 'act', header: '', className: 'text-right',
              cell: (e) => (
                <div className="flex justify-end gap-1">
                  {e.status === 'SUBMITTED' && can('expenses.approve') && !e.mine && !e.iDecided && (<>
                    <Button size="sm" icon={<Check className="size-4" />} onClick={() => decide.mutate({ e, decision: 'APPROVED' })}>Approve</Button>
                    <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => decide.mutate({ e, decision: 'REJECTED' })}>Reject</Button>
                  </>)}
                  {e.status === 'SUBMITTED' && e.mine && <span className="text-sm text-muted">Needs another approver</span>}
                  {e.status === 'APPROVED' && can('expenses.pay') && <Button size="sm" onClick={() => setPaying(e)}>Mark paid</Button>}
                </div>
              ),
            },
          ]}
        />
        {list.data && <Pagination page={page} limit={25} total={list.data.total} onPage={setPage} />}
      </Panel>
      {adding && <AddExpenseDialog onClose={() => setAdding(false)} />}
      {paying && <PayExpenseDialog e={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function AddExpenseDialog({ onClose }: { onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['finance', societyId, 'expense-categories'], queryFn: async () => (await api.get<{ id: string; name: string }[]>(`/societies/${societyId}/expenses/categories`)).data });
  const ref = useRef<HTMLInputElement>(null);
  const [v, setV] = useState({ categoryId: '', title: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10), vendorName: '', description: '' });
  const [file, setFile] = useState<File | null>(null);
  const paise = rupeesToPaise(v.amount);
  const create = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.append('categoryId', v.categoryId || cats.data![0]!.id);
      body.append('title', v.title.trim());
      body.append('amountPaise', String(paise));
      body.append('expenseDate', v.expenseDate);
      if (v.vendorName.trim()) body.append('vendorName', v.vendorName.trim());
      if (v.description.trim()) body.append('description', v.description.trim());
      if (file) body.append('file', file);
      return api.post(`/societies/${societyId}/expenses`, body);
    },
    onSuccess: () => { toast.success('Recorded. Approvers have been notified.'); void qc.invalidateQueries({ queryKey: ['finance', societyId] }); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title="Record an expense" width="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={!paise || v.title.trim().length < 3 || !cats.data?.length}>Submit for approval</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {create.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad sm:col-span-2">{errorMessage(create.error)}</p>}
        <Field label="What was it for" className="sm:col-span-2">{(p) => <Input {...p} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus />}</Field>
        <Field label="Category">{(p) => <Select {...p} value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value })}>{cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
        <Field label="Amount (₹)">{(p) => <Input {...p} inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />}</Field>
        <Field label="Date">{(p) => <Input {...p} type="date" value={v.expenseDate} onChange={(e) => setV({ ...v, expenseDate: e.target.value })} />}</Field>
        <Field label="Vendor" optional>{(p) => <Input {...p} value={v.vendorName} onChange={(e) => setV({ ...v, vendorName: e.target.value })} />}</Field>
        <Field label="Invoice" optional className="sm:col-span-2">
          {(p) => (
            <div className="flex items-center gap-3">
              <input {...p} ref={ref} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => ref.current?.click()}>Choose file</Button>
              <span className="truncate text-sm text-muted">{file?.name ?? 'No file chosen'}</span>
            </div>
          )}
        </Field>
        <Field label="Notes" optional className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}

function PayExpenseDialog({ e, onClose }: { e: Expense; onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const [method, setMethod] = useState('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const pay = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/expenses/${e.id}/pay`, { method, reference: reference || undefined }),
    onSuccess: () => { toast.success('Marked as paid'); void qc.invalidateQueries({ queryKey: ['finance', societyId] }); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title={`Pay ${formatINR(e.amountPaise, true)} for “${e.title}”`} width="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => pay.mutate()} loading={pay.isPending}>Mark paid</Button></>}>
      <div className="flex flex-col gap-4">
        {pay.isError && <p role="alert" className="text-sm text-bad">{errorMessage(pay.error)}</p>}
        <Field label="Paid by">{(p) => <Select {...p} value={method} onChange={(ev) => setMethod(ev.target.value)}>{['BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH', 'OTHER'].map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</Select>}</Field>
        <Field label="Reference" optional>{(p) => <Input {...p} value={reference} onChange={(ev) => setReference(ev.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
