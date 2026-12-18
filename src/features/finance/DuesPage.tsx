import { Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { EmptyState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { formatDate, formatDateTime } from '../../utils/format';
import { formatINR } from '../../utils/money';
import { useFlats } from '../flats/api';
import { billTone, METHOD_LABEL, PAYMENT_STATUS, useBills, useLedger, usePayments, type Bill } from './api';
import { BillDialog, PayDialog, ReceiptLink } from './shared';

/** A household's money page: what is owed, what was paid, receipts and the statement. */
export function DuesPage() {
  const { societyId } = useAccess();
  const flats = useFlats(societyId, { limit: 20 });
  const [flatId, setFlatId] = useState<string | null>(null);
  if (flats.isPending) return <Spinner />;
  const list = flats.data?.items ?? [];
  const current = list.find((f) => f.id === flatId) ?? list[0];
  return (
    <>
      <PageHeader title="My dues" description="Bills for your flat, payments and receipts." />
      {!current ? (
        <Panel><EmptyState icon={Wallet} title="You’re not linked to a flat yet">Ask the society office to add you to your flat.</EmptyState></Panel>
      ) : (
        <>
          {list.length > 1 && (
            <div role="tablist" aria-label="Flats" className="mb-4 flex flex-wrap gap-2">
              {list.map((f) => (
                <button key={f.id} role="tab" aria-selected={f.id === current.id} onClick={() => setFlatId(f.id)} className={`rounded-full border px-3 py-1 text-sm tabular ${f.id === current.id ? 'border-action bg-action text-white' : 'border-line-strong bg-panel hover:border-action'}`}>
                  Flat {f.number}
                </button>
              ))}
            </div>
          )}
          <FlatDues flatId={current.id} flatNumber={current.number} key={current.id} />
        </>
      )}
    </>
  );
}

export function FlatDues({ flatId, flatNumber }: { flatId: string; flatNumber: string }) {
  const { societyId, can } = useAccess();
  const ledger = useLedger(societyId, flatId);
  const bills = useBills(societyId, { flatId, limit: 24 });
  const payments = usePayments(societyId, { flatId, limit: 20 });
  const [bill, setBill] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const balance = ledger.data?.balancePaise ?? 0;
  const pendingPaise = (payments.data?.items ?? []).filter((p) => p.status === 'SUBMITTED').reduce((s, p) => s + p.amountPaise, 0);
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-line bg-panel p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted">{balance > 0 ? 'Amount due' : balance < 0 ? 'Paid in advance' : 'All paid up'}</p>
          <p className={`tabular text-[2rem] leading-tight font-semibold ${balance > 0 ? 'text-ink' : 'text-good'}`}>{formatINR(Math.abs(balance), true)}</p>
          {pendingPaise > 0 && <p className="text-sm text-warn">{formatINR(pendingPaise)} submitted, waiting for the treasurer to verify.</p>}
        </div>
        {can('maintenance.record_payment') && <Button icon={<Wallet className="size-4" />} onClick={() => setPaying(true)}>{balance > 0 ? 'Pay now' : 'Record a payment'}</Button>}
      </section>
      <Panel title="Bills">
        <DataTable<Bill>
          caption="Bills" rows={bills.data?.items} rowKey={(b) => b.id} loading={bills.isPending} error={bills.error} onRowClick={(b) => setBill(b.id)}
          empty={{ icon: Receipt, title: 'No bills yet' }}
          columns={[
            { key: 'p', header: 'Period', cell: (b) => <span className="font-medium">{new Date(`${b.periodStart}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</span> },
            { key: 'n', header: 'Bill', wide: true, cell: (b) => <span className="text-sm text-muted tabular">{b.billNumber}</span> },
            { key: 'd', header: 'Due', wide: true, cell: (b) => <span className="text-sm">{formatDate(b.dueDate)}</span> },
            { key: 'a', header: 'Amount', className: 'text-right tabular', cell: (b) => formatINR(b.totalPaise, true) },
            { key: 'o', header: 'Still due', className: 'text-right tabular', cell: (b) => (b.outstandingPaise ? formatINR(b.outstandingPaise, true) : '—') },
            { key: 's', header: 'Status', cell: (b) => { const t = billTone(b); return <Badge tone={t.tone}>{t.label}</Badge>; } },
          ]}
        />
      </Panel>
      <Panel title="Payments">
        <ul className="divide-y divide-line">
          {(payments.data?.items ?? []).length === 0 && <li className="px-4 py-5 text-sm text-muted">No payments yet.</li>}
          {payments.data?.items.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium tabular">{formatINR(p.amountPaise, true)} <span className="font-normal text-muted">by {METHOD_LABEL[p.method]}, {formatDate(p.paidOn)}</span></p>
                {p.rejectionReason && <p className="text-sm text-bad">{p.rejectionReason}</p>}
              </div>
              <div className="flex items-center gap-3">
                {p.receiptNumber && p.status !== 'REJECTED' && <ReceiptLink paymentId={p.id} receiptNumber={p.receiptNumber} />}
                <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Statement">
        <details className="px-4 py-3 text-sm">
          <summary className="cursor-pointer font-medium text-muted hover:text-ink">Every charge and payment for flat {flatNumber}</summary>
          <table className="mt-3 w-full">
            <thead><tr className="text-left text-muted"><th className="py-1 font-medium">When</th><th className="py-1 font-medium">What</th><th className="py-1 text-right font-medium">Charged</th><th className="py-1 text-right font-medium">Paid / reduced</th><th className="py-1 text-right font-medium">Balance</th></tr></thead>
            <tbody>
              {ledger.data?.entries.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="py-1.5 whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                  <td className="py-1.5">{e.memo ?? e.entryType}</td>
                  <td className="py-1.5 text-right tabular">{e.debitPaise ? formatINR(e.debitPaise, true) : ''}</td>
                  <td className="py-1.5 text-right tabular">{e.creditPaise ? formatINR(e.creditPaise, true) : ''}</td>
                  <td className="py-1.5 text-right tabular">{formatINR(e.balancePaise, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Panel>
      {bill && <BillDialog billId={bill} onClose={() => setBill(null)} />}
      {paying && <PayDialog flatId={flatId} flatNumber={flatNumber} suggestedPaise={Math.max(0, balance - pendingPaise)} onClose={() => setPaying(false)} />}
    </div>
  );
}
