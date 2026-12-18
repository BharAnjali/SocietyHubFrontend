import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, MailPlus, UserPlus, Users, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox, type Column } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Avatar, PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { FlatPicker } from '../../components/ui/Pickers';
import { Can, useAccess } from '../../contexts/AccessContext';
import { useSession } from '../../contexts/SessionContext';
import { api, errorMessage } from '../../services/api';
import { CATEGORY_LABEL, RESIDENT_CATEGORIES } from '../../services/types';
import { formatDate, timeAgo } from '../../utils/format';
import { useMembers, useRoles, type MemberRow } from './api';

type Tab = 'ACTIVE' | 'PENDING' | 'INVITATIONS' | 'SUSPENDED' | 'PAST';
const TAB_STATUS: Record<Exclude<Tab, 'INVITATIONS' | 'PAST'>, string> = { ACTIVE: 'ACTIVE', PENDING: 'PENDING', SUSPENDED: 'SUSPENDED' };

export function MembersPage() {
  const { societyId } = useAccess();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) ?? 'ACTIVE';
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const pending = useMembers(societyId, { status: 'PENDING', limit: 1 });

  const setTab = (t: Tab) => {
    setPage(1);
    setParams(t === 'ACTIVE' ? {} : { tab: t }, { replace: true });
  };

  return (
    <>
      <PageHeader
        title="Members"
        description="Everyone with access to this society, and people asking to join."
        actions={
          <>
            <Can permission="memberships.invite">
              <Button variant="secondary" icon={<MailPlus className="size-4" />} onClick={() => setInviting(true)}>
                Invite by email
              </Button>
            </Can>
            <Can permission="memberships.approve">
              <Button icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
                Add member
              </Button>
            </Can>
          </>
        }
      />
      <Panel>
        <Tabs<Tab>
          label="Member lists"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'ACTIVE', label: 'Members' },
            { value: 'PENDING', label: 'Requests', count: pending.data?.total },
            { value: 'INVITATIONS', label: 'Invitations' },
            { value: 'SUSPENDED', label: 'Suspended' },
            { value: 'PAST', label: 'Past' },
          ]}
        />
        {tab === 'INVITATIONS' ? (
          <InvitationsList />
        ) : (
          <MemberList key={tab} tab={tab} q={q} setQ={(v) => (setQ(v), setPage(1))} page={page} setPage={setPage} />
        )}
      </Panel>
      {adding && <AddMemberDialog onClose={() => setAdding(false)} />}
      {inviting && <InviteDialog onClose={() => setInviting(false)} />}
    </>
  );
}

type Action = { kind: 'approve' | 'reject' | 'suspend' | 'reactivate'; row: MemberRow } | null;

function MemberList({ tab, q, setQ, page, setPage }: { tab: Tab; q: string; setQ: (v: string) => void; page: number; setPage: (p: number) => void }) {
  const { societyId, can } = useAccess();
  const { user } = useSession();
  const qc = useQueryClient();
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState('');
  const [linkFlat, setLinkFlat] = useState('');
  const status = tab === 'PAST' ? undefined : TAB_STATUS[tab as keyof typeof TAB_STATUS];
  const list = useMembers(societyId, { status, q: q || undefined, page, limit: 20 });
  const rows = tab === 'PAST' ? list.data?.items.filter((r) => r.status === 'LEFT' || r.status === 'REJECTED') : list.data?.items;

  const act = useMutation({
    mutationFn: async ({ kind, row }: NonNullable<Action>) =>
      api.post(
        `/societies/${societyId}/memberships/${row.id}/${kind}`,
        kind === 'reject' || kind === 'suspend' ? { reason: reason || undefined } : kind === 'approve' && linkFlat ? { flatId: linkFlat } : undefined,
      ),
    onSuccess: (_, { kind, row }) => {
      const done = { approve: 'Approved', reject: 'Rejected', suspend: 'Suspended', reactivate: 'Reactivated' }[kind];
      toast.success(`${done} ${row.fullName}`);
      setAction(null);
      setReason('');
      setLinkFlat('');
      void qc.invalidateQueries({ queryKey: ['members', societyId] });
      void qc.invalidateQueries({ queryKey: ['residents', societyId] });
      void qc.invalidateQueries({ queryKey: ['society', societyId] });
    },
  });

  const columns: Column<MemberRow>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.fullName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium">{r.fullName}</p>
            <p className="truncate text-sm text-muted">{r.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: tab === 'PENDING' ? 'Says they are' : 'Category',
      wide: true,
      cell: (r) => (
        <span className="text-sm">
          {r.category ? CATEGORY_LABEL[r.category] : '—'}
          {r.unit && <span className="block text-muted">Flat {r.unit}</span>}
        </span>
      ),
    },
    tab === 'PENDING'
      ? { key: 'msg', header: 'Note', wide: true, cell: (r) => <span className="line-clamp-2 max-w-xs text-sm text-ink-soft">{r.message ?? '—'}</span> }
      : {
          key: 'roles',
          header: 'Roles',
          wide: true,
          cell: (r) => (
            <div className="flex flex-wrap gap-1">
              {r.roles.length ? r.roles.map((n) => <Badge key={n}>{n}</Badge>) : <span className="text-sm text-muted">None</span>}
            </div>
          ),
        },
    {
      key: 'when',
      header: tab === 'PENDING' ? 'Requested' : 'Since',
      wide: true,
      cell: (r) => <span className="text-sm text-muted">{tab === 'PENDING' ? timeAgo(r.createdAt) : formatDate(r.joinedAt ?? r.createdAt)}</span>,
    },
    ...(tab === 'PAST' || tab === 'SUSPENDED' ? [{ key: 'status', header: 'Status', cell: (r: MemberRow) => <StatusBadge status={r.status} /> }] : []),
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {r.status === 'PENDING' && can('memberships.approve') && (
            <Button size="sm" icon={<Check className="size-4" />} onClick={() => setAction({ kind: 'approve', row: r })}>
              Approve
            </Button>
          )}
          {r.status === 'PENDING' && can('memberships.reject') && (
            <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={() => setAction({ kind: 'reject', row: r })}>
              Reject
            </Button>
          )}
          {r.status === 'ACTIVE' && r.userId !== user?.id && can('memberships.suspend') && (
            <Button size="sm" variant="ghost" onClick={() => setAction({ kind: 'suspend', row: r })}>
              Suspend
            </Button>
          )}
          {r.status === 'SUSPENDED' && can('memberships.suspend') && (
            <Button size="sm" variant="secondary" onClick={() => setAction({ kind: 'reactivate', row: r })}>
              Reactivate
            </Button>
          )}
        </div>
      ),
    },
  ];

  const copy = action && {
    approve: { title: `Approve ${action.row.fullName}?`, body: 'They get the society’s default member role straight away.', label: 'Approve', tone: 'primary' as const },
    reject: { title: `Reject ${action.row.fullName}’s request?`, body: 'They can send a new request later.', label: 'Reject request', tone: 'danger' as const },
    suspend: { title: `Suspend ${action.row.fullName}?`, body: 'They lose all access until reactivated. Their roles are kept.', label: 'Suspend member', tone: 'danger' as const },
    reactivate: { title: `Reactivate ${action.row.fullName}?`, body: 'Their previous roles apply again.', label: 'Reactivate', tone: 'primary' as const },
  }[action.kind];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, email or flat" label="Search members" />
      </div>
      <DataTable
        caption="Members"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={{
          icon: Users,
          title: q ? 'No one matches that search' : tab === 'PENDING' ? 'No requests waiting' : 'No one here yet',
          body: tab === 'PENDING' && !q ? 'Share your society code so residents can ask to join.' : undefined,
        }}
      />
      {list.data && tab !== 'PAST' && <Pagination page={page} limit={20} total={list.data.total} onPage={setPage} />}
      {action && copy && (
        <ConfirmDialog
          open
          title={copy.title}
          message={copy.body}
          confirmLabel={copy.label}
          tone={copy.tone}
          loading={act.isPending}
          onConfirm={() => act.mutate(action)}
          onClose={() => {
            setAction(null);
            setReason('');
            setLinkFlat('');
            act.reset();
          }}
        >
          {action.kind === 'approve' && can('residents.create', 'ALL') && action.row.category !== 'STAFF' && (
            <FlatPicker
              label="Link to their flat"
              hint={action.row.unit ? `They said: ${action.row.unit}. Linking lets them see their flat right away.` : 'Optional. Linking lets them see their flat right away.'}
              value={linkFlat}
              onChange={setLinkFlat}
              initialQuery={action.row.unit ?? ''}
            />
          )}
          {(action.kind === 'reject' || action.kind === 'suspend') && (
            <Field label="Reason" optional={action.kind === 'reject'} hint={action.kind === 'reject' ? 'Shown to the person.' : 'Recorded in the audit log.'}>
              {(p) => <Textarea {...p} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}
            </Field>
          )}
          {act.isError && <p role="alert" className="mt-3 text-sm text-bad">{errorMessage(act.error)}</p>}
        </ConfirmDialog>
      )}
    </>
  );
}

interface InvitationRow {
  id: string;
  email: string;
  fullName: string | null;
  roleName: string | null;
  invitedByName: string;
  expiresAt: string;
  createdAt: string;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
}

function InvitationsList() {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['invitations', societyId], queryFn: async () => (await api.get<InvitationRow[]>(`/societies/${societyId}/invitations`)).data });
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/societies/${societyId}/invitations/${id}`),
    onSuccess: () => {
      toast.success('Invitation revoked');
      void qc.invalidateQueries({ queryKey: ['invitations', societyId] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <DataTable
      caption="Invitations"
      rows={list.data}
      rowKey={(r) => r.id}
      loading={list.isPending}
      error={list.error}
      onRetry={() => void list.refetch()}
      empty={{ icon: MailPlus, title: 'No invitations sent', body: 'Invite owners, tenants or staff by email; they join as soon as they accept.' }}
      columns={[
        { key: 'who', header: 'Invited', cell: (r) => <div><p className="font-medium">{r.fullName ?? r.email}</p>{r.fullName && <p className="text-sm text-muted">{r.email}</p>}</div> },
        { key: 'role', header: 'Role', wide: true, cell: (r) => (r.roleName ? <Badge>{r.roleName}</Badge> : <span className="text-sm text-muted">Default</span>) },
        { key: 'by', header: 'Sent by', wide: true, cell: (r) => <span className="text-sm">{r.invitedByName}, {timeAgo(r.createdAt)}</span> },
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
        {
          key: 'a',
          header: '',
          className: 'text-right',
          cell: (r) =>
            r.status === 'PENDING' && can('memberships.invite') ? (
              <Button size="sm" variant="ghost" onClick={() => revoke.mutate(r.id)} loading={revoke.isPending && revoke.variables === r.id}>
                Revoke
              </Button>
            ) : null,
        },
      ]}
    />
  );
}

const addSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  category: z.enum(RESIDENT_CATEGORIES),
  roleId: z.string().optional(),
});

function RoleSelect({ register }: { register: ReturnType<ReturnType<typeof useForm<{ roleId?: string }>>['register']> }) {
  const { societyId, can } = useAccess();
  const roles = useRoles(societyId, can('roles.view'));
  if (!can('roles.view') || !can('roles.assign')) return null;
  return (
    <Field label="Also give a role" optional hint="You can only give roles whose permissions you hold yourself.">
      {(p) => (
        <Select {...p} {...register}>
          <option value="">Default member role only</option>
          {roles.data
            ?.filter((r) => r.isActive && !r.isDefaultMemberRole)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
        </Select>
      )}
    </Field>
  );
}

function CategorySelect({ register }: { register: object }) {
  return (
    <Field label="Category">
      {(p) => (
        <Select {...p} {...register}>
          {RESIDENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function AddMemberDialog({ onClose }: { onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof addSchema>>({ resolver: zodResolver(addSchema), defaultValues: { email: '', category: 'OWNER', roleId: '' } });
  const add = useMutation({
    mutationFn: (v: z.infer<typeof addSchema>) => api.post(`/societies/${societyId}/memberships`, { ...v, roleId: v.roleId || undefined }),
    onSuccess: () => {
      toast.success('Member added');
      void qc.invalidateQueries({ queryKey: ['members', societyId] });
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Add an existing account"
      description="For people who already have a SocietyHub account. Everyone else: invite them by email."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={form.handleSubmit((v) => add.mutate(v))} loading={add.isPending}>Add member</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {add.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(add.error)}</p>}
        <Field label="Email" error={form.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoFocus {...form.register('email')} />}
        </Field>
        <CategorySelect register={form.register('category')} />
        <RoleSelect register={form.register('roleId')} />
      </div>
    </Dialog>
  );
}

const inviteSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  fullName: z.string().trim().max(120).optional(),
  category: z.enum(RESIDENT_CATEGORIES),
  roleId: z.string().optional(),
});

function InviteDialog({ onClose }: { onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const [link, setLink] = useState<string | null>(null);
  const form = useForm<z.infer<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '', fullName: '', category: 'OWNER', roleId: '' } });
  const invite = useMutation({
    mutationFn: async (v: z.infer<typeof inviteSchema>) =>
      (await api.post<{ link: string }>(`/societies/${societyId}/invitations`, { ...v, fullName: v.fullName || undefined, roleId: v.roleId || undefined })).data,
    onSuccess: (d) => {
      setLink(d.link);
      void qc.invalidateQueries({ queryKey: ['invitations', societyId] });
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Invite by email"
      description="The link works once, for that email address, for 7 days."
      footer={
        link ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={form.handleSubmit((v) => invite.mutate(v))} loading={invite.isPending}>Send invitation</Button>
          </>
        )
      }
    >
      {link ? (
        <div className="flex flex-col gap-3">
          <p className="text-ink-soft">Invitation sent to {form.getValues('email')}. If email isn’t set up for your society yet, share this link with them directly:</p>
          <div className="flex gap-2">
            <Input readOnly value={link} aria-label="Invitation link" onFocus={(e) => e.currentTarget.select()} className="text-sm" />
            <Button
              variant="secondary"
              icon={<Copy className="size-4" />}
              onClick={() => navigator.clipboard.writeText(link).then(() => toast.success('Link copied'), () => toast.error('Copy the link manually'))}
            >
              Copy
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {invite.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(invite.error)}</p>}
          <Field label="Email" error={form.formState.errors.email?.message}>
            {(p) => <Input {...p} type="email" autoFocus {...form.register('email')} />}
          </Field>
          <Field label="Name" optional>
            {(p) => <Input {...p} {...form.register('fullName')} />}
          </Field>
          <CategorySelect register={form.register('category')} />
          <RoleSelect register={form.register('roleId')} />
        </div>
      )}
    </Dialog>
  );
}
