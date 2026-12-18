import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Lock, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { FlatPicker, PersonPicker } from '../../components/ui/Pickers';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDate, timeAgo } from '../../utils/format';
import { useRoles } from '../memberships/api';
import { downloadUrl, formatBytes, useDocuments } from '../flats/api';
import {
  DOC_VISIBILITY_LABEL, DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABEL, type DocumentCategory, type DocumentDetail, type DocumentRow, type DocumentVisibility,
} from '../flats/types';

const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';
const MAX_MB = 10;

export interface UploadTarget {
  entityType: 'SOCIETY' | 'FLAT';
  flatId?: string;
  flatNumber?: string;
}

/** Documents table with search and upload. `fixed` narrows it (e.g. one flat). */
export function DocumentList({ fixed = {}, uploadFor, compact = false }: { fixed?: Record<string, string>; uploadFor?: UploadTarget; compact?: boolean }) {
  const { societyId, can } = useAccess();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [expiring, setExpiring] = useState(false);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const docs = useDocuments(societyId, { ...fixed, q: q || undefined, category: category || undefined, expiring: expiring || undefined, page, limit: compact ? 10 : 20 }, can('documents.view'));
  if (!can('documents.view')) return <p className="px-4 py-6 text-sm text-muted">You don’t have access to documents.</p>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        {!compact && (
          <>
            <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search titles" label="Search documents" />
            <Select value={category} onChange={(e) => (setCategory(e.target.value), setPage(1))} className="h-9 max-w-48 text-sm" aria-label="Category">
              <option value="">All categories</option>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{DOCUMENT_CATEGORY_LABEL[c]}</option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={expiring} onChange={(e) => (setExpiring(e.target.checked), setPage(1))} className="size-4 accent-[var(--color-action)]" />
              Expiring soon
            </label>
          </>
        )}
        <div className="flex-1" />
        {can('documents.upload') && uploadFor && (
          <Button size="sm" icon={<Upload className="size-4" />} onClick={() => setUploading(true)}>
            Upload document
          </Button>
        )}
      </div>
      <DataTable<DocumentRow>
        caption="Documents"
        rows={docs.data?.items}
        rowKey={(d) => d.id}
        loading={docs.isPending}
        error={docs.error}
        onRetry={() => void docs.refetch()}
        onRowClick={(d) => setOpen(d.id)}
        empty={{ icon: FileText, title: q || category || expiring ? 'No document matches' : 'No documents yet', body: uploadFor && can('documents.upload') ? 'Upload PDFs or photos of up to 10 MB.' : undefined }}
        columns={[
          {
            key: 'title',
            header: 'Document',
            cell: (d) => (
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  {d.visibility === 'RESTRICTED' && <Lock className="size-3.5 text-muted" aria-label="Restricted" />}
                  {d.title}
                </p>
                <p className="text-sm text-muted">
                  {DOCUMENT_CATEGORY_LABEL[d.category]}
                  {d.flatNumber && `, flat ${d.flatNumber}`}
                  {d.versionCount > 1 && `, version ${d.versionCount}`}
                </p>
              </div>
            ),
          },
          { key: 'who', header: 'Uploaded', wide: true, cell: (d) => <span className="text-sm">{d.uploadedByName}, {timeAgo(d.updatedAt)}</span> },
          { key: 'size', header: 'Size', wide: true, className: 'tabular text-sm', cell: (d) => formatBytes(d.sizeBytes) },
          {
            key: 'exp',
            header: 'Expires',
            wide: true,
            cell: (d) => (d.expiresOn ? <Badge tone={new Date(d.expiresOn) < new Date() ? 'bad' : 'warn'}>{formatDate(d.expiresOn)}</Badge> : <span className="text-sm text-muted">—</span>),
          },
          {
            key: 'dl',
            header: '',
            className: 'text-right',
            cell: (d) =>
              can('documents.download') && (
                <a
                  href={downloadUrl(societyId, d.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-sm font-medium text-action hover:bg-action-soft"
                  aria-label={`Download ${d.title}`}
                >
                  <Download className="size-4" /> Download
                </a>
              ),
          },
        ]}
      />
      {docs.data && <Pagination page={page} limit={compact ? 10 : 20} total={docs.data.total} onPage={setPage} />}
      {open && <DocumentDialog id={open} onClose={() => setOpen(null)} />}
      {uploading && uploadFor && <UploadDialog target={uploadFor} onClose={() => setUploading(false)} />}
    </>
  );
}

function FileInput({ file, onFile }: { file: File | null; onFile: (f: File | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const tooBig = !!file && file.size > MAX_MB * 1048576;
  return (
    <Field label="File" hint={tooBig ? undefined : `PDF, JPEG, PNG or WebP, up to ${MAX_MB} MB`} error={tooBig ? `This file is ${formatBytes(file!.size)}; the limit is ${MAX_MB} MB` : undefined}>
      {(p) => (
        <div className="flex items-center gap-3">
          <input {...p} ref={ref} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
          <Button variant="secondary" onClick={() => ref.current?.click()} icon={<Upload className="size-4" />}>Choose file</Button>
          <span className="min-w-0 truncate text-sm text-muted">{file ? `${file.name}, ${formatBytes(file.size)}` : 'No file chosen'}</span>
        </div>
      )}
    </Field>
  );
}

function invalidateDocs(qc: ReturnType<typeof useQueryClient>, societyId: string) {
  void qc.invalidateQueries({ queryKey: ['documents', societyId] });
  void qc.invalidateQueries({ queryKey: ['document', societyId] });
}

export function UploadDialog({ target, onClose }: { target: UploadTarget; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<'SOCIETY' | 'FLAT'>(target.entityType);
  const [flatId, setFlatId] = useState(target.flatId ?? '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>(target.entityType === 'FLAT' ? 'OWNERSHIP_PROOF' : 'NOTICE');
  const [visibility, setVisibility] = useState<DocumentVisibility>(target.entityType === 'FLAT' ? 'FLAT' : 'MEMBERS');
  const [expiresOn, setExpiresOn] = useState('');
  const [description, setDescription] = useState('');
  const office = can('documents.view', 'ALL');
  const visibilities: DocumentVisibility[] = kind === 'SOCIETY' ? ['MEMBERS', 'COMMITTEE', 'RESTRICTED'] : ['FLAT', 'COMMITTEE', 'RESTRICTED'];
  const upload = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.append('file', file!);
      body.append('title', title.trim());
      body.append('category', category);
      body.append('entityType', kind);
      body.append('visibility', visibility);
      if (kind === 'FLAT') body.append('flatId', flatId);
      if (expiresOn) body.append('expiresOn', expiresOn);
      if (description.trim()) body.append('description', description.trim());
      return api.post(`/societies/${societyId}/documents`, body);
    },
    onSuccess: () => {
      toast.success(`Uploaded ${title.trim()}`);
      invalidateDocs(qc, societyId);
      onClose();
    },
  });
  const ready = !!file && file.size <= MAX_MB * 1048576 && title.trim().length > 0 && (kind === 'SOCIETY' || !!flatId);
  return (
    <Dialog
      open
      onClose={onClose}
      title={target.flatNumber ? `Upload a document for flat ${target.flatNumber}` : 'Upload a document'}
      width="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => upload.mutate()} loading={upload.isPending} disabled={!ready}>Upload</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {upload.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(upload.error)}</p>}
        <FileInput file={file} onFile={(f) => (setFile(f), !title && f && setTitle(f.name.replace(/\.[^.]+$/, '')))} />
        <Field label="Title">{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} />}</Field>
        {!target.flatId && office && (
          <Field label="This document is about">
            {(p) => (
              <Select {...p} value={kind} onChange={(e) => { const k = e.target.value as 'SOCIETY' | 'FLAT'; setKind(k); setVisibility(k === 'SOCIETY' ? 'MEMBERS' : 'FLAT'); }}>
                <option value="SOCIETY">The whole society</option>
                <option value="FLAT">One flat</option>
              </Select>
            )}
          </Field>
        )}
        {kind === 'FLAT' && !target.flatId && <FlatPicker value={flatId} onChange={setFlatId} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            {(p) => (
              <Select {...p} value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
                {DOCUMENT_CATEGORIES.filter((c) => c !== 'IDENTITY').map((c) => <option key={c} value={c}>{DOCUMENT_CATEGORY_LABEL[c]}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Expires on" optional hint="For agreements and certificates">{(p) => <Input {...p} type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} />}</Field>
        </div>
        <Field label="Who can see it" hint={visibility === 'RESTRICTED' ? 'Choose the people after uploading.' : undefined}>
          {(p) => (
            <Select {...p} value={visibility} onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}>
              {visibilities.map((v) => <option key={v} value={v}>{DOC_VISIBILITY_LABEL[v]}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Notes" optional>{(p) => <Textarea {...p} rows={2} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

export function DocumentDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const doc = useQuery({ queryKey: ['document', societyId, id], queryFn: async () => (await api.get<DocumentDetail>(`/societies/${societyId}/documents/${id}`)).data });
  const [newFile, setNewFile] = useState<File | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingAccess, setEditingAccess] = useState(false);
  const addVersion = useMutation({
    mutationFn: () => {
      const body = new FormData();
      body.append('file', newFile!);
      return api.post(`/societies/${societyId}/documents/${id}/versions`, body);
    },
    onSuccess: () => {
      toast.success('New version uploaded');
      setNewFile(null);
      invalidateDocs(qc, societyId);
    },
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/societies/${societyId}/documents/${id}`),
    onSuccess: () => {
      toast.success('Document deleted');
      invalidateDocs(qc, societyId);
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const d = doc.data;
  return (
    <Dialog open onClose={onClose} title={d?.title ?? 'Document'} description={d && `${DOCUMENT_CATEGORY_LABEL[d.category]}${d.flatNumber ? `, flat ${d.flatNumber}` : ''}. ${DOC_VISIBILITY_LABEL[d.visibility]}.`} width="lg"
      footer={d && (
        <>
          {d.canDelete && <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)} className="mr-auto text-bad">Delete</Button>}
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </>
      )}
    >
      {doc.isPending ? (
        <Spinner />
      ) : doc.isError ? (
        <ErrorState error={doc.error} />
      ) : (
        d && (
          <div className="flex flex-col gap-5">
            {d.description && <p className="text-ink-soft">{d.description}</p>}
            {d.expiresOn && <p className="text-sm">Expires on <strong>{formatDate(d.expiresOn)}</strong></p>}
            <section>
              <h3 className="mb-2 text-sm font-semibold">Versions</h3>
              <ul className="divide-y divide-line rounded-[var(--radius-control)] border border-line">
                {d.versions.map((v) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">Version {v.versionNo}</span>
                      <span className="block truncate text-muted">{v.originalName}, {formatBytes(v.sizeBytes)}, {v.uploadedByName}, {timeAgo(v.createdAt)}</span>
                    </span>
                    {can('documents.download') && (
                      <a href={downloadUrl(societyId, d.id, v.id)} className="inline-flex shrink-0 items-center gap-1.5 font-medium text-action hover:underline">
                        <Download className="size-4" /> Download
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            {d.canEdit && can('documents.upload') && (
              <section className="flex flex-col gap-3">
                <FileInput file={newFile} onFile={setNewFile} />
                {addVersion.isError && <p role="alert" className="text-sm text-bad">{errorMessage(addVersion.error)}</p>}
                <div>
                  <Button variant="secondary" disabled={!newFile || newFile.size > MAX_MB * 1048576} loading={addVersion.isPending} onClick={() => addVersion.mutate()}>Upload as a new version</Button>
                </div>
              </section>
            )}
            {can('documents.manage_access') && (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Access</h3>
                  {!editingAccess && <Button size="sm" variant="ghost" onClick={() => setEditingAccess(true)}>Change who can see it</Button>}
                </div>
                {editingAccess ? (
                  <AccessEditor doc={d} onDone={() => setEditingAccess(false)} />
                ) : (
                  <p className="text-sm text-muted">
                    {DOC_VISIBILITY_LABEL[d.visibility]}
                    {d.access?.length ? `, plus ${d.access.map((a) => a.userName ?? a.roleName).join(', ')}` : ''}
                  </p>
                )}
              </section>
            )}
          </div>
        )
      )}
      <ConfirmDialog open={confirmDelete} title={`Delete ${d?.title}?`} message="It’s removed from every list. The file itself is kept in the society’s records." confirmLabel="Delete document" tone="danger" loading={remove.isPending} onConfirm={() => remove.mutate()} onClose={() => setConfirmDelete(false)} />
    </Dialog>
  );
}

function AccessEditor({ doc, onDone }: { doc: DocumentDetail; onDone: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const roles = useRoles(societyId, can('roles.view'));
  const [visibility, setVisibility] = useState<DocumentVisibility>(doc.visibility);
  const [roleIds, setRoleIds] = useState<string[]>(doc.access?.filter((a) => a.roleId).map((a) => a.roleId!) ?? []);
  const [people, setPeople] = useState<{ id: string; name: string }[]>(
    doc.access?.filter((a) => a.userId).map((a) => ({ id: a.userId!, name: a.userName ?? 'Member' })) ?? [],
  );
  const [pick, setPick] = useState({ userId: '', name: '' });
  const options: DocumentVisibility[] = doc.entityType === 'SOCIETY' ? ['MEMBERS', 'COMMITTEE', 'RESTRICTED'] : ['FLAT', 'COMMITTEE', 'RESTRICTED'];
  const save = useMutation({
    mutationFn: () => api.put(`/societies/${societyId}/documents/${doc.id}/access`, { visibility, roleIds, userIds: people.map((p) => p.id) }),
    onSuccess: () => {
      toast.success('Access updated');
      invalidateDocs(qc, societyId);
      onDone();
    },
  });
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-line p-3">
      <Select value={visibility} onChange={(e) => setVisibility(e.target.value as DocumentVisibility)} aria-label="Visibility">
        {options.map((v) => <option key={v} value={v}>{DOC_VISIBILITY_LABEL[v]}</option>)}
      </Select>
      {visibility === 'RESTRICTED' && roles.data && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Roles that can see it</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {roles.data.filter((r) => r.isActive).map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={roleIds.includes(r.id)} onChange={(e) => setRoleIds(e.target.checked ? [...roleIds, r.id] : roleIds.filter((x) => x !== r.id))} className="size-4 accent-[var(--color-action)]" />
                {r.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {visibility === 'RESTRICTED' && (
        <div className="flex flex-col gap-2">
          <PersonPicker label="People who can see it" userId={pick.userId} name={pick.name} allowNameOnly={false} onChange={setPick} />
          <div>
            <Button size="sm" variant="secondary" disabled={!pick.userId || people.some((p) => p.id === pick.userId)} onClick={() => (setPeople([...people, { id: pick.userId, name: pick.name }]), setPick({ userId: '', name: '' }))}>
              Add person
            </Button>
          </div>
          {people.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {people.map((p) => (
                <li key={p.id}>
                  <Badge>
                    {p.name}
                    <button type="button" className="ml-1 text-muted hover:text-bad" aria-label={`Remove ${p.name}`} onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>×</button>
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {save.isError && <p role="alert" className="text-sm text-bad">{errorMessage(save.error)}</p>}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={onDone}>Cancel</Button>
        <Button size="sm" onClick={() => save.mutate()} loading={save.isPending}>Save access</Button>
      </div>
    </div>
  );
}
