import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlarmClock, ArrowLeft, Lock, Paperclip, Star, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Select, Textarea } from '../../components/ui/Field';
import { Avatar, PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDateTime, timeAgo } from '../../utils/format';
import { CATEGORIES, dueLabel, PRIORITY, STATUS, type ComplaintDetail, type Priority } from './api';

type Step = 'acknowledge' | 'start' | 'resolve' | 'close' | 'reopen';

export function ComplaintDetailPage() {
  const { complaintId = '' } = useParams();
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const key = ['complaints', societyId, 'one', complaintId];
  const c = useQuery({ queryKey: key, queryFn: async () => (await api.get<ComplaintDetail>(`/societies/${societyId}/complaints/${complaintId}`)).data });
  const [asking, setAsking] = useState<Step | null>(null);
  const [assigning, setAssigning] = useState(false);
  const done = (d: ComplaintDetail, msg: string) => {
    qc.setQueryData(key, d);
    void qc.invalidateQueries({ queryKey: ['complaints', societyId, 'list'] });
    void qc.invalidateQueries({ queryKey: ['complaints', societyId, 'stats'] });
    toast.success(msg);
  };
  const ack = useMutation({
    mutationFn: async () => (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${complaintId}/acknowledge`)).data,
    onSuccess: (d) => done(d, 'Acknowledged. The resident has been told.'),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const priority = useMutation({
    mutationFn: async (p: Priority) => (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${complaintId}/priority`, { priority: p })).data,
    onSuccess: (d) => done(d, `Priority set to ${PRIORITY[d.priority].label.toLowerCase()}; the deadline moved with it`),
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (c.isPending) return <Spinner />;
  if (c.isError) return <ErrorState error={c.error} onRetry={() => void c.refetch()} />;
  const d = c.data;
  const a = d.actions;
  const active = !['RESOLVED', 'CLOSED'].includes(d.status);
  return (
    <>
      <Link to={`/s/${societyId}/complaints`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> All complaints</Link>
      <PageHeader
        title={d.title}
        description={<span><span className="tabular">{d.ticketNumber}</span>, {CATEGORIES[d.category] ?? d.category}, {d.flatNumber ?? d.location ?? 'common area'}. Raised by {d.raisedByName} {timeAgo(d.createdAt)}.</span>}
        actions={<>
          {a.acknowledge && <Button variant="secondary" onClick={() => ack.mutate()} loading={ack.isPending}>Acknowledge</Button>}
          {a.assign && <Button variant={d.assigneeUserId ? 'secondary' : 'primary'} onClick={() => setAssigning(true)}>{d.assigneeUserId ? 'Reassign' : 'Assign'}</Button>}
          {a.start && d.status !== 'IN_PROGRESS' && <Button onClick={() => setAsking('start')}>Start work</Button>}
          {a.resolve && <Button onClick={() => setAsking('resolve')}>Mark resolved</Button>}
          {a.close && <Button variant="secondary" onClick={() => setAsking('close')}>{d.status === 'RESOLVED' ? 'Close' : 'Withdraw'}</Button>}
          {a.reopen && <Button variant="secondary" onClick={() => setAsking('reopen')}>Reopen</Button>}
        </>}
      />
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-6">
          <Panel title="What was reported" padded>
            <p className="whitespace-pre-line text-ink-soft">{d.description}</p>
            {d.resolutionNotes && (
              <div className="mt-4 rounded-[var(--radius-control)] border border-good/30 bg-good-soft px-3 py-2.5">
                <p className="text-sm font-medium text-good">How it was fixed</p>
                <p className="mt-1 whitespace-pre-line text-sm">{d.resolutionNotes}</p>
              </div>
            )}
          </Panel>
          <Conversation d={d} onChange={(x) => done(x, 'Posted')} />
          <Attachments d={d} onChange={(x) => done(x, 'File added')} />
        </div>
        <div className="flex flex-col gap-6">
          <Panel title="Status" padded>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-muted">Status</dt><dd><Badge tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Badge></dd>
              <dt className="text-muted">Priority</dt>
              <dd>
                {a.changePriority ? (
                  <Select aria-label="Priority" className="h-8 max-w-36 text-sm" value={d.priority} onChange={(e) => priority.mutate(e.target.value as Priority)}>
                    {(Object.keys(PRIORITY) as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
                  </Select>
                ) : <Badge tone={PRIORITY[d.priority].tone}>{PRIORITY[d.priority].label}</Badge>}
              </dd>
              <dt className="text-muted">With</dt><dd>{d.assigneeName ?? <span className="text-muted">Not assigned yet</span>}</dd>
              {active && (<>
                <dt className="text-muted">Deadline</dt>
                <dd className={d.overdue ? 'inline-flex items-center gap-1 font-medium text-bad' : ''}>{d.overdue && <AlarmClock className="size-3.5" aria-hidden />}{formatDateTime(d.dueAt)} ({dueLabel(d.dueAt)})</dd>
              </>)}
              {d.escalationLevel > 0 && active && (<><dt className="text-muted">Escalated</dt><dd className="text-bad">Level {d.escalationLevel}</dd></>)}
              {d.reopenCount > 0 && (<><dt className="text-muted">Reopened</dt><dd>{d.reopenCount} time{d.reopenCount > 1 ? 's' : ''}</dd></>)}
            </dl>
          </Panel>
          {(a.feedback || d.feedbackRating) && <Feedback d={d} onChange={(x) => done(x, 'Thanks for the rating')} />}
          <Panel title="History">
            <ol className="flex flex-col gap-3 p-4">
              {d.history.map((h, i) => (
                <li key={i} className="grid grid-cols-[0.75rem_1fr] gap-3">
                  <span className={`mt-1.5 size-2.5 rounded-full ${i === d.history.length - 1 ? 'bg-action' : 'bg-line-strong'}`} aria-hidden />
                  <div className="text-sm">
                    <p><span className="font-medium">{STATUS[h.toStatus].label}</span>{h.changedByName && <span className="text-muted"> by {h.changedByName}</span>}</p>
                    {h.note && <p className="text-ink-soft">{h.note}</p>}
                    <p className="text-muted">{formatDateTime(h.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
      {asking && <StepDialog step={asking} d={d} onClose={() => setAsking(null)} onDone={(x, m) => (done(x, m), setAsking(null))} />}
      {assigning && <AssignDialog d={d} onClose={() => setAssigning(false)} onDone={(x) => (done(x, 'Assigned. They have been notified.'), setAssigning(false))} />}
    </>
  );
}

function Conversation({ d, onChange }: { d: ComplaintDetail; onChange: (d: ComplaintDetail) => void }) {
  const { societyId } = useAccess();
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const post = useMutation({
    mutationFn: async () => (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${d.id}/comments`, { body: body.trim(), internal })).data,
    onSuccess: (x) => { setBody(''); onChange(x); },
  });
  return (
    <Panel title="Conversation">
      <ul className="flex flex-col divide-y divide-line">
        {d.comments.length === 0 && <li className="px-4 py-6 text-sm text-muted">No messages yet.</li>}
        {d.comments.map((m) => (
          <li key={m.id} className={`flex gap-3 px-4 py-3 ${m.isInternal ? 'bg-warn-soft/50' : ''}`}>
            <Avatar name={m.authorName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-sm"><span className="font-medium">{m.authorName}</span> <span className="text-muted">{timeAgo(m.createdAt)}</span>{m.isInternal && <Badge tone="warn" icon={Lock} className="ml-2">Internal note</Badge>}</p>
              <p className="mt-0.5 whitespace-pre-line text-ink-soft">{m.body}</p>
            </div>
          </li>
        ))}
      </ul>
      {d.actions.comment && (
        <div className="flex flex-col gap-2 border-t border-line p-4">
          <Textarea aria-label="Message" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder={internal ? 'Only people who handle complaints will see this' : 'Write a message'} />
          {post.isError && <p role="alert" className="text-sm text-bad">{errorMessage(post.error)}</p>}
          <div className="flex items-center justify-between gap-3">
            {d.actions.internalNotes ? (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-[var(--color-action)]" />Internal note (hidden from the resident)</label>
            ) : <span />}
            <Button size="sm" onClick={() => post.mutate()} loading={post.isPending} disabled={!body.trim()}>{internal ? 'Add note' : 'Send'}</Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

function Attachments({ d, onChange }: { d: ComplaintDetail; onChange: (d: ComplaintDetail) => void }) {
  const { societyId } = useAccess();
  const ref = useRef<HTMLInputElement>(null);
  const add = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${d.id}/attachments`, body)).data;
    },
    onSuccess: onChange,
    onError: (e) => toast.error(errorMessage(e)),
  });
  if (!d.attachments.length && !d.actions.attach) return null;
  return (
    <Panel title="Photos and files" actions={d.actions.attach && d.attachments.length < 5 && (<>
      <input ref={ref} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" aria-label="Add a file" onChange={(e) => { const f = e.target.files?.[0]; if (f) add.mutate(f); e.target.value = ''; }} />
      <Button size="sm" variant="secondary" icon={<Upload className="size-4" />} loading={add.isPending} onClick={() => ref.current?.click()}>Add file</Button>
    </>)}>
      {d.attachments.length === 0 ? <p className="px-4 py-4 text-sm text-muted">Photos help whoever fixes it. JPEG, PNG, WebP or PDF, up to 5 files.</p> : (
        <ul className="flex flex-col divide-y divide-line">
          {d.attachments.map((f) => (
            <li key={f.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
              <Paperclip className="size-4 text-muted" aria-hidden />
              <a className="font-medium text-action hover:underline" href={`/api/v1/societies/${societyId}/complaints/${d.id}/attachments/${f.id}`}>{f.fileName}</a>
              <span className="text-muted">{Math.max(1, Math.round(f.sizeBytes / 1024))} KB</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Feedback({ d, onChange }: { d: ComplaintDetail; onChange: (d: ComplaintDetail) => void }) {
  const { societyId } = useAccess();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const send = useMutation({
    mutationFn: async () => (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${d.id}/feedback`, { rating, comment: comment.trim() || undefined })).data,
    onSuccess: onChange,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const shown = d.feedbackRating ?? rating;
  return (
    <Panel title={d.feedbackRating ? 'Rating' : 'How was it handled?'} padded>
      <div className="flex gap-1" role={d.feedbackRating ? undefined : 'radiogroup'} aria-label="Rating out of 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" disabled={!!d.feedbackRating} onClick={() => setRating(n)} aria-label={`${n} of 5`} aria-checked={rating === n} role={d.feedbackRating ? undefined : 'radio'}
            className="rounded p-0.5 disabled:cursor-default">
            <Star className={`size-6 ${n <= shown ? 'fill-warn text-warn' : 'text-line-strong'}`} aria-hidden />
          </button>
        ))}
      </div>
      {d.feedbackRating ? (d.feedbackComment && <p className="mt-2 text-sm text-ink-soft">“{d.feedbackComment}”</p>) : (
        <div className="mt-3 flex flex-col gap-2">
          <Textarea aria-label="Comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Anything to add (optional)" />
          <Button size="sm" className="self-end" disabled={!rating} loading={send.isPending} onClick={() => send.mutate()}>Send rating</Button>
        </div>
      )}
    </Panel>
  );
}

const STEPS: Record<Step, { title: string; button: string; field?: string; required?: boolean; done: string }> = {
  acknowledge: { title: 'Acknowledge', button: 'Acknowledge', done: 'Acknowledged' },
  start: { title: 'Start work', button: 'Start work', field: 'Note for the resident', done: 'Marked in progress' },
  resolve: { title: 'Mark as resolved', button: 'Mark resolved', field: 'What was done', required: true, done: 'Resolved. The resident can now close or reopen it.' },
  close: { title: 'Close this complaint', button: 'Close', field: 'Note', done: 'Closed' },
  reopen: { title: 'Reopen this complaint', button: 'Reopen', field: 'Why is it not fixed', required: true, done: 'Reopened. The deadline has been reset.' },
};

function StepDialog({ step, d, onClose, onDone }: { step: Step; d: ComplaintDetail; onClose: () => void; onDone: (d: ComplaintDetail, msg: string) => void }) {
  const { societyId } = useAccess();
  const s = STEPS[step];
  const [text, setText] = useState('');
  const title = step === 'close' && d.status !== 'RESOLVED' ? 'Withdraw this complaint' : s.title;
  const go = useMutation({
    mutationFn: async () => {
      const body = step === 'resolve' ? { notes: text.trim() } : step === 'reopen' ? { reason: text.trim() } : { note: text.trim() || undefined };
      return (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${d.id}/${step}`, body)).data;
    },
    onSuccess: (x) => onDone(x, s.done),
  });
  return (
    <Dialog open onClose={onClose} title={title} width="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!!s.required && text.trim().length < 5}>{step === 'close' && d.status !== 'RESOLVED' ? 'Withdraw' : s.button}</Button></>}>
      <div className="flex flex-col gap-3">
        {go.isError && <p role="alert" className="text-sm text-bad">{errorMessage(go.error)}</p>}
        {s.field && <Field label={s.field} optional={!s.required}>{(p) => <Textarea {...p} rows={3} value={text} onChange={(e) => setText(e.target.value)} autoFocus />}</Field>}
      </div>
    </Dialog>
  );
}

function AssignDialog({ d, onClose, onDone }: { d: ComplaintDetail; onClose: () => void; onDone: (d: ComplaintDetail) => void }) {
  const { societyId } = useAccess();
  const people = useQuery({ queryKey: ['complaints', societyId, 'assignees'], queryFn: async () => (await api.get<{ id: string; fullName: string }[]>(`/societies/${societyId}/complaints/assignees`)).data });
  const options = useMemo(() => people.data ?? [], [people.data]);
  const [who, setWho] = useState(d.assigneeUserId ?? '');
  const [note, setNote] = useState('');
  const go = useMutation({
    mutationFn: async () => (await api.post<ComplaintDetail>(`/societies/${societyId}/complaints/${d.id}/assign`, { assigneeUserId: who, note: note.trim() || undefined })).data,
    onSuccess: onDone,
  });
  return (
    <Dialog open onClose={onClose} title={d.assigneeUserId ? 'Reassign' : 'Assign'} description="People whose role lets them work on complaints." width="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={!who || who === d.assigneeUserId}>Assign</Button></>}>
      <div className="flex flex-col gap-4">
        {go.isError && <p role="alert" className="text-sm text-bad">{errorMessage(go.error)}</p>}
        <Field label="Assign to">{(p) => (
          <Select {...p} value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Choose a person</option>
            {options.map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
          </Select>
        )}</Field>
        <Field label="Note" optional>{(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
