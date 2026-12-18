import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, ClipboardCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDateTime } from '../../utils/format';

interface Task { id: string; title: string; description: string | null; status: 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED'; dueAt: string | null; assigneeName: string; mine: boolean; complaintId: string | null; complaintTicket: string | null; overdue: boolean; createdByName: string }
const STATUS: Record<Task['status'], { label: string; tone: Tone }> = {
  OPEN: { label: 'To do', tone: 'warn' }, IN_PROGRESS: { label: 'In progress', tone: 'info' }, DONE: { label: 'Done', tone: 'good' }, CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

/** Staff tasks: the office assigns; staff with a linked account see and finish their own. */
export function StaffTasksPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const manager = can('staff.tasks.manage');
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [adding, setAdding] = useState(false);
  const list = useQuery({ queryKey: ['staff', societyId, 'tasks'], queryFn: async () => (await api.get<Task[]>(`/societies/${societyId}/staff-tasks`)).data });
  const move = useMutation({
    mutationFn: ({ t, status }: { t: Task; status: Task['status'] }) => api.post(`/societies/${societyId}/staff-tasks/${t.id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['staff', societyId] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const rows = list.data?.filter((t) => (tab === 'open' ? ['OPEN', 'IN_PROGRESS'].includes(t.status) : ['DONE', 'CANCELLED'].includes(t.status)));
  return (
    <>
      <PageHeader title={manager ? 'Staff tasks' : 'My work'} description={manager ? 'Jobs given to staff, including follow-ups on complaints.' : 'Jobs the office has given you.'}
        actions={manager && <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>New task</Button>} />
      <Panel>
        <Tabs label="Tasks" value={tab} onChange={setTab} tabs={[{ value: 'open', label: 'Open', count: list.data?.filter((t) => ['OPEN', 'IN_PROGRESS'].includes(t.status)).length }, { value: 'done', label: 'Finished' }]} />
        <DataTable<Task>
          caption="Tasks" rows={rows} rowKey={(t) => t.id} loading={list.isPending} error={list.error}
          empty={{ icon: ClipboardCheck, title: tab === 'open' ? 'Nothing to do' : 'Nothing finished yet' }}
          columns={[
            { key: 't', header: 'Task', cell: (t) => <div><p className="font-medium">{t.title}</p>{t.description && <p className="text-sm text-muted">{t.description}</p>}{t.complaintId && <Link className="text-sm font-medium text-action hover:underline" to={`/s/${societyId}/complaints/${t.complaintId}`}>{t.complaintTicket}</Link>}</div> },
            ...(manager ? [{ key: 'w', header: 'Who', className: 'text-sm', cell: (t: Task) => t.assigneeName }] : []),
            { key: 'd', header: 'Due', className: 'text-sm', cell: (t) => t.dueAt ? <span className={t.overdue ? 'inline-flex items-center gap-1 font-medium text-bad' : ''}>{t.overdue && <AlarmClock className="size-3.5" aria-hidden />}{formatDateTime(t.dueAt)}</span> : '—' },
            { key: 's', header: 'Status', cell: (t) => <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge> },
            {
              key: 'a', header: '', className: 'text-right',
              cell: (t) => ['OPEN', 'IN_PROGRESS'].includes(t.status) && (t.mine || manager) && (
                <div className="flex justify-end gap-1">
                  {t.status === 'OPEN' && <Button size="sm" variant="secondary" onClick={() => move.mutate({ t, status: 'IN_PROGRESS' })}>Start</Button>}
                  <Button size="sm" onClick={() => move.mutate({ t, status: 'DONE' })}>Done</Button>
                  {manager && <Button size="sm" variant="ghost" onClick={() => move.mutate({ t, status: 'CANCELLED' })}>Cancel</Button>}
                </div>
              ),
            },
          ]}
        />
      </Panel>
      {adding && <TaskDialog onClose={() => setAdding(false)} />}
    </>
  );
}

function TaskDialog({ onClose }: { onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: ['staff', societyId, 'list', '', ''], queryFn: async () => (await api.get<Page<{ id: string; fullName: string; designation: string | null }>>(`/societies/${societyId}/staff`, { params: { limit: 100 } })).data });
  const [v, setV] = useState({ title: '', description: '', assigneeStaffId: '', dueAt: '' });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/staff-tasks`, { title: v.title.trim(), description: v.description.trim() || undefined, assigneeStaffId: v.assigneeStaffId, dueAt: v.dueAt ? new Date(v.dueAt).toISOString() : undefined }),
    onSuccess: () => { toast.success('Task assigned'); void qc.invalidateQueries({ queryKey: ['staff', societyId] }); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title="New task" width="md" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={v.title.trim().length < 3 || !v.assigneeStaffId}>Assign task</Button></>}>
      <div className="flex flex-col gap-4">
        {go.isError && <p role="alert" className="text-sm text-bad">{errorMessage(go.error)}</p>}
        <Field label="Task">{(p) => <Input {...p} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus />}</Field>
        <Field label="Who">{(p) => <Select {...p} value={v.assigneeStaffId} onChange={(e) => setV({ ...v, assigneeStaffId: e.target.value })}><option value="">Choose a staff member</option>{staff.data?.items.map((s) => <option key={s.id} value={s.id}>{s.fullName}{s.designation ? `, ${s.designation}` : ''}</option>)}</Select>}</Field>
        <Field label="Due" optional>{(p) => <Input {...p} type="datetime-local" value={v.dueAt} onChange={(e) => setV({ ...v, dueAt: e.target.value })} />}</Field>
        <Field label="Details" optional>{(p) => <Textarea {...p} rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
      </div>
    </Dialog>
  );
}
