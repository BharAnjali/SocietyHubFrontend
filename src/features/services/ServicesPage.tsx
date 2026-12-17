import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Check, Phone, Plus, Star, Wrench, X } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { EmptyState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';

interface Category { id: string; name: string; providers: number; isDefault: boolean }
interface Provider {
  id: string; name: string; phone: string; altPhone: string | null; workingHours: string | null; description: string | null; categoryId: string; categoryName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'INACTIVE'; source: 'SOCIETY' | 'RESIDENT'; isVerified: boolean; rating: number | null; ratingCount: number; myRating: number | null;
  suggestedByName: string | null; rejectionReason: string | null;
}
interface ProviderDetail extends Provider { myComment: string | null; reviews: { rating: number; comment: string | null; authorName: string; updatedAt: string }[] }
type Tab = 'directory' | 'mine' | 'review' | 'hidden';

export function ServicesPage() {
  const { societyId, can } = useAccess();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'directory';
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<'suggest' | 'add' | null>(null);
  const manage = can('services.manage');
  const cats = useQuery({ queryKey: ['services', societyId, 'categories'], queryFn: async () => (await api.get<Category[]>(`/societies/${societyId}/services/categories`)).data });
  const query = {
    categoryId: tab === 'directory' ? category || undefined : undefined,
    q: tab === 'directory' ? q || undefined : undefined,
    mine: tab === 'mine' ? true : undefined,
    status: tab === 'review' ? 'PENDING' : tab === 'hidden' ? 'INACTIVE' : undefined,
    limit: 100,
  };
  const list = useQuery({
    queryKey: ['services', societyId, 'providers', query],
    queryFn: async () => (await api.get<Page<Provider>>(`/societies/${societyId}/services/providers`, { params: query })).data,
    placeholderData: (prev) => prev,
  });
  const pending = useQuery({
    queryKey: ['services', societyId, 'providers', 'pending-count'],
    queryFn: async () => (await api.get<Page<Provider>>(`/societies/${societyId}/services/providers`, { params: { status: 'PENDING', limit: 1 } })).data.total,
    enabled: manage,
  });
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: 'directory', label: 'Directory' },
    ...(can('services.suggest') ? [{ value: 'mine' as Tab, label: 'My suggestions' }] : []),
    ...(manage ? [{ value: 'review' as Tab, label: 'To review', count: pending.data }, { value: 'hidden' as Tab, label: 'Hidden' }] : []),
  ];
  return (
    <>
      <PageHeader title="Service directory" description="Plumbers, electricians, cooks and more, recommended by neighbours and checked by the office."
        actions={<>
          {can('services.suggest') && <Button variant={manage ? 'secondary' : 'primary'} icon={<Plus className="size-4" />} onClick={() => setAdding('suggest')}>Suggest a provider</Button>}
          {manage && <Button icon={<Plus className="size-4" />} onClick={() => setAdding('add')}>Add provider</Button>}
        </>} />
      <Panel>
        <Tabs<Tab> label="Directory" value={tab} onChange={(t) => setParams(t === 'directory' ? {} : { tab: t })} tabs={tabs} />
        {tab === 'directory' && (
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3">
            <SearchBox value={q} onChange={setQ} placeholder="Search by name or service" label="Search providers" />
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
              {[{ id: '', name: 'All', providers: -1 }, ...(cats.data ?? []).filter((c) => c.providers > 0)].map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={category === c.id} onClick={() => setCategory(c.id)}
                  className={`rounded-full border px-3 py-1 text-sm ${category === c.id ? 'border-action bg-action text-white' : 'border-line-strong hover:bg-wash'}`}>
                  {c.name}{c.providers > 0 && <span className="tabular ml-1 opacity-70">{c.providers}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        {list.isPending ? <Spinner /> : list.data?.items.length === 0 ? (
          <EmptyState icon={Wrench} title={tab === 'review' ? 'No suggestions waiting' : tab === 'mine' ? 'You have not suggested anyone' : 'No providers yet'}>
            {tab === 'directory' && 'Know someone good? Suggest them and the office will add them.'}
          </EmptyState>
        ) : (
          <ul className="grid sm:grid-cols-2 xl:grid-cols-3">
            {list.data?.items.map((p) => <ProviderCard key={p.id} p={p} onOpen={() => setOpen(p.id)} />)}
          </ul>
        )}
      </Panel>
      {open && <ProviderDialog id={open} onClose={() => setOpen(null)} />}
      {adding && <ProviderForm mode={adding} categories={cats.data ?? []} onClose={() => setAdding(null)} />}
    </>
  );
}

function Stars({ value, size = 'size-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`${size} ${n <= Math.round(value) ? 'fill-warn text-warn' : 'text-line-strong'}`} aria-hidden />)}
    </span>
  );
}

function ProviderCard({ p, onOpen }: { p: Provider; onOpen: () => void }) {
  return (
    <li className="-mb-px -mr-px flex flex-col gap-2 border-r border-b border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onOpen} className="text-left">
          <p className="font-semibold hover:underline">{p.name}</p>
          <p className="text-sm text-muted">{p.categoryName}{p.workingHours ? `, ${p.workingHours}` : ''}</p>
        </button>
        {p.isVerified && <Badge tone="good" icon={BadgeCheck}>Verified</Badge>}
        {p.status !== 'APPROVED' && <Badge tone={p.status === 'PENDING' ? 'warn' : p.status === 'REJECTED' ? 'bad' : 'neutral'}>{p.status === 'PENDING' ? 'Waiting for review' : p.status === 'REJECTED' ? 'Not added' : 'Hidden'}</Badge>}
      </div>
      {p.description && <p className="line-clamp-2 text-sm text-ink-soft">{p.description}</p>}
      {p.rejectionReason && <p className="text-sm text-bad">{p.rejectionReason}</p>}
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="flex items-center gap-1.5 text-sm">{p.rating !== null ? <><Stars value={p.rating} /><span className="tabular">{p.rating}</span><span className="text-muted">({p.ratingCount})</span></> : <span className="text-muted">No reviews yet</span>}</span>
        <a href={`tel:${p.phone}`} className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong px-3 text-sm font-medium hover:bg-wash"><Phone className="size-3.5" aria-hidden />Call</a>
      </div>
    </li>
  );
}

function ProviderDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const key = ['services', societyId, 'provider', id];
  const p = useQuery({ queryKey: key, queryFn: async () => (await api.get<ProviderDetail>(`/societies/${societyId}/services/providers/${id}`)).data });
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const after = (d: ProviderDetail, msg: string) => { qc.setQueryData(key, d); void qc.invalidateQueries({ queryKey: ['services', societyId, 'providers'] }); void qc.invalidateQueries({ queryKey: ['services', societyId, 'categories'] }); toast.success(msg); };
  const review = useMutation({
    mutationFn: async () => (await api.put<ProviderDetail>(`/societies/${societyId}/services/providers/${id}/review`, { rating: rating ?? p.data!.myRating, comment: (comment ?? p.data!.myComment ?? '').trim() || undefined })).data,
    onSuccess: (d) => after(d, 'Review saved'),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const decide = useMutation({
    mutationFn: async (decision: 'APPROVED' | 'REJECTED') => (await api.post<ProviderDetail>(`/societies/${societyId}/services/providers/${id}/decide`, { decision, reason: reason.trim() || undefined })).data,
    onSuccess: (d) => after(d, d.status === 'APPROVED' ? 'Added to the directory' : 'Suggestion declined'),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const status = useMutation({
    mutationFn: async (s: 'APPROVED' | 'INACTIVE') => (await api.post<ProviderDetail>(`/societies/${societyId}/services/providers/${id}/status`, { status: s })).data,
    onSuccess: (d) => after(d, d.status === 'INACTIVE' ? 'Hidden from residents' : 'Listed again'),
  });
  if (!p.data) return <Dialog open onClose={onClose} title="Provider"><Spinner /></Dialog>;
  const d = p.data;
  const shown = rating ?? d.myRating ?? 0;
  return (
    <Dialog open onClose={onClose} title={d.name} description={`${d.categoryName}${d.source === 'RESIDENT' && d.suggestedByName ? `, suggested by ${d.suggestedByName}` : ''}`} width="lg" footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          <a href={`tel:${d.phone}`} className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-action px-4 font-medium text-white hover:bg-action-hover"><Phone className="size-4" aria-hidden />{d.phone}</a>
          {d.altPhone && <a href={`tel:${d.altPhone}`} className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong px-4 font-medium hover:bg-wash">{d.altPhone}</a>}
        </div>
        {d.workingHours && <p className="text-sm"><span className="text-muted">Hours: </span>{d.workingHours}</p>}
        {d.description && <p className="text-ink-soft">{d.description}</p>}
        {can('services.manage') && d.status === 'PENDING' && (
          <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-warn/40 bg-warn-soft p-3">
            <p className="text-sm font-medium">Suggested by a resident, who confirmed the provider agreed to be listed.</p>
            <Input aria-label="Reason if declining" placeholder="Reason, if declining" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex gap-2"><Button size="sm" icon={<Check className="size-4" />} onClick={() => decide.mutate('APPROVED')}>Add to directory</Button><Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => decide.mutate('REJECTED')}>Decline</Button></div>
          </div>
        )}
        {can('services.manage') && ['APPROVED', 'INACTIVE'].includes(d.status) && (
          <Button size="sm" variant="ghost" className="self-start" onClick={() => status.mutate(d.status === 'APPROVED' ? 'INACTIVE' : 'APPROVED')}>{d.status === 'APPROVED' ? 'Hide from residents' : 'List again'}</Button>
        )}
        {d.status === 'APPROVED' && can('services.review') && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <p className="text-sm font-medium">{d.myRating ? 'Your review' : 'Used them? Leave a review'}</p>
            <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={shown === n} aria-label={`${n} of 5`} onClick={() => setRating(n)}><Star className={`size-6 ${n <= shown ? 'fill-warn text-warn' : 'text-line-strong'}`} aria-hidden /></button>)}
            </div>
            <Textarea aria-label="Review" rows={2} value={comment ?? d.myComment ?? ''} onChange={(e) => setComment(e.target.value)} placeholder="What did they do, and would you call them again?" />
            <Button size="sm" className="self-end" disabled={!shown} loading={review.isPending} onClick={() => review.mutate()}>Save review</Button>
          </div>
        )}
        {d.reviews.length > 0 && (
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {d.reviews.map((r, i) => (
              <li key={i} className="py-3"><p className="flex items-center gap-2 text-sm"><Stars value={r.rating} size="size-3.5" /><span className="font-medium">{r.authorName}</span></p>{r.comment && <p className="mt-1 text-sm text-ink-soft">{r.comment}</p>}</li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

function ProviderForm({ mode, categories, onClose }: { mode: 'suggest' | 'add'; categories: Category[]; onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const [v, setV] = useState({ categoryId: '', name: '', phone: '', altPhone: '', workingHours: '', description: '', isVerified: false, consent: false });
  const go = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/services/${mode === 'add' ? 'providers' : 'suggestions'}`, {
      categoryId: v.categoryId || categories[0]?.id, name: v.name.trim(), phone: v.phone.trim(), altPhone: v.altPhone.trim() || undefined,
      workingHours: v.workingHours.trim() || undefined, description: v.description.trim() || undefined,
      ...(mode === 'add' ? { isVerified: v.isVerified } : { consentConfirmed: v.consent }),
    }),
    onSuccess: () => { toast.success(mode === 'add' ? 'Added to the directory' : 'Thanks. The office will review it.'); void qc.invalidateQueries({ queryKey: ['services', societyId] }); onClose(); },
  });
  return (
    <Dialog open onClose={onClose} title={mode === 'add' ? 'Add a provider' : 'Suggest a provider'} width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => go.mutate()} loading={go.isPending} disabled={v.name.trim().length < 2 || v.phone.trim().length < 10 || (mode === 'suggest' && !v.consent)}>{mode === 'add' ? 'Add' : 'Send suggestion'}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {go.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad sm:col-span-2">{errorMessage(go.error)}</p>}
        <Field label="Name">{(p) => <Input {...p} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} autoFocus />}</Field>
        <Field label="Service">{(p) => <Select {...p} value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
        <Field label="Phone">{(p) => <Input {...p} type="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} placeholder="+91…" />}</Field>
        <Field label="Other phone" optional>{(p) => <Input {...p} type="tel" value={v.altPhone} onChange={(e) => setV({ ...v, altPhone: e.target.value })} />}</Field>
        <Field label="Working hours" optional className="sm:col-span-2">{(p) => <Input {...p} value={v.workingHours} onChange={(e) => setV({ ...v, workingHours: e.target.value })} placeholder="e.g. Mon–Sat, 9am–7pm" />}</Field>
        <Field label="About" optional className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
        {mode === 'add' ? (
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="accent-[var(--color-action)]" checked={v.isVerified} onChange={(e) => setV({ ...v, isVerified: e.target.checked })} />The office has checked their identity</label>
        ) : (
          <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-0.5 accent-[var(--color-action)]" checked={v.consent} onChange={(e) => setV({ ...v, consent: e.target.checked })} />They agreed to have their name and phone number listed for residents of this society</label>
        )}
      </div>
    </Dialog>
  );
}
