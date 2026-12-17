import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, HardHat, Phone, Plus, Star, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { PersonPicker } from '../../components/ui/Pickers';
import { Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate } from '../../utils/format';
import { formatINR, rupeesToPaise } from '../../utils/money';

const STAFF_CATEGORY: Record<string, string> = {
  SECURITY: 'Security', HOUSEKEEPING: 'Housekeeping', MAINTENANCE: 'Maintenance', GARDENER: 'Gardener', ELECTRICIAN: 'Electrician',
  PLUMBER: 'Plumber', DRIVER: 'Driver', MANAGER: 'Manager', OTHER: 'Other',
};
type AttStatus = 'PRESENT' | 'ABSENT' | 'LEAVE' | 'HALF_DAY';
const ATT: Record<AttStatus, { label: string; tone: Tone }> = {
  PRESENT: { label: 'Present', tone: 'good' }, HALF_DAY: { label: 'Half day', tone: 'info' }, ABSENT: { label: 'Absent', tone: 'bad' }, LEAVE: { label: 'On leave', tone: 'neutral' },
};

interface StaffRow { id: string; fullName: string; category: string; designation: string | null; phone: string | null; status: 'ACTIVE' | 'ON_LEAVE' | 'TERMINATED'; shiftName: string | null; todayStatus: AttStatus | null; hasAccount: boolean; salaryPaise?: number | null }
interface StaffDetail extends StaffRow { address: string | null; emergencyContactName: string | null; emergencyContactPhone: string | null; joiningDate: string | null; shiftId: string | null; responsibilities: string | null; userId: string | null; accountName: string | null; rating: number | null; ratingCount: number; attendance: { date: string; status: AttStatus }[]; leaves: Leave[]; tasks: { id: string; title: string; status: string; dueAt: string | null }[] }
interface Shift { id: string; name: string; startTime: string; endTime: string; days: string[]; staffCount: number }
interface Leave { id: string; staffName: string; fromDate: string; toDate: string; kind: string; reason: string | null; status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED' }
type Tab = 'directory' | 'attendance' | 'leaves' | 'shifts';

export function StaffPage() {
  const { societyId, can } = useAccess();
  const [tab, setTab] = useState<Tab>('directory');
  const [editing, setEditing] = useState<StaffDetail | 'new' | null>(null);
  const summary = useQuery({
    queryKey: ['staff', societyId, 'summary'],
    queryFn: async () => (await api.get<Record<'active' | 'present' | 'onLeave' | 'unmarked' | 'openTasks' | 'overdueTasks' | 'pendingLeaves', number>>(`/societies/${societyId}/staff-summary`)).data,
  });
  return (
    <>
      <PageHeader title="Staff" description="The people who keep the society running: who is on duty today, their shifts, leave and work."
        actions={can('staff.manage') && <Button icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>Add staff</Button>} />
      {summary.data && (
        <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-line bg-line sm:grid-cols-4">
          {[
            ['On the rolls', summary.data.active],
            ['Present today', summary.data.present],
            ['Not marked today', summary.data.unmarked],
            ['Open tasks', summary.data.openTasks],
          ].map(([k, v]) => (
            <div key={k} className="bg-panel px-4 py-3"><dt className="text-sm text-muted">{k}</dt><dd className="tabular text-2xl font-semibold">{v}</dd></div>
          ))}
        </dl>
      )}
      <Panel>
        <Tabs<Tab> label="Staff" value={tab} onChange={setTab} tabs={[
          { value: 'directory', label: 'Directory' },
          { value: 'attendance', label: 'Attendance' },
          { value: 'leaves', label: 'Leave', count: summary.data?.pendingLeaves },
          { value: 'shifts', label: 'Shifts' },
        ]} />
        {tab === 'directory' && <Directory onOpen={setEditing} />}
        {tab === 'attendance' && <Attendance />}
        {tab === 'leaves' && <Leaves />}
        {tab === 'shifts' && <Shifts />}
      </Panel>
      {editing && <StaffDialog staff={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Directory({ onOpen }: { onOpen: (s: StaffDetail) => void }) {
  const { societyId, can } = useAccess();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const list = useQuery({
    queryKey: ['staff', societyId, 'list', q, status],
    queryFn: async () => (await api.get<Page<StaffRow>>(`/societies/${societyId}/staff`, { params: { q: q || undefined, status: status || undefined, limit: 100 } })).data,
    placeholderData: (prev) => prev,
  });
  const open = async (s: StaffRow) => onOpen((await api.get<StaffDetail>(`/societies/${societyId}/staff/${s.id}`)).data);
  const salary = can('staff.view_salary');
  return (
    <>
      <div className="flex flex-wrap gap-3 px-4 py-3">
        <div className="min-w-56 flex-1"><SearchBox value={q} onChange={setQ} placeholder="Name or designation" label="Search staff" /></div>
        <Select aria-label="Employment status" className="h-10 max-w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Current staff</option><option value="ON_LEAVE">On leave</option><option value="TERMINATED">Former staff</option>
        </Select>
      </div>
      <DataTable<StaffRow>
        caption="Staff directory" rows={list.data?.items} rowKey={(s) => s.id} loading={list.isPending} error={list.error}
        onRowClick={(s) => void open(s)}
        empty={{ icon: HardHat, title: 'No staff recorded' }}
        columns={[
          { key: 'n', header: 'Name', cell: (s) => <div><p className="font-medium">{s.fullName}</p><p className="text-sm text-muted">{s.designation ?? STAFF_CATEGORY[s.category]}</p></div> },
          { key: 'p', header: 'Phone', wide: true, cell: (s) => s.phone ? <a href={`tel:${s.phone}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sm text-action hover:underline"><Phone className="size-3.5" />{s.phone}</a> : '—' },
          { key: 'sh', header: 'Shift', wide: true, className: 'text-sm', cell: (s) => s.shiftName ?? '—' },
          ...(salary ? [{ key: 'sal', header: 'Monthly salary', wide: true, className: 'tabular text-sm', cell: (s: StaffRow) => (s.salaryPaise ? formatINR(s.salaryPaise) : '—') }] : []),
          { key: 't', header: 'Today', cell: (s) => s.status === 'TERMINATED' ? <Badge>Left</Badge> : s.todayStatus ? <Badge tone={ATT[s.todayStatus].tone}>{ATT[s.todayStatus].label}</Badge> : <span className="text-sm text-muted">Not marked</span> },
        ]}
      />
    </>
  );
}

interface SheetRow { staffId: string; fullName: string; shiftName: string | null; status: AttStatus | null; checkInAt: string | null; checkOutAt: string | null }
type Mark = { status: AttStatus | ''; checkIn: string; checkOut: string };
const clock = (v: string | null) => (v ? new Date(v).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');

function Attendance() {
  const { societyId } = useAccess();
  const [today] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
  const [date, setDate] = useState(today);
  const sheet = useQuery({
    queryKey: ['staff', societyId, 'attendance', date],
    queryFn: async () => (await api.get<{ date: string; entries: SheetRow[] }>(`/societies/${societyId}/staff-attendance`, { params: { date } })).data,
  });
  return (
    <div className="p-4">
      <div className="mb-4"><Field label="Date">{(p) => <Input {...p} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} className="max-w-44" />}</Field></div>
      {sheet.isPending || !sheet.data ? <Spinner /> : <Sheet key={`${date}:${sheet.dataUpdatedAt}`} date={date} rows={sheet.data.entries} />}
    </div>
  );
}

/** Keyed by date and fetch time, so it starts from the server's marks whenever they change. */
function Sheet({ date, rows }: { date: string; rows: SheetRow[] }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [marks, setMarks] = useState<Record<string, Mark>>(() => Object.fromEntries(rows.map((e) => [e.staffId, { status: e.status ?? '', checkIn: clock(e.checkInAt), checkOut: clock(e.checkOutAt) }])));
  const save = useMutation({
    mutationFn: () => api.put(`/societies/${societyId}/staff-attendance`, {
      date,
      entries: Object.entries(marks).filter(([, m]) => m.status).map(([staffId, m]) => ({
        staffId, status: m.status,
        ...(m.checkIn && ['PRESENT', 'HALF_DAY'].includes(m.status) && { checkIn: m.checkIn }),
        ...(m.checkOut && ['PRESENT', 'HALF_DAY'].includes(m.status) && { checkOut: m.checkOut }),
      })),
    }),
    onSuccess: () => { toast.success('Attendance saved'); void qc.invalidateQueries({ queryKey: ['staff', societyId] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const editable = can('staff.attendance');
  const set = (id: string, patch: Partial<Mark>) => setMarks((m) => ({ ...m, [id]: { ...m[id]!, ...patch } }));
  return (
    <>
      {editable && (
        <div className="mb-3 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setMarks((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.status ? v : { ...v, status: 'PRESENT' as AttStatus }])))}>Mark the rest present</Button>
          <Button size="sm" onClick={() => save.mutate()} loading={save.isPending} disabled={!Object.values(marks).some((m) => m.status)}>Save attendance</Button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Attendance for {date}</caption>
          <thead><tr className="border-b border-line text-left text-muted"><th className="py-2 pr-3 font-medium">Name</th><th className="py-2 pr-3 font-medium">Status</th><th className="py-2 pr-3 font-medium">In</th><th className="py-2 font-medium">Out</th></tr></thead>
          <tbody>
            {rows.map((e) => {
              const m = marks[e.staffId] ?? { status: '', checkIn: '', checkOut: '' };
              const timed = m.status === 'PRESENT' || m.status === 'HALF_DAY';
              return (
                <tr key={e.staffId} className="border-b border-line last:border-0">
                  <td className="py-2 pr-3"><p className="font-medium">{e.fullName}</p>{e.shiftName && <p className="text-muted">{e.shiftName} shift</p>}</td>
                  <td className="py-2 pr-3">
                    {editable ? (
                      <div role="radiogroup" aria-label={`${e.fullName} attendance`} className="flex flex-wrap gap-1">
                        {(Object.keys(ATT) as AttStatus[]).map((st) => (
                          <button key={st} type="button" role="radio" aria-checked={m.status === st} onClick={() => set(e.staffId, { status: st })}
                            className={`rounded-full border px-2.5 py-0.5 text-[0.8125rem] ${m.status === st ? 'border-action bg-action text-white' : 'border-line-strong hover:bg-wash'}`}>{ATT[st].label}</button>
                        ))}
                      </div>
                    ) : m.status ? <Badge tone={ATT[m.status].tone}>{ATT[m.status].label}</Badge> : <span className="text-muted">Not marked</span>}
                  </td>
                  <td className="py-2 pr-3">{editable ? <Input aria-label={`${e.fullName} check-in`} type="time" disabled={!timed} value={m.checkIn} onChange={(ev) => set(e.staffId, { checkIn: ev.target.value })} className="h-8 max-w-28" /> : m.checkIn || '—'}</td>
                  <td className="py-2">{editable ? <Input aria-label={`${e.fullName} check-out`} type="time" disabled={!timed} value={m.checkOut} onChange={(ev) => set(e.staffId, { checkOut: ev.target.value })} className="h-8 max-w-28" /> : m.checkOut || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

const LEAVE_TONE: Record<Leave['status'], Tone> = { REQUESTED: 'warn', APPROVED: 'good', REJECTED: 'bad', CANCELLED: 'neutral' };

function Leaves() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['staff', societyId, 'leaves'], queryFn: async () => (await api.get<Leave[]>(`/societies/${societyId}/staff-leaves`)).data });
  const decide = useMutation({
    mutationFn: ({ l, decision }: { l: Leave; decision: 'APPROVED' | 'REJECTED' | 'CANCELLED' }) => api.post(`/societies/${societyId}/staff-leaves/${l.id}/decide`, { decision }),
    onSuccess: () => { toast.success('Leave updated'); void qc.invalidateQueries({ queryKey: ['staff', societyId] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <DataTable<Leave>
      caption="Leave" rows={list.data} rowKey={(l) => l.id} loading={list.isPending} error={list.error}
      empty={{ icon: Clock, title: 'No leave recorded', body: 'Record leave from a staff member’s profile.' }}
      columns={[
        { key: 'n', header: 'Staff', cell: (l) => <div><p className="font-medium">{l.staffName}</p>{l.reason && <p className="text-sm text-muted">{l.reason}</p>}</div> },
        { key: 'd', header: 'Dates', className: 'text-sm', cell: (l) => l.fromDate === l.toDate ? formatDate(l.fromDate) : `${formatDate(l.fromDate)} to ${formatDate(l.toDate)}` },
        { key: 'k', header: 'Kind', wide: true, className: 'text-sm', cell: (l) => l.kind.charAt(0) + l.kind.slice(1).toLowerCase() },
        { key: 's', header: 'Status', cell: (l) => <Badge tone={LEAVE_TONE[l.status]}>{l.status.charAt(0) + l.status.slice(1).toLowerCase()}</Badge> },
        {
          key: 'a', header: '', className: 'text-right',
          cell: (l) => can('staff.manage') && (
            <div className="flex justify-end gap-1">
              {l.status === 'REQUESTED' && (<>
                <Button size="sm" icon={<Check className="size-4" />} onClick={() => decide.mutate({ l, decision: 'APPROVED' })}>Approve</Button>
                <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => decide.mutate({ l, decision: 'REJECTED' })}>Reject</Button>
              </>)}
              {l.status === 'APPROVED' && <Button size="sm" variant="ghost" onClick={() => decide.mutate({ l, decision: 'CANCELLED' })}>Cancel</Button>}
            </div>
          ),
        },
      ]}
    />
  );
}

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function Shifts() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['staff', societyId, 'shifts'], queryFn: async () => (await api.get<Shift[]>(`/societies/${societyId}/staff-shifts`)).data });
  const [v, setV] = useState({ name: '', startTime: '09:00', endTime: '18:00', days: DAYS.slice(0, 6) });
  const add = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/staff-shifts`, v),
    onSuccess: () => { toast.success('Shift added'); setV({ ...v, name: '' }); void qc.invalidateQueries({ queryKey: ['staff', societyId, 'shifts'] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="flex flex-col">
      <ul className="divide-y divide-line">
        {list.data?.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="flex-1"><p className="font-medium">{s.name}</p><p className="text-sm text-muted">{s.days.length === 7 ? 'Every day' : s.days.map((d) => d.charAt(0) + d.slice(1).toLowerCase()).join(', ')}</p></div>
            <span className="tabular text-sm">{s.startTime}–{s.endTime}{s.endTime < s.startTime && ' (overnight)'}</span>
            <span className="text-sm text-muted">{s.staffCount} staff</span>
          </li>
        ))}
        {list.data?.length === 0 && <li className="px-4 py-6 text-sm text-muted">No shifts yet.</li>}
      </ul>
      {can('staff.manage_shifts') && (
        <form className="grid gap-3 border-t border-line p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end" onSubmit={(e) => (e.preventDefault(), add.mutate())}>
          <Field label="New shift">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Morning" />}</Field>
          <Field label="Starts">{(p) => <Input {...p} type="time" value={v.startTime} onChange={(e) => setV({ ...v, startTime: e.target.value })} className="max-w-28" />}</Field>
          <Field label="Ends">{(p) => <Input {...p} type="time" value={v.endTime} onChange={(e) => setV({ ...v, endTime: e.target.value })} className="max-w-28" />}</Field>
          <Button type="submit" loading={add.isPending} disabled={v.name.trim().length < 2}>Add shift</Button>
          <fieldset className="flex flex-wrap gap-3 text-sm sm:col-span-4">
            <legend className="sr-only">Working days</legend>
            {DAYS.map((d) => (
              <label key={d} className="flex items-center gap-1.5"><input type="checkbox" className="accent-[var(--color-action)]" checked={v.days.includes(d)} onChange={(e) => setV({ ...v, days: e.target.checked ? [...v.days, d] : v.days.filter((x) => x !== d) })} />{d.charAt(0) + d.slice(1).toLowerCase()}</label>
            ))}
          </fieldset>
        </form>
      )}
    </div>
  );
}

function StaffDialog({ staff, onClose }: { staff: StaffDetail | null; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const shifts = useQuery({ queryKey: ['staff', societyId, 'shifts'], queryFn: async () => (await api.get<Shift[]>(`/societies/${societyId}/staff-shifts`)).data });
  const salary = can('staff.view_salary');
  const editable = can('staff.manage');
  const [v, setV] = useState({
    fullName: staff?.fullName ?? '', category: staff?.category ?? 'SECURITY', designation: staff?.designation ?? '', phone: staff?.phone ?? '',
    address: staff?.address ?? '', emergencyContactName: staff?.emergencyContactName ?? '', emergencyContactPhone: staff?.emergencyContactPhone ?? '',
    joiningDate: staff?.joiningDate ?? '', shiftId: staff?.shiftId ?? '', userId: staff?.userId ?? '', accountName: staff?.accountName ?? '',
    salary: staff?.salaryPaise ? String(staff.salaryPaise / 100) : '', responsibilities: staff?.responsibilities ?? '',
  });
  const [leave, setLeave] = useState<{ fromDate: string; toDate: string; kind: string } | null>(null);
  const [rating, setRating] = useState(0);
  const done = (msg: string) => { toast.success(msg); void qc.invalidateQueries({ queryKey: ['staff', societyId] }); };
  const save = useMutation({
    mutationFn: () => {
      const body = {
        fullName: v.fullName.trim(), category: v.category, designation: v.designation.trim() || undefined, phone: v.phone.trim() || undefined,
        address: v.address.trim() || undefined, emergencyContactName: v.emergencyContactName.trim() || undefined, emergencyContactPhone: v.emergencyContactPhone.trim() || undefined,
        joiningDate: v.joiningDate || undefined, shiftId: v.shiftId || undefined, userId: v.userId || undefined, responsibilities: v.responsibilities.trim() || undefined,
        ...(salary && v.salary && { salaryPaise: rupeesToPaise(v.salary) }),
      };
      return staff ? api.patch(`/societies/${societyId}/staff/${staff.id}`, body) : api.post(`/societies/${societyId}/staff`, body);
    },
    onSuccess: () => { done(staff ? 'Saved' : 'Added'); onClose(); },
  });
  const status = useMutation({
    mutationFn: (s: string) => api.post(`/societies/${societyId}/staff/${staff!.id}/status`, { status: s }),
    onSuccess: () => { done('Status updated'); onClose(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const addLeave = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/staff/${staff!.id}/leaves`, leave),
    onSuccess: () => { done('Leave recorded. Approve it from the Leave tab.'); setLeave(null); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const rate = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/staff/${staff!.id}/feedback`, { rating }),
    onSuccess: () => { done('Thanks for the feedback'); setRating(0); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open onClose={onClose} title={staff ? staff.fullName : 'Add staff'} width="lg"
      footer={editable ? <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={v.fullName.trim().length < 2}>{staff ? 'Save' : 'Add'}</Button></> : <Button onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-5">
        {save.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(save.error)}</p>}
        {staff && (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {staff.rating !== null && <span className="inline-flex items-center gap-1"><Star className="size-4 fill-warn text-warn" aria-hidden />{staff.rating} from {staff.ratingCount}</span>}
            <span className="text-muted">Last 30 days: {staff.attendance.filter((a) => a.status === 'PRESENT').length} present, {staff.attendance.filter((a) => a.status === 'ABSENT').length} absent</span>
            <span className="flex-1" />
            {editable && staff.status !== 'TERMINATED' && <Button size="sm" variant="secondary" onClick={() => setLeave({ fromDate: '', toDate: '', kind: 'CASUAL' })}>Record leave</Button>}
            {editable && <Button size="sm" variant="ghost" onClick={() => status.mutate(staff.status === 'TERMINATED' ? 'ACTIVE' : 'TERMINATED')}>{staff.status === 'TERMINATED' ? 'Rehire' : 'Mark as left'}</Button>}
          </div>
        )}
        {leave && (
          <div className="grid gap-3 rounded-[var(--radius-control)] border border-line bg-wash p-3 sm:grid-cols-4 sm:items-end">
            <Field label="From">{(p) => <Input {...p} type="date" value={leave.fromDate} onChange={(e) => setLeave({ ...leave, fromDate: e.target.value, toDate: leave.toDate || e.target.value })} />}</Field>
            <Field label="To">{(p) => <Input {...p} type="date" value={leave.toDate} min={leave.fromDate} onChange={(e) => setLeave({ ...leave, toDate: e.target.value })} />}</Field>
            <Field label="Kind">{(p) => <Select {...p} value={leave.kind} onChange={(e) => setLeave({ ...leave, kind: e.target.value })}>{['CASUAL', 'SICK', 'EARNED', 'UNPAID'].map((k) => <option key={k} value={k}>{k.charAt(0) + k.slice(1).toLowerCase()}</option>)}</Select>}</Field>
            <Button onClick={() => addLeave.mutate()} loading={addLeave.isPending} disabled={!leave.fromDate || !leave.toDate}>Save leave</Button>
          </div>
        )}
        <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">{(p) => <Input {...p} value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} />}</Field>
          <Field label="Role">{(p) => <Select {...p} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })}>{Object.entries(STAFF_CATEGORY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Designation" optional>{(p) => <Input {...p} value={v.designation} onChange={(e) => setV({ ...v, designation: e.target.value })} />}</Field>
          <Field label="Phone" optional>{(p) => <Input {...p} type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} />}</Field>
          <Field label="Shift" optional>{(p) => <Select {...p} value={v.shiftId} onChange={(e) => setV({ ...v, shiftId: e.target.value })}><option value="">No fixed shift</option>{shifts.data?.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.startTime}–{s.endTime})</option>)}</Select>}</Field>
          <Field label="Joined" optional>{(p) => <Input {...p} type="date" value={v.joiningDate} onChange={(e) => setV({ ...v, joiningDate: e.target.value })} />}</Field>
          {salary && <Field label="Monthly salary (₹)" optional hint="Visible only to people allowed to see salaries.">{(p) => <Input {...p} inputMode="decimal" value={v.salary} onChange={(e) => setV({ ...v, salary: e.target.value })} />}</Field>}
          <Field label="Emergency contact" optional>{(p) => <Input {...p} value={v.emergencyContactName} onChange={(e) => setV({ ...v, emergencyContactName: e.target.value })} placeholder="Name" />}</Field>
          <Field label="Emergency phone" optional>{(p) => <Input {...p} type="tel" value={v.emergencyContactPhone} onChange={(e) => setV({ ...v, emergencyContactPhone: e.target.value })} />}</Field>
          <Field label="Address" optional className="sm:col-span-2">{(p) => <Input {...p} value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} />}</Field>
          <Field label="Responsibilities" optional className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={v.responsibilities} onChange={(e) => setV({ ...v, responsibilities: e.target.value })} />}</Field>
          {editable && (
            <div className="sm:col-span-2">
              <PersonPicker label="SocietyHub account" hint="Link a member account so this person sees their own tasks." allowNameOnly={false} userId={v.userId} name={v.accountName} onChange={({ userId, name }) => setV({ ...v, userId, accountName: name })} />
            </div>
          )}
        </fieldset>
        {staff && can('staff.view') && (
          <div className="flex items-center gap-2 border-t border-line pt-4">
            <span className="text-sm font-medium">Rate their work</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-label={`${n} of 5`} onClick={() => setRating(n)}><Star className={`size-5 ${n <= rating ? 'fill-warn text-warn' : 'text-line-strong'}`} aria-hidden /></button>
            ))}
            <Button size="sm" variant="secondary" disabled={!rating} loading={rate.isPending} onClick={() => rate.mutate()}>Send</Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
