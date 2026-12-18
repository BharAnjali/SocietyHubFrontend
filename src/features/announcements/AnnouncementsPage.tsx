import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, Megaphone, Plus, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type Tone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDateTime, timeAgo } from '../../utils/format';
import { useTowers } from '../flats/api';
import { useRoles } from '../memberships/api';
import { CATEGORIES, useAnnouncements, type Announcement, type Category } from './api';

const PRIORITY: Record<string, { label: string; tone: Tone }> = {
  LOW: { label: 'Low', tone: 'neutral' },
  NORMAL: { label: 'Normal', tone: 'neutral' },
  HIGH: { label: 'Important', tone: 'warn' },
  EMERGENCY: { label: 'Emergency', tone: 'bad' },
};

export function AnnouncementsPage() {
  const { societyId, can } = useAccess();
  const office = can('announcements.create');
  const [tab, setTab] = useState<'PUBLISHED' | 'DRAFT' | 'ARCHIVED'>('PUBLISHED');
  const [composing, setComposing] = useState<Announcement | 'new' | null>(null);
  const list = useAnnouncements(societyId, office ? tab : undefined);
  return (
    <>
      <PageHeader
        title="Announcements"
        description={office ? 'Notices for the whole society or for chosen towers and roles. Publishing notifies everyone addressed.' : 'Notices from your society office.'}
        actions={office && <Button icon={<Plus className="size-4" />} onClick={() => setComposing('new')}>New announcement</Button>}
      />
      <Panel>
        {office && (
          <Tabs label="Announcement status" value={tab} onChange={setTab} tabs={[{ value: 'PUBLISHED', label: 'Published' }, { value: 'DRAFT', label: 'Drafts' }, { value: 'ARCHIVED', label: 'Archived' }]} />
        )}
        {list.isPending ? (
          <div className="space-y-3 p-5"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-3/4" /></div>
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <EmptyState icon={Megaphone} title={office && tab === 'DRAFT' ? 'No drafts' : 'No announcements yet'} />
        ) : (
          <ul className="divide-y divide-line">
            {list.data.items.map((a) => (
              <AnnouncementItem key={a.id} a={a} office={office} onEdit={() => setComposing(a)} />
            ))}
          </ul>
        )}
      </Panel>
      {composing && <ComposeDialog existing={composing === 'new' ? undefined : composing} onClose={() => setComposing(null)} />}
    </>
  );
}

function AnnouncementItem({ a, office, onEdit }: { a: Announcement; office: boolean; onEdit: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<'publish' | 'archive' | null>(null);
  const act = useMutation({
    mutationFn: (kind: 'publish' | 'archive') =>
      kind === 'publish' ? api.post<{ recipients: number }>(`/societies/${societyId}/announcements/${a.id}/publish`) : api.delete(`/societies/${societyId}/announcements/${a.id}`),
    onSuccess: (res, kind) => {
      toast.success(kind === 'publish' ? `Published to ${(res.data as { recipients: number }).recipients} member(s)` : a.status === 'DRAFT' ? 'Draft deleted' : 'Archived');
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ['announcements', societyId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const p = PRIORITY[a.priority]!;
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-[1.0625rem] font-semibold">
            {(a.priority === 'EMERGENCY' || a.priority === 'HIGH') && <CircleAlert className="size-4 text-warn" aria-hidden />}
            {a.title}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge>{CATEGORIES[a.category]}</Badge>
            {a.priority !== 'NORMAL' && <Badge tone={p.tone}>{p.label}</Badge>}
            <span>{a.publishedAt ? `${a.authorName}, ${timeAgo(a.publishedAt)}` : `Draft by ${a.authorName}`}</span>
          </p>
        </div>
        {office && (
          <div className="flex shrink-0 gap-1">
            {a.status === 'DRAFT' && <Button size="sm" variant="ghost" onClick={onEdit}>Edit</Button>}
            {a.status === 'DRAFT' && can('announcements.publish') && <Button size="sm" icon={<Send className="size-4" />} onClick={() => setConfirm('publish')}>Publish</Button>}
            {a.status !== 'ARCHIVED' && can('announcements.delete') && (
              <Button size="sm" variant="ghost" aria-label={a.status === 'DRAFT' ? 'Delete draft' : 'Archive'} icon={<Trash2 className="size-4" />} onClick={() => setConfirm('archive')} />
            )}
          </div>
        )}
      </div>
      <p className="mt-2 max-w-[70ch] whitespace-pre-line text-ink-soft">{a.body}</p>
      {office && a.targets && (
        <p className="mt-2 text-sm text-muted">
          To {a.targets.map((t) => (t.type === 'SOCIETY' ? 'everyone' : t.label ?? t.type.toLowerCase())).join(', ')}
          {a.recipientCount !== null && `, ${a.recipientCount} recipient${a.recipientCount === 1 ? '' : 's'}`}
          {a.expiresAt && `. Shown until ${formatDateTime(a.expiresAt)}`}
        </p>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'publish' ? `Publish “${a.title}”?` : a.status === 'DRAFT' ? 'Delete this draft?' : `Archive “${a.title}”?`}
        message={confirm === 'publish' ? 'Everyone it is addressed to gets a notification now. Published announcements can’t be edited.' : a.status === 'DRAFT' ? 'Nobody has seen it yet.' : 'It disappears from residents’ feeds.'}
        confirmLabel={confirm === 'publish' ? 'Publish' : a.status === 'DRAFT' ? 'Delete draft' : 'Archive'}
        tone={confirm === 'publish' ? 'primary' : 'danger'}
        loading={act.isPending}
        onConfirm={() => confirm && act.mutate(confirm)}
        onClose={() => setConfirm(null)}
      />
    </li>
  );
}

function ComposeDialog({ existing, onClose }: { existing?: Announcement; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const towers = useTowers(societyId);
  const roles = useRoles(societyId, can('roles.view'));
  const initialSelected = existing?.targets?.some((t) => t.type !== 'SOCIETY') ?? false;
  const [v, setV] = useState({
    title: existing?.title ?? '',
    body: existing?.body ?? '',
    category: (existing?.category ?? 'GENERAL') as Category,
    priority: existing?.priority ?? 'NORMAL',
    expiresAt: existing?.expiresAt?.slice(0, 16) ?? '',
    audience: initialSelected ? ('SELECTED' as const) : ('SOCIETY' as const),
    towerIds: existing?.targets?.filter((t) => t.type === 'TOWER').map((t) => t.id!) ?? [],
    roleIds: existing?.targets?.filter((t) => t.type === 'ROLE').map((t) => t.id!) ?? [],
  });
  const toggle = (key: 'towerIds' | 'roleIds', id: string) => setV({ ...v, [key]: v[key].includes(id) ? v[key].filter((x) => x !== id) : [...v[key], id] });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...v, expiresAt: v.expiresAt ? new Date(v.expiresAt).toISOString() : undefined, towerIds: v.audience === 'SELECTED' ? v.towerIds : undefined, roleIds: v.audience === 'SELECTED' ? v.roleIds : undefined };
      return existing ? api.patch(`/societies/${societyId}/announcements/${existing.id}`, body) : api.post(`/societies/${societyId}/announcements`, body);
    },
    onSuccess: () => {
      toast.success('Draft saved. Publish it when you’re ready.');
      void qc.invalidateQueries({ queryKey: ['announcements', societyId] });
      onClose();
    },
  });
  const ready = v.title.trim().length >= 3 && v.body.trim().length >= 3 && (v.audience === 'SOCIETY' || v.towerIds.length + v.roleIds.length > 0);
  return (
    <Dialog open onClose={onClose} title={existing ? 'Edit draft' : 'New announcement'} description="It is saved as a draft first, so you can check it before anyone is notified." width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!ready}>Save draft</Button></>}
    >
      <div className="flex flex-col gap-4">
        {save.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(save.error)}</p>}
        <Field label="Title">{(p) => <Input {...p} value={v.title} maxLength={150} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus />}</Field>
        <Field label="Message">{(p) => <Textarea {...p} rows={5} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} />}</Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Category">{(p) => <Select {...p} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Priority">{(p) => <Select {...p} value={v.priority} onChange={(e) => setV({ ...v, priority: e.target.value as Announcement['priority'] })}>{Object.entries(PRIORITY).map(([k, x]) => <option key={k} value={k}>{x.label}</option>)}</Select>}</Field>
          <Field label="Show until" optional>{(p) => <Input {...p} type="datetime-local" value={v.expiresAt} onChange={(e) => setV({ ...v, expiresAt: e.target.value })} />}</Field>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">Who receives it</legend>
          {(['SOCIETY', 'SELECTED'] as const).map((a) => (
            <label key={a} className="flex items-center gap-2 text-sm">
              <input type="radio" checked={v.audience === a} onChange={() => setV({ ...v, audience: a })} className="accent-[var(--color-action)]" />
              {a === 'SOCIETY' ? 'Everyone in the society' : 'Only selected towers or roles'}
            </label>
          ))}
          {v.audience === 'SELECTED' && (
            <div className="mt-1 grid gap-4 rounded-[var(--radius-control)] border border-line p-3 sm:grid-cols-2">
              <div>
                <p className="mb-1.5 text-sm font-medium">Towers</p>
                {towers.data?.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" checked={v.towerIds.includes(t.id)} onChange={() => toggle('towerIds', t.id)} className="size-4 accent-[var(--color-action)]" />{t.name}</label>
                ))}
              </div>
              {roles.data && (
                <div>
                  <p className="mb-1.5 text-sm font-medium">Roles</p>
                  {roles.data.filter((r) => r.isActive).map((r) => (
                    <label key={r.id} className="flex items-center gap-2 py-0.5 text-sm"><input type="checkbox" checked={v.roleIds.includes(r.id)} onChange={() => toggle('roleIds', r.id)} className="size-4 accent-[var(--color-action)]" />{r.name}</label>
                  ))}
                </div>
              )}
            </div>
          )}
        </fieldset>
      </div>
    </Dialog>
  );
}
