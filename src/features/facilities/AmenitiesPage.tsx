import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Check, Clock, MapPin, Pencil, Plus, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { FlatPicker } from '../../components/ui/Pickers';
import { EmptyState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, rupeesToPaise } from '../../utils/money';

interface Amenity { id: string; name: string; description: string | null; location: string | null; openTime: string; closeTime: string; maxHours: number; concurrentBookings: number; maxBookingsPerWeek: number; requiresApproval: boolean; feePaise: number; rules: string | null; isActive: boolean }
interface Booking { id: string; amenityId: string; amenityName: string; startsAt: string; endsAt: string; status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED'; mine: boolean; flatNumber?: string; bookedByName?: string; guests?: number; purpose?: string | null; decisionNote?: string | null; feePaise?: number }
const STATUS: Record<Booking['status'], { label: string; tone: Tone }> = {
  REQUESTED: { label: 'Waiting for approval', tone: 'warn' }, APPROVED: { label: 'Confirmed', tone: 'good' }, REJECTED: { label: 'Declined', tone: 'bad' }, CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });
const span = (b: Pick<Booking, 'startsAt' | 'endsAt'>) => `${formatDate(b.startsAt)}, ${timeFmt.format(new Date(b.startsAt))}–${timeFmt.format(new Date(b.endsAt))}`;
type Tab = 'amenities' | 'mine' | 'requested' | 'upcoming';

export function AmenitiesPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const manage = can('amenities.manage');
  const tab = (params.get('view') as Tab) || 'amenities';
  const [booking, setBooking] = useState<Amenity | null>(null);
  const [editing, setEditing] = useState<Amenity | 'new' | null>(null);
  const list = useQuery({ queryKey: ['amenities', societyId, 'list'], queryFn: async () => (await api.get<Amenity[]>(`/societies/${societyId}/amenities`)).data });
  const bookings = useQuery({
    queryKey: ['amenities', societyId, 'bookings', tab],
    queryFn: async () => (await api.get<Booking[]>(`/societies/${societyId}/amenities/bookings`, { params: { view: tab } })).data,
    enabled: tab !== 'amenities',
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['amenities', societyId] });
  const cancel = useMutation({
    mutationFn: (b: Booking) => api.post(`/societies/${societyId}/amenities/bookings/${b.id}/cancel`),
    onSuccess: () => { toast.success('Booking cancelled'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const decide = useMutation({
    mutationFn: ({ b, decision }: { b: Booking; decision: 'APPROVED' | 'REJECTED' }) => api.post(`/societies/${societyId}/amenities/bookings/${b.id}/decide`, { decision }),
    onSuccess: (_, { decision }) => { toast.success(decision === 'APPROVED' ? 'Confirmed. They have been told.' : 'Declined'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const tabs: { value: Tab; label: string }[] = [
    { value: 'amenities', label: 'Amenities' },
    ...(can('amenities.book') ? [{ value: 'mine' as Tab, label: 'My bookings' }] : []),
    ...(manage ? [{ value: 'requested' as Tab, label: 'To approve' }, { value: 'upcoming' as Tab, label: 'All upcoming' }] : []),
  ];
  return (
    <>
      <PageHeader title="Amenities" description="Book the clubhouse, courts and guest room for your flat."
        actions={manage && <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Add amenity</Button>} />
      <Panel>
        <Tabs<Tab> label="Amenities" value={tab} onChange={(t) => setParams(t === 'amenities' ? {} : { view: t })} tabs={tabs} />
        {tab === 'amenities' ? (
          list.isPending ? <Spinner /> : list.data?.length === 0 ? <EmptyState icon={CalendarCheck} title="No amenities set up yet" /> : (
            <ul className="grid sm:grid-cols-2">
              {list.data?.map((a) => (
                <li key={a.id} className="-mb-px -mr-px flex flex-col gap-2 border-r border-b border-line p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{a.name}</p>
                      <p className="flex flex-wrap gap-x-3 text-sm text-muted">
                        <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{a.openTime}–{a.closeTime}, up to {a.maxHours} h</span>
                        {a.location && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" aria-hidden />{a.location}</span>}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {!a.isActive && <Badge>Closed</Badge>}
                      {a.requiresApproval && <Badge tone="info">Needs approval</Badge>}
                    </div>
                  </div>
                  {a.description && <p className="text-sm text-ink-soft">{a.description}</p>}
                  <p className="text-sm text-muted">{a.feePaise ? `${formatINR(a.feePaise)} per booking` : 'Free'}; {a.maxBookingsPerWeek} per flat each week</p>
                  <div className="mt-auto flex gap-2 pt-1">
                    {can('amenities.book') && a.isActive && <Button size="sm" onClick={() => setBooking(a)}>Book</Button>}
                    {manage && <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => setEditing(a)}>Edit</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <DataTable<Booking>
            caption="Bookings" rows={bookings.data} rowKey={(b) => b.id} loading={bookings.isPending} error={bookings.error}
            empty={{ icon: CalendarCheck, title: tab === 'requested' ? 'Nothing waiting for approval' : 'No bookings' }}
            columns={[
              { key: 'a', header: 'Amenity', cell: (b) => <div><p className="font-medium">{b.amenityName}</p><p className="text-sm text-muted">{span(b)}</p></div> },
              { key: 'f', header: 'Flat', className: 'text-sm', cell: (b) => b.flatNumber ? <span>{b.flatNumber}{b.bookedByName && <span className="text-muted">, {b.bookedByName}</span>}</span> : '—' },
              { key: 'g', header: 'Details', wide: true, className: 'text-sm', cell: (b) => [b.purpose, b.guests ? `${b.guests} guests` : null].filter(Boolean).join(', ') || '—' },
              { key: 's', header: 'Status', cell: (b) => <Badge tone={STATUS[b.status].tone}>{STATUS[b.status].label}</Badge> },
              {
                key: 'x', header: '', className: 'text-right',
                cell: (b) => (
                  <div className="flex justify-end gap-1">
                    {b.status === 'REQUESTED' && manage && !b.mine && (<>
                      <Button size="sm" icon={<Check className="size-4" />} onClick={() => decide.mutate({ b, decision: 'APPROVED' })}>Confirm</Button>
                      <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => decide.mutate({ b, decision: 'REJECTED' })}>Decline</Button>
                    </>)}
                    {['REQUESTED', 'APPROVED'].includes(b.status) && (b.mine || manage) && new Date(b.startsAt) > new Date() && <Button size="sm" variant="ghost" onClick={() => cancel.mutate(b)}>Cancel</Button>}
                  </div>
                ),
              },
            ]}
          />
        )}
      </Panel>
      {booking && <BookDialog amenity={booking} onClose={() => setBooking(null)} onDone={() => (refresh(), setBooking(null), setParams({ view: 'mine' }))} />}
      {editing && <AmenityDialog amenity={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={() => (refresh(), setEditing(null))} />}
    </>
  );
}

function slots(open: string, close: string, step = 30) {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const out: string[] = [];
  for (let m = toMin(open); m <= toMin(close); m += step) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return out;
}

function BookDialog({ amenity, onClose, onDone }: { amenity: Amenity; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [tomorrow] = useState(() => new Date(Date.now() + 86400_000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
  const [v, setV] = useState({ flatId: '', date: tomorrow, start: '', end: '', guests: '', purpose: '' });
  const times = useMemo(() => slots(amenity.openTime, amenity.closeTime), [amenity]);
  const taken = useQuery({
    queryKey: ['amenities', societyId, 'day', amenity.id, v.date],
    queryFn: async () => (await api.get<Booking[]>(`/societies/${societyId}/amenities/bookings`, { params: { amenityId: amenity.id, date: v.date } })).data,
    enabled: !!v.date,
  });
  const go = useMutation({
    mutationFn: async () => (await api.post<Booking>(`/societies/${societyId}/amenities/${amenity.id}/bookings`, {
      flatId: v.flatId, startsAt: new Date(`${v.date}T${v.start}`).toISOString(), endsAt: new Date(`${v.date}T${v.end}`).toISOString(),
      guests: v.guests ? Number(v.guests) : undefined, purpose: v.purpose.trim() || undefined,
    })).data,
    onSuccess: (b) => { toast.success(b.status === 'APPROVED' ? 'Booked' : 'Requested. The office will confirm.'); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title={`Book ${amenity.name}`} description={amenity.rules ?? undefined} width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!v.flatId || !v.start || !v.end || v.end <= v.start}>{amenity.requiresApproval ? 'Request booking' : 'Book'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        {go.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad sm:col-span-3">{errorMessage(go.error)}</p>}
        <div className="sm:col-span-3"><FlatPicker value={v.flatId} onChange={(flatId) => setV({ ...v, flatId })} label="For flat" /></div>
        <Field label="Date">{(p) => <Input {...p} type="date" min={tomorrow.slice(0, 10)} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />}</Field>
        <Field label="From">{(p) => <Select {...p} value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })}><option value="">Start</option>{times.slice(0, -1).map((t) => <option key={t} value={t}>{t}</option>)}</Select>}</Field>
        <Field label="To">{(p) => <Select {...p} value={v.end} onChange={(e) => setV({ ...v, end: e.target.value })}><option value="">End</option>{times.filter((t) => t > v.start).map((t) => <option key={t} value={t}>{t}</option>)}</Select>}</Field>
        <div className="sm:col-span-3">
          <p className="mb-1.5 text-sm font-medium">Already booked that day</p>
          {taken.data?.length ? (
            <ul className="flex flex-wrap gap-1.5">{taken.data.map((b) => <li key={b.id}><Badge tone={b.mine ? 'info' : 'neutral'}>{timeFmt.format(new Date(b.startsAt))}–{timeFmt.format(new Date(b.endsAt))}{b.mine ? ' (yours)' : ''}</Badge></li>)}</ul>
          ) : <p className="text-sm text-muted">Nothing yet. Any time within opening hours is free.</p>}
        </div>
        <Field label="Guests" optional>{(p) => <Input {...p} type="number" min={0} max={100} value={v.guests} onChange={(e) => setV({ ...v, guests: e.target.value })} />}</Field>
        <Field label="Purpose" optional className="sm:col-span-2">{(p) => <Input {...p} value={v.purpose} onChange={(e) => setV({ ...v, purpose: e.target.value })} />}</Field>
        {amenity.feePaise > 0 && <p className="text-sm text-muted sm:col-span-3"><Users className="mr-1 inline size-3.5" aria-hidden />Fee: {formatINR(amenity.feePaise)}, collected by the office.</p>}
      </div>
    </Dialog>
  );
}

function AmenityDialog({ amenity, onClose, onDone }: { amenity: Amenity | null; onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const [v, setV] = useState({
    name: amenity?.name ?? '', description: amenity?.description ?? '', location: amenity?.location ?? '', openTime: amenity?.openTime ?? '06:00', closeTime: amenity?.closeTime ?? '22:00',
    maxHours: String(amenity?.maxHours ?? 2), concurrentBookings: String(amenity?.concurrentBookings ?? 1), maxBookingsPerWeek: String(amenity?.maxBookingsPerWeek ?? 3),
    requiresApproval: amenity?.requiresApproval ?? false, fee: amenity?.feePaise ? String(amenity.feePaise / 100) : '', rules: amenity?.rules ?? '', isActive: amenity?.isActive ?? true,
  });
  const go = useMutation({
    mutationFn: () => {
      const body = {
        name: v.name.trim(), description: v.description.trim() || undefined, location: v.location.trim() || undefined, openTime: v.openTime, closeTime: v.closeTime,
        maxHours: Number(v.maxHours), concurrentBookings: Number(v.concurrentBookings), maxBookingsPerWeek: Number(v.maxBookingsPerWeek), requiresApproval: v.requiresApproval,
        feePaise: v.fee ? rupeesToPaise(v.fee) : 0, rules: v.rules.trim() || undefined, isActive: v.isActive,
      };
      return amenity ? api.patch(`/societies/${societyId}/amenities/${amenity.id}`, body) : api.post(`/societies/${societyId}/amenities`, body);
    },
    onSuccess: () => { toast.success('Saved'); onDone(); },
  });
  const num = (k: 'maxHours' | 'concurrentBookings' | 'maxBookingsPerWeek', label: string, hint?: string) => (
    <Field label={label} hint={hint}>{(p) => <Input {...p} type="number" min={1} max={k === 'maxHours' ? 24 : 50} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>
  );
  return (
    <Dialog open onClose={onClose} title={amenity ? `Edit ${amenity.name}` : 'Add an amenity'} width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={v.name.trim().length < 2}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-3">
        {go.isError && <p role="alert" className="text-sm text-bad sm:col-span-3">{errorMessage(go.error)}</p>}
        <Field label="Name" className="sm:col-span-2">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
        <Field label="Location" optional>{(p) => <Input {...p} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />}</Field>
        <Field label="Opens">{(p) => <Input {...p} type="time" value={v.openTime} onChange={(e) => setV({ ...v, openTime: e.target.value })} />}</Field>
        <Field label="Closes">{(p) => <Input {...p} type="time" value={v.closeTime} onChange={(e) => setV({ ...v, closeTime: e.target.value })} />}</Field>
        <Field label="Fee (₹)" optional>{(p) => <Input {...p} inputMode="decimal" value={v.fee} onChange={(e) => setV({ ...v, fee: e.target.value })} />}</Field>
        {num('maxHours', 'Longest booking (hours)')}
        {num('concurrentBookings', 'Bookings at the same time', 'More than 1 for shared courts.')}
        {num('maxBookingsPerWeek', 'Bookings per flat per week')}
        <Field label="Description" optional className="sm:col-span-3">{(p) => <Input {...p} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
        <Field label="Rules shown when booking" optional className="sm:col-span-3">{(p) => <Textarea {...p} rows={2} value={v.rules} onChange={(e) => setV({ ...v, rules: e.target.value })} />}</Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-[var(--color-action)]" checked={v.requiresApproval} onChange={(e) => setV({ ...v, requiresApproval: e.target.checked })} />Bookings need the office’s approval</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[var(--color-action)]" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} />Open for bookings</label>
      </div>
    </Dialog>
  );
}
