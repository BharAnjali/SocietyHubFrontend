import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, paiseToRupeesInput, rupeesToPaise } from '../../utils/money';
import { billTone, fileUrl, invalidateFinance, METHOD_LABEL, type BillDetail } from './api';


export function BillDialog({ billId, onClose }: { billId: string; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const b = useQuery({ queryKey: ['finance', societyId, 'bill', billId], queryFn: async () => (await api.get<BillDetail>(`/societies/${societyId}/maintenance/bills/${billId}`)).data });
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const cancel = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/maintenance/bills/${billId}/cancel`, { reason }),
    onSuccess: () => { toast.success('Bill cancelled'); invalidateFinance(qc, societyId); onClose(); },
  });
  const d = b.data;
  const t = d && billTone(d);
  return (
    <Dialog open onClose={onClose} title={d ? `Bill ${d.billNumber}` : 'Bill'} description={d && `Flat ${d.flatNumber}, ${d.ruleName}, ${formatDate(d.periodStart)} to ${formatDate(d.periodEnd)}`}
      footer={d && (
        <>
          {can('maintenance.cancel') && d.status !== 'CANCELLED' && d.paidPaise === 0 && !cancelling && <Button variant="ghost" className="mr-auto text-bad" onClick={() => setCancelling(true)}>Cancel bill</Button>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </>
      )}
    >
      {b.isPending ? <Spinner /> : b.isError ? <ErrorState error={b.error} /> : d && t && (
        <div className="flex flex-col gap-4">
          <p className="flex flex-wrap items-center gap-2"><Badge tone={t.tone}>{t.label}</Badge><span className="text-sm text-muted">Due {formatDate(d.dueDate)}</span></p>
          <table className="w-full text-sm">
            <tbody>
              {d.items.map((i, k) => <tr key={k} className="border-b border-line"><td className="py-1.5">{i.label}</td><td className="py-1.5 text-right tabular">{formatINR(i.amountPaise, true)}</td></tr>)}
              <tr className="font-semibold"><td className="py-1.5">Total</td><td className="py-1.5 text-right tabular">{formatINR(d.totalPaise, true)}</td></tr>
              <tr><td className="py-1">Paid</td><td className="py-1 text-right tabular">{formatINR(d.paidPaise, true)}</td></tr>
              <tr className="font-semibold"><td className="py-1">Still due</td><td className="py-1 text-right tabular">{formatINR(d.outstandingPaise, true)}</td></tr>
            </tbody>
          </table>
          {d.arrearsPaise > 0 && <p className="text-sm text-muted">When this bill was issued the flat already owed {formatINR(d.arrearsPaise)} from earlier bills.</p>}
          {d.payments.length > 0 && (
            <div>
              <p className="mb-1 text-sm font-medium">Payments applied</p>
              <ul className="space-y-1 text-sm">{d.payments.map((p) => <li key={p.id} className="flex justify-between"><span>{p.receiptNumber}, {METHOD_LABEL[p.method]}, {formatDate(p.paidOn)}</span><span className="tabular">{formatINR(p.amountPaise, true)}</span></li>)}</ul>
            </div>
          )}
          {d.cancelledReason && <p className="text-sm text-bad">Cancelled: {d.cancelledReason}</p>}
          {cancelling && (
            <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line p-3">
              <Field label="Why is it being cancelled?">{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />}</Field>
              {cancel.isError && <p role="alert" className="text-sm text-bad">{errorMessage(cancel.error)}</p>}
              <div className="flex justify-end gap-2"><Button size="sm" variant="secondary" onClick={() => setCancelling(false)}>Keep bill</Button><Button size="sm" variant="danger" onClick={() => cancel.mutate()} loading={cancel.isPending} disabled={reason.trim().length < 3}>Cancel bill</Button></div>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** Households submit a payment for verification; the office can record and verify at once. */
export function PayDialog({ flatId, flatNumber, suggestedPaise, onClose }: { flatId: string; flatNumber: string; suggestedPaise: number; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const office = can('maintenance.verify_payment');
  const fileRef = useRef<HTMLInputElement>(null);
  const [v, setV] = useState({ amount: suggestedPaise > 0 ? paiseToRupeesInput(suggestedPaise) : '', method: 'UPI', reference: '', paidOn: new Date().toISOString().slice(0, 10), note: '', verifyNow: office });
  const [file, setFile] = useState<File | null>(null);
  const paise = rupeesToPaise(v.amount);
  const submit = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.append('flatId', flatId);
      body.append('amountPaise', String(paise));
      body.append('method', v.method);
      body.append('paidOn', v.paidOn);
      if (v.reference.trim()) body.append('reference', v.reference.trim());
      if (v.note.trim()) body.append('note', v.note.trim());
      if (office && v.verifyNow) body.append('verifyNow', 'true');
      if (file) body.append('file', file);
      return api.post(`/societies/${societyId}/payments`, body);
    },
    onSuccess: () => {
      toast.success(office && v.verifyNow ? 'Payment recorded and receipt issued' : 'Payment submitted. The treasurer will verify it.');
      invalidateFinance(qc, societyId);
      onClose();
    },
  });
  return (
    <Dialog open onClose={onClose} title={flatNumber ? `Pay for flat ${flatNumber}` : 'Record a payment'}
      description={office ? 'Record money the society has received.' : 'Pay by UPI or bank transfer first, then tell the treasurer here. Your dues update once they verify it.'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => submit.mutate()} loading={submit.isPending} disabled={!paise || paise < 100}>{office && v.verifyNow ? 'Record payment' : 'Submit payment'}</Button></>}
    >
      <div className="flex flex-col gap-4">
        {submit.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(submit.error)}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₹)" error={v.amount && !paise ? 'Enter an amount like 3500 or 3500.50' : undefined}>{(p) => <Input {...p} inputMode="decimal" className="tabular" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} autoFocus />}</Field>
          <Field label="Paid on">{(p) => <Input {...p} type="date" max={new Date().toISOString().slice(0, 10)} value={v.paidOn} onChange={(e) => setV({ ...v, paidOn: e.target.value })} />}</Field>
          <Field label="Method">{(p) => <Select {...p} value={v.method} onChange={(e) => setV({ ...v, method: e.target.value })}>{['UPI', 'BANK_TRANSFER', 'CHEQUE', 'CASH', 'OTHER'].map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</Select>}</Field>
          <Field label="Transaction reference" optional={v.method === 'CASH'}>{(p) => <Input {...p} value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} placeholder="UPI or bank reference" />}</Field>
        </div>
        <Field label="Screenshot or slip" optional hint="PDF or image, up to 10 MB. It helps the treasurer find the payment.">
          {(p) => (
            <div className="flex items-center gap-3">
              <input {...p} ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()}>Choose file</Button>
              <span className="truncate text-sm text-muted">{file?.name ?? 'No file chosen'}</span>
            </div>
          )}
        </Field>
        <Field label="Note" optional>{(p) => <Textarea {...p} rows={2} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />}</Field>
        {office && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.verifyNow} onChange={(e) => setV({ ...v, verifyNow: e.target.checked })} className="size-4 accent-[var(--color-action)]" />
            The society has received this money: verify it and issue a receipt now
          </label>
        )}
      </div>
    </Dialog>
  );
}

export function ReceiptLink({ paymentId, receiptNumber }: { paymentId: string; receiptNumber: string }) {
  const { societyId } = useAccess();
  return (
    <a href={fileUrl(societyId, `payments/${paymentId}/receipt.pdf`)} className="inline-flex items-center gap-1 text-sm font-medium text-action hover:underline" onClick={(e) => e.stopPropagation()}>
      <Download className="size-3.5" aria-hidden /> {receiptNumber}
    </a>
  );
}

export function ProofLink({ paymentId }: { paymentId: string }) {
  const { societyId } = useAccess();
  return (
    <a href={fileUrl(societyId, `payments/${paymentId}/proof`)} className="inline-flex items-center gap-1 text-sm font-medium text-action hover:underline" onClick={(e) => e.stopPropagation()}>
      <FileText className="size-3.5" aria-hidden /> Proof
    </a>
  );
}
