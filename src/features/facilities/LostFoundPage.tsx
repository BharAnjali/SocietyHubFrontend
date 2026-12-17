import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, MapPin, MessageCircle, Plus, Search, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { EmptyState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate, timeAgo } from '../../utils/format';

interface Item { id: string; kind: 'LOST' | 'FOUND'; title: string; description: string | null; location: string | null; occurredOn: string; status: 'OPEN' | 'RESOLVED'; resolutionNote: string | null; hasPhoto: boolean; postedByName: string; mine: boolean; createdAt: string }
type Tab = 'all' | 'LOST' | 'FOUND' | 'RESOLVED';

export function LostFoundPage() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');
  const [page, setPage] = useState(1);
  const [posting, setPosting] = useState(false);
  const [claiming, setClaiming] = useState<Item | null>(null);
  const params = { kind: tab === 'LOST' || tab === 'FOUND' ? tab : undefined, status: tab === 'RESOLVED' ? 'RESOLVED' : 'OPEN', page, limit: 24 };
  const list = useQuery({ queryKey: ['lostfound', societyId, params], queryFn: async () => (await api.get<Page<Item>>(`/societies/${societyId}/lost-found`, { params })).data, placeholderData: (p) => p });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['lostfound', societyId] });
  const resolve = useMutation({
    mutationFn: (i: Item) => api.post(`/societies/${societyId}/lost-found/${i.id}/resolve`, {}),
    onSuccess: () => { toast.success('Marked as resolved'); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageHeader title="Lost & found" description="Lost something in the society, or found something that is not yours? Post it here."
        actions={can('lostfound.post') && <Button icon={<Plus className="size-4" />} onClick={() => setPosting(true)}>Post an item</Button>} />
      <Panel>
        <Tabs<Tab> label="Lost and found" value={tab} onChange={(t) => (setTab(t), setPage(1))} tabs={[{ value: 'all', label: 'Open' }, { value: 'LOST', label: 'Lost' }, { value: 'FOUND', label: 'Found' }, { value: 'RESOLVED', label: 'Resolved' }]} />
        {list.isPending ? <Spinner /> : list.data?.items.length === 0 ? <EmptyState icon={Search} title="Nothing posted" /> : (
          <ul className="grid sm:grid-cols-2 xl:grid-cols-3">
            {list.data?.items.map((i) => (
              <li key={i.id} className="-mb-px -mr-px flex flex-col border-r border-b border-line">
                {i.hasPhoto && <img src={`/api/v1/societies/${societyId}/lost-found/${i.id}/photo`} alt={i.title} className="aspect-[4/3] w-full bg-wash object-cover" loading="lazy" />}
                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{i.title}</p>
                    <Badge tone={i.status === 'RESOLVED' ? 'good' : i.kind === 'LOST' ? 'warn' : 'info'}>{i.status === 'RESOLVED' ? 'Resolved' : i.kind === 'LOST' ? 'Lost' : 'Found'}</Badge>
                  </div>
                  {i.description && <p className="text-sm text-ink-soft">{i.description}</p>}
                  <p className="text-sm text-muted">{i.location && <><MapPin className="mr-0.5 inline size-3.5" aria-hidden />{i.location}, </>}{formatDate(i.occurredOn)}</p>
                  <p className="text-sm text-muted">Posted by {i.mine ? 'you' : i.postedByName} {timeAgo(i.createdAt)}</p>
                  {i.resolutionNote && <p className="text-sm text-good">{i.resolutionNote}</p>}
                  {i.status === 'OPEN' && (
                    <div className="mt-auto flex gap-2 pt-2">
                      {!i.mine && <Button size="sm" variant="secondary" icon={<MessageCircle className="size-4" />} onClick={() => setClaiming(i)}>{i.kind === 'LOST' ? 'I found it' : 'It’s mine'}</Button>}
                      {(i.mine || can('lostfound.manage')) && <Button size="sm" variant="ghost" icon={<Check className="size-4" />} onClick={() => resolve.mutate(i)}>Mark resolved</Button>}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {list.data && <Pagination page={page} limit={24} total={list.data.total} onPage={setPage} />}
      </Panel>
      {posting && <PostDialog onClose={() => setPosting(false)} onDone={() => (setPosting(false), refresh())} />}
      {claiming && <ClaimDialog item={claiming} onClose={() => setClaiming(null)} />}
    </>
  );
}

function PostDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { societyId } = useAccess();
  const ref = useRef<HTMLInputElement>(null);
  const [today] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10));
  const [v, setV] = useState({ kind: 'LOST', title: '', description: '', location: '', occurredOn: today });
  const [file, setFile] = useState<File | null>(null);
  const go = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.append('kind', v.kind);
      body.append('title', v.title.trim());
      body.append('occurredOn', v.occurredOn);
      if (v.description.trim()) body.append('description', v.description.trim());
      if (v.location.trim()) body.append('location', v.location.trim());
      if (file) body.append('file', file);
      return api.post(`/societies/${societyId}/lost-found`, body);
    },
    onSuccess: () => { toast.success('Posted'); onDone(); },
  });
  return (
    <Dialog open onClose={onClose} title="Post an item" width="md" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={v.title.trim().length < 3}>Post</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {go.isError && <p role="alert" className="text-sm text-bad sm:col-span-2">{errorMessage(go.error)}</p>}
        <Field label="I have">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}><option value="LOST">Lost something</option><option value="FOUND">Found something</option></Select>}</Field>
        <Field label="When">{(p) => <Input {...p} type="date" max={today} value={v.occurredOn} onChange={(e) => setV({ ...v, occurredOn: e.target.value })} />}</Field>
        <Field label="What" className="sm:col-span-2">{(p) => <Input {...p} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="e.g. Silver bracelet" autoFocus />}</Field>
        <Field label="Where" optional className="sm:col-span-2">{(p) => <Input {...p} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} />}</Field>
        <Field label="Details" optional className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
        <Field label="Photo" optional className="sm:col-span-2">
          {(p) => (
            <div className="flex items-center gap-3">
              <input {...p} ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => ref.current?.click()}>Choose photo</Button>
              <span className="truncate text-sm text-muted">{file?.name ?? 'No photo'}</span>
            </div>
          )}
        </Field>
      </div>
    </Dialog>
  );
}

function ClaimDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const { societyId } = useAccess();
  const [message, setMessage] = useState('');
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/lost-found/${item.id}/claim`, { message: message.trim() }),
    onSuccess: () => { toast.success(`${item.postedByName} has been told`); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title={item.kind === 'LOST' ? `Found “${item.title}”?` : `Is “${item.title}” yours?`} description={`We will tell ${item.postedByName} your name and this message.`} width="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={message.trim().length < 3}>Send</Button></>}>
      {go.isError && <p role="alert" className="mb-2 text-sm text-bad">{errorMessage(go.error)}</p>}
      <Field label="Message">{(p) => <Textarea {...p} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Where to collect it, or how to describe it so they know it is yours" autoFocus />}</Field>
    </Dialog>
  );
}
