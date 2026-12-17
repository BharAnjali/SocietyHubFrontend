import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Plus, Siren, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { EmptyState } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/format';

interface Contact { id: string; name: string; category: string; phone: string; notes: string | null; sortOrder: number }
interface Alert { id: string; title: string; body: string | null; recipients: number; createdAt: string; sentByName: string }
const CATEGORY: Record<string, string> = { POLICE: 'Police', FIRE: 'Fire', AMBULANCE: 'Ambulance', HOSPITAL: 'Hospital', SECURITY: 'Security', ELECTRICITY: 'Electricity', WATER: 'Water', GAS: 'Gas', LIFT: 'Lift', OTHER: 'Other' };

export function EmergencyPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const broadcast = can('emergency.broadcast');
  const [adding, setAdding] = useState(false);
  const [alert, setAlert] = useState({ title: '', body: '' });
  const [confirming, setConfirming] = useState(false);
  const contacts = useQuery({ queryKey: ['emergency', societyId, 'contacts'], queryFn: async () => (await api.get<Contact[]>(`/societies/${societyId}/emergency/contacts`)).data });
  const alerts = useQuery({ queryKey: ['emergency', societyId, 'alerts'], queryFn: async () => (await api.get<Alert[]>(`/societies/${societyId}/emergency/alerts`)).data });
  const send = useMutation({
    mutationFn: async () => (await api.post<Alert>(`/societies/${societyId}/emergency/alerts`, { title: alert.title.trim(), body: alert.body.trim() || undefined })).data,
    onSuccess: (a) => { toast.success(`Alert sent to ${a.recipients} members`); setAlert({ title: '', body: '' }); setConfirming(false); void qc.invalidateQueries({ queryKey: ['emergency', societyId] }); },
    onError: (e) => { toast.error(errorMessage(e)); setConfirming(false); },
  });
  const remove = useMutation({
    mutationFn: (c: Contact) => api.delete(`/societies/${societyId}/emergency/contacts/${c.id}`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['emergency', societyId, 'contacts'] }),
  });
  return (
    <>
      <PageHeader title="Emergency" description="Numbers to call in an emergency, and alerts sent to everyone in the society."
        actions={broadcast && <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add contact</Button>} />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Emergency numbers">
          {contacts.data?.length === 0 ? <EmptyState icon={Phone} title="No numbers yet" /> : (
            <ul className="divide-y divide-line">
              {contacts.data?.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-sm text-muted">{CATEGORY[c.category]}{c.notes ? `, ${c.notes}` : ''}</p>
                  </div>
                  <a href={`tel:${c.phone}`} className="tabular inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong px-3 font-semibold hover:bg-wash"><Phone className="size-4 text-action" aria-hidden />{c.phone}</a>
                  {broadcast && <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} aria-label={`Remove ${c.name}`} onClick={() => remove.mutate(c)} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <div className="flex flex-col gap-6">
          {broadcast && (
            <Panel title="Send an emergency alert" padded>
              <form className="flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), setConfirming(true))}>
                <Field label="What is happening, and what should people do">{(p) => <Input {...p} value={alert.title} maxLength={120} onChange={(e) => setAlert({ ...alert, title: e.target.value })} placeholder="e.g. Fire alarm in Tower B. Use the stairs." />}</Field>
                <Field label="Details" optional>{(p) => <Textarea {...p} rows={2} value={alert.body} onChange={(e) => setAlert({ ...alert, body: e.target.value })} />}</Field>
                <Button type="submit" variant="danger" icon={<Siren className="size-4" />} disabled={alert.title.trim().length < 5}>Send to everyone</Button>
              </form>
            </Panel>
          )}
          <Panel title="Recent alerts">
            {alerts.data?.length === 0 ? <p className="px-4 py-4 text-sm text-muted">No alerts have been sent.</p> : (
              <ul className="divide-y divide-line">
                {alerts.data?.map((a) => (
                  <li key={a.id} className="px-4 py-3">
                    <p className="font-medium text-bad">{a.title}</p>
                    {a.body && <p className="text-sm text-ink-soft">{a.body}</p>}
                    <p className="text-sm text-muted">{formatDateTime(a.createdAt)} by {a.sentByName}, to {a.recipients} members</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
      <ConfirmDialog open={confirming} title="Send this alert to every member now?" message={`“${alert.title.trim()}” goes to everyone at the highest priority. It cannot be recalled.`}
        confirmLabel="Send alert" tone="danger" loading={send.isPending} onConfirm={() => send.mutate()} onClose={() => setConfirming(false)} />
      {adding && <ContactDialog onClose={() => setAdding(false)} onDone={() => (setAdding(false), void qc.invalidateQueries({ queryKey: ['emergency', societyId, 'contacts'] }))} next={contacts.data?.length ?? 0} />}
    </>
  );
}

function ContactDialog({ onClose, onDone, next }: { onClose: () => void; onDone: () => void; next: number }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({ name: '', category: 'HOSPITAL', phone: '', notes: '' });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/emergency/contacts`, { name: v.name.trim(), category: v.category, phone: v.phone, notes: v.notes.trim() || undefined, sortOrder: next }),
    onSuccess: () => { toast.success('Added'); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title="Add an emergency number" width="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={v.name.trim().length < 2 || v.phone.trim().length < 3}>Add</Button></>}>
      <div className="flex flex-col gap-4">
        {go.isError && <p role="alert" className="text-sm text-bad">{errorMessage(go.error)}</p>}
        <Field label="Name">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />}</Field>
        <Field label="Type">{(p) => <Select {...p} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{Object.entries(CATEGORY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
        <Field label="Phone">{(p) => <Input {...p} type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />}</Field>
        <Field label="Note" optional>{(p) => <Input {...p} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}
