import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, History, Power, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { Avatar, PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useSession } from '../../contexts/SessionContext';
import { api, errorMessage, type Page } from '../../services/api';
import type { AuditEntry, Catalogue, DataScope, RoleDetail } from '../../services/types';
import { formatDateTime, timeAgo } from '../../utils/format';
import { useMembers } from '../memberships/api';
import { selectionKey, toGrants, toSelection, useCatalogue, type Selection } from './api';
import { PermissionMatrix } from './PermissionMatrix';

export interface RoleEditorConfig {
  /** API path of the role collection, e.g. /societies/:id/roles, /platform/roles, /platform/templates */
  apiBase: string;
  /** UI path of the role list (for back links and after delete). */
  listPath: string;
  level: 'SOCIETY' | 'PLATFORM';
  kindLabel: string;
  canManage: boolean;
  canAssign: boolean;
  /** Permission ceiling for the person editing. */
  allowed: (key: string, scope: DataScope) => boolean;
  /** How holders are added: society members picked by name, or platform users by email; null = no holders (templates). */
  holders: { mode: 'society'; societyId: string; canSearchMembers: boolean } | { mode: 'platform' } | null;
  showHistory: boolean;
  allowDefaultToggle: boolean;
}

type Tab = 'permissions' | 'holders' | 'history';

interface Holder {
  userId: string;
  fullName: string;
  email: string;
  assignedAt: string;
  source: string;
  assignedByName: string | null;
}

export function RoleEditor({ roleId, config }: { roleId: string | 'new'; config: RoleEditorConfig }) {
  const isNew = roleId === 'new';
  const catalogue = useCatalogue();
  const role = useQuery({
    queryKey: ['role', config.apiBase, roleId],
    queryFn: async () => (await api.get<RoleDetail>(`${config.apiBase}/${roleId}`)).data,
    enabled: !isNew,
  });
  if (catalogue.isPending || (!isNew && role.isPending)) return <Spinner />;
  if (catalogue.isError) return <ErrorState error={catalogue.error} onRetry={() => void catalogue.refetch()} />;
  if (role.isError) return <ErrorState error={role.error} onRetry={() => void role.refetch()} />;
  // Keyed on the saved version: after each save the form restarts from the server's state.
  return <RoleEditorForm key={role.data?.updatedAt ?? 'new'} roleId={roleId} role={role.data} catalogue={catalogue.data} config={config} />;
}

function RoleEditorForm({ roleId, role: r, catalogue, config }: { roleId: string; role?: RoleDetail; catalogue: Catalogue; config: RoleEditorConfig }) {
  const isNew = roleId === 'new';
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useSession();
  const holders = useQuery({
    queryKey: ['role-holders', config.apiBase, roleId],
    queryFn: async () => (await api.get<Holder[]>(`${config.apiBase}/${roleId}/members`)).data,
    enabled: !isNew && !!config.holders,
  });

  const initialSel = useMemo(() => toSelection(r?.permissions ?? []), [r]);
  const [tab, setTab] = useState<Tab>('permissions');
  const [name, setName] = useState(r?.name ?? '');
  const [description, setDescription] = useState(r?.description ?? '');
  const [selection, setSelection] = useState<Selection>(initialSel);
  const saved = { name: r?.name ?? '', description: r?.description ?? '', sel: selectionKey(initialSel) };
  const [confirm, setConfirm] = useState<'delete' | 'deactivate' | null>(null);

  const holdsIt = !!holders.data?.some((h) => h.userId === user?.id);
  const readOnlyReason = !config.canManage
    ? 'You can view this role but not change it.'
    : r?.isSystem
      ? 'This built-in role cannot be changed.'
      : holdsIt
        ? 'You hold this role, so you can’t change its permissions. Ask another administrator.'
        : null;
  const permsReadOnly = !!readOnlyReason && !isNew;
  const dirtyPerms = selectionKey(selection) !== saved.sel;
  const dirtyMeta = name.trim() !== saved.name || description.trim() !== saved.description;

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['role', config.apiBase] });
    void qc.invalidateQueries({ queryKey: ['roles'] });
    void qc.invalidateQueries({ queryKey: ['platform-roles'] });
    void qc.invalidateQueries({ queryKey: ['access'] });
  };

  const create = useMutation({
    mutationFn: async () => (await api.post<RoleDetail>(config.apiBase, { name: name.trim(), description: description.trim() || undefined, permissions: toGrants(selection) })).data,
    onSuccess: (r) => {
      toast.success(`Created ${r.name}`);
      invalidate();
      navigate(`${config.listPath}/${r.id}`, { replace: true });
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (dirtyMeta) await api.patch(`${config.apiBase}/${roleId}`, { name: name.trim(), description: description.trim() });
      if (dirtyPerms) await api.put(`${config.apiBase}/${roleId}/permissions`, { permissions: toGrants(selection) });
    },
    onSuccess: () => {
      toast.success('Changes saved');
      invalidate();
    },
  });
  const simple = useMutation({
    mutationFn: async (action: 'activate' | 'deactivate' | 'duplicate' | 'delete' | 'default') => {
      if (action === 'delete') return api.delete(`${config.apiBase}/${roleId}`);
      if (action === 'default') return api.patch(`${config.apiBase}/${roleId}`, { isDefaultMemberRole: true });
      return api.post(`${config.apiBase}/${roleId}/${action}`, action === 'duplicate' ? {} : undefined);
    },
    onSuccess: (res, action) => {
      setConfirm(null);
      invalidate();
      if (action === 'delete') {
        toast.success('Role deleted');
        navigate(config.listPath, { replace: true });
      } else if (action === 'duplicate') {
        toast.success('Copy created');
        navigate(`${config.listPath}/${(res.data as RoleDetail).id}`);
      } else toast.success(action === 'default' ? 'New members now get this role' : action === 'activate' ? 'Role activated' : 'Role deactivated');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const error = create.error ?? save.error;

  return (
    <>
      <Link to={config.listPath} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All {config.kindLabel.toLowerCase()}s
      </Link>
      <PageHeader
        title={isNew ? `New ${config.kindLabel.toLowerCase()}` : r!.name}
        description={
          r && (
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} />
              {r.isDefaultMemberRole && <Badge tone="info">Given to every new member</Badge>}
              {r.grantsAll && <Badge tone="warn">Full platform access</Badge>}
              <span className="text-sm">Updated {timeAgo(r.updatedAt)}</span>
            </span>
          )
        }
        actions={
          r &&
          config.canManage &&
          !r.isSystem && (
            <>
              {config.allowDefaultToggle && !r.isDefaultMemberRole && r.isActive && (
                <Button variant="ghost" onClick={() => simple.mutate('default')} loading={simple.isPending && simple.variables === 'default'}>
                  Make default for new members
                </Button>
              )}
              {config.holders && (
                <Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => simple.mutate('duplicate')} loading={simple.isPending && simple.variables === 'duplicate'}>
                  Duplicate
                </Button>
              )}
              {config.holders && (
                <Button
                  variant="secondary"
                  icon={<Power className="size-4" />}
                  onClick={() => (r.isActive ? setConfirm('deactivate') : simple.mutate('activate'))}
                  loading={simple.isPending && simple.variables === 'activate'}
                >
                  {r.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              )}
              {config.holders && (
                <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirm('delete')} aria-label="Delete role" />
              )}
            </>
          )
        }
      />

      <Panel>
        {!isNew && (
          <Tabs<Tab>
            label="Role sections"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'permissions', label: 'Permissions' },
              ...(config.holders ? [{ value: 'holders' as Tab, label: 'People with this role', count: holders.data?.length }] : []),
              ...(config.showHistory ? [{ value: 'history' as Tab, label: 'History' }] : []),
            ]}
          />
        )}

        {tab === 'permissions' && (
          <>
            {readOnlyReason && !isNew && <p className="border-b border-line bg-warn-soft px-4 py-2.5 text-sm text-warn">{readOnlyReason}</p>}
            <div className="grid gap-4 border-b border-line p-4 sm:grid-cols-2">
              <Field label="Role name">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} disabled={permsReadOnly || r?.isSystem} maxLength={80} />}</Field>
              <Field label="Description" optional>
                {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} disabled={permsReadOnly || r?.isSystem} maxLength={300} />}
              </Field>
            </div>
            {r?.grantsAll ? (
              <p className="px-4 py-8 text-center text-muted">Super Admin holds every permission in every society. It cannot be narrowed.</p>
            ) : (
              <PermissionMatrix catalogue={catalogue} level={config.level} value={selection} onChange={setSelection} readOnly={permsReadOnly} allowed={config.allowed} />
            )}
            {(isNew || !permsReadOnly) && !r?.grantsAll && (
              <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-line bg-panel/95 px-4 py-3 backdrop-blur">
                {error && <p role="alert" className="mr-auto text-sm text-bad">{errorMessage(error)}</p>}
                {!isNew && (dirtyPerms || dirtyMeta) && <p className="text-sm text-muted">Unsaved changes</p>}
                {isNew ? (
                  <Button onClick={() => create.mutate()} loading={create.isPending} disabled={name.trim().length < 2}>
                    Create role
                  </Button>
                ) : (
                  <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!(dirtyPerms || dirtyMeta) || name.trim().length < 2}>
                    Save changes
                  </Button>
                )}
              </div>
            )}
          </>
        )}
        {tab === 'holders' && r && config.holders && (
          <HoldersTab roleId={r.id} role={r} config={config} holders={holders.data} loading={holders.isPending} error={holders.error} onChanged={invalidate} />
        )}
        {tab === 'history' && r && <HistoryTab apiBase={config.apiBase} roleId={r.id} />}
      </Panel>

      <ConfirmDialog
        open={confirm === 'delete'}
        title={`Delete ${r?.name}?`}
        message="Deleted roles cannot be restored. A role that people still hold can’t be deleted — remove them first, or deactivate it instead."
        confirmLabel="Delete role"
        tone="danger"
        loading={simple.isPending}
        onConfirm={() => simple.mutate('delete')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'deactivate'}
        title={`Deactivate ${r?.name}?`}
        message={`Everyone holding it loses its permissions immediately (${r?.holderCount ?? 0} ${r?.holderCount === 1 ? 'person' : 'people'}). You can activate it again later.`}
        confirmLabel="Deactivate role"
        tone="danger"
        loading={simple.isPending}
        onConfirm={() => simple.mutate('deactivate')}
        onClose={() => setConfirm(null)}
      />
    </>
  );
}

function HoldersTab({
  roleId, role, config, holders, loading, error, onChanged,
}: { roleId: string; role: RoleDetail; config: RoleEditorConfig; holders?: Holder[]; loading: boolean; error: unknown; onChanged: () => void }) {
  const qc = useQueryClient();
  const { user } = useSession();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Holder | null>(null);
  const remove = useMutation({
    mutationFn: (h: Holder) => api.delete(`${config.apiBase}/${roleId}/members/${h.userId}`),
    onSuccess: (_, h) => {
      toast.success(`Removed ${role.name} from ${h.fullName}`);
      setRemoving(null);
      void qc.invalidateQueries({ queryKey: ['role-holders', config.apiBase, roleId] });
      onChanged();
    },
  });
  return (
    <>
      {config.canAssign && role.isActive && (
        <div className="flex justify-end border-b border-line px-4 py-3">
          <Button size="sm" icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
            Give this role to someone
          </Button>
        </div>
      )}
      <DataTable
        caption={`People with ${role.name}`}
        rows={holders}
        rowKey={(h) => h.userId}
        loading={loading}
        error={error}
        empty={{ icon: Users, title: 'Nobody holds this role yet' }}
        columns={[
          {
            key: 'who',
            header: 'Name',
            cell: (h) => (
              <div className="flex items-center gap-3">
                <Avatar name={h.fullName} size="sm" />
                <div>
                  <p className="font-medium">{h.fullName}</p>
                  <p className="text-sm text-muted">{h.email}</p>
                </div>
              </div>
            ),
          },
          { key: 'since', header: 'Since', wide: true, cell: (h) => <span className="text-sm">{formatDateTime(h.assignedAt)}{h.assignedByName ? `, by ${h.assignedByName}` : ''}</span> },
          {
            key: 'a',
            header: '',
            className: 'text-right',
            cell: (h) =>
              config.canAssign && !(role.grantsAll && h.userId === user?.id) ? (
                <Button size="sm" variant="ghost" icon={<UserMinus className="size-4" />} onClick={() => setRemoving(h)}>
                  Remove
                </Button>
              ) : null,
          },
        ]}
      />
      {adding && <AssignDialog config={config} role={role} existing={new Set(holders?.map((h) => h.userId))} onClose={() => setAdding(false)} onDone={onChanged} />}
      <ConfirmDialog
        open={!!removing}
        title={`Remove ${role.name} from ${removing?.fullName}?`}
        message="Their access changes on their very next action."
        confirmLabel="Remove role"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => removing && remove.mutate(removing)}
        onClose={() => {
          setRemoving(null);
          remove.reset();
        }}
      >
        {remove.isError && <p role="alert" className="text-sm text-bad">{errorMessage(remove.error)}</p>}
      </ConfirmDialog>
    </>
  );
}

function AssignDialog({ config, role, existing, onClose, onDone }: { config: RoleEditorConfig; role: RoleDetail; existing: Set<string>; onClose: () => void; onDone: () => void }) {
  const qc = useQueryClient();
  const { user } = useSession();
  const [userId, setUserId] = useState('');
  const [email, setEmail] = useState('');
  const society = config.holders?.mode === 'society' ? config.holders : null;
  const members = useMembers(society?.societyId ?? '', { status: 'ACTIVE', limit: 100 }, !!society?.canSearchMembers);
  const options = useMemo(() => (members.data?.items ?? []).filter((m) => !existing.has(m.userId) && m.userId !== user?.id), [members.data, existing, user]);
  const assign = useMutation({
    mutationFn: () => api.post(`${config.apiBase}/${role.id}/members`, society ? { userId } : { email: email.trim() }),
    onSuccess: () => {
      toast.success(`Gave ${role.name}`);
      void qc.invalidateQueries({ queryKey: ['role-holders', config.apiBase, role.id] });
      onDone();
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Give ${role.name}`}
      description="You can only give roles whose permissions you hold yourself, and not to yourself."
      width="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => assign.mutate()} loading={assign.isPending} disabled={society ? !userId : !email.includes('@')}>
            Give role
          </Button>
        </>
      }
    >
      {society ? (
        society.canSearchMembers ? (
          <Field label="Member" hint={members.data && members.data.total > 100 ? 'Showing the first 100 members.' : undefined}>
            {(p) => (
              <Select {...p} value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">Choose a member</option>
                {options.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName} ({m.email})
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <p className="text-sm text-muted">You need permission to view members to pick someone.</p>
        )
      ) : (
        <Field label="Account email">{(p) => <Input {...p} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />}</Field>
      )}
      {assign.isError && <p role="alert" className="mt-3 text-sm text-bad">{errorMessage(assign.error)}</p>}
    </Dialog>
  );
}

const ACTION_LABEL: Record<string, string> = {
  ROLE_CREATED: 'Created',
  ROLE_UPDATED: 'Details changed',
  ROLE_PERMISSIONS_CHANGED: 'Permissions changed',
  ROLE_DUPLICATED: 'Created as a copy',
  ROLE_ACTIVATED: 'Activated',
  ROLE_DEACTIVATED: 'Deactivated',
  ROLE_DELETED: 'Deleted',
  ROLE_ASSIGNED: 'Given to someone',
  ROLE_REVOKED: 'Removed from someone',
};

function HistoryTab({ apiBase, roleId }: { apiBase: string; roleId: string }) {
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['role-history', roleId, page],
    queryFn: async () => (await api.get<Page<AuditEntry>>(`${apiBase}/${roleId}/history`, { params: { page, limit: 20 } })).data,
  });
  return (
    <>
      <DataTable
        caption="Role history"
        rows={history.data?.items}
        rowKey={(h) => h.id}
        loading={history.isPending}
        error={history.error}
        empty={{ icon: History, title: 'No history yet' }}
        columns={[
          { key: 'when', header: 'When', cell: (h) => <span className="text-sm whitespace-nowrap">{formatDateTime(h.createdAt)}</span> },
          { key: 'what', header: 'Change', cell: (h) => <div><p className="font-medium">{ACTION_LABEL[h.action] ?? h.action}</p><p className="text-sm text-muted">{h.summary}</p>{renderDiff(h.details)}</div> },
          { key: 'who', header: 'By', wide: true, cell: (h) => <span className="text-sm">{h.actorName ?? 'System'}{h.viaPlatformAuthority ? ' (platform)' : ''}</span> },
        ]}
      />
      {history.data && <Pagination page={page} limit={20} total={history.data.total} onPage={setPage} />}
    </>
  );
}

function renderDiff(details: Record<string, unknown> | null) {
  const added = (details?.added as string[] | undefined) ?? [];
  const removed = (details?.removed as string[] | undefined) ?? [];
  if (!added.length && !removed.length) return null;
  return (
    <p className="mt-1 text-[0.8125rem]">
      {added.length > 0 && <span className="text-good">Added {added.join(', ')}. </span>}
      {removed.length > 0 && <span className="text-bad">Removed {removed.join(', ')}.</span>}
    </p>
  );
}
