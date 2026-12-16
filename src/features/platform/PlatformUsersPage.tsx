import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserRoundCog } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { ConfirmDialog } from '../../components/ui/Dialog';
import { Avatar, PageHeader, Panel } from '../../components/ui/Layout';
import { useSession } from '../../contexts/SessionContext';
import { api, errorMessage, type Page } from '../../services/api';
import type { User } from '../../services/types';
import { formatDate, timeAgo } from '../../utils/format';

type UserRow = User & { societyCount: number; platformRoles: string[] };

export function PlatformUsersPage() {
  const { user: me, canPlatform } = useSession();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [target, setTarget] = useState<UserRow | null>(null);
  const list = useQuery({
    queryKey: ['platform-users', page, q],
    queryFn: async () => (await api.get<Page<UserRow>>('/platform/users', { params: { page, limit: 20, q: q || undefined } })).data,
    placeholderData: (prev) => prev,
  });
  const toggle = useMutation({
    mutationFn: (u: UserRow) => api.patch(`/platform/users/${u.id}/status`, { status: u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' }),
    onSuccess: (_, u) => {
      toast.success(u.status === 'ACTIVE' ? `${u.fullName} disabled` : `${u.fullName} re-enabled`);
      setTarget(null);
      void qc.invalidateQueries({ queryKey: ['platform-users'] });
    },
  });
  return (
    <>
      <PageHeader title="Users" description="Every account on SocietyHub, across all societies." />
      <Panel>
        <div className="px-4 py-3">
          <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search name or email" label="Search users" />
        </div>
        <DataTable
          caption="Users"
          rows={list.data?.items}
          rowKey={(u) => u.id}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          empty={{ icon: UserRoundCog, title: 'No one matches that search' }}
          columns={[
            {
              key: 'who',
              header: 'Person',
              cell: (u) => (
                <div className="flex items-center gap-3">
                  <Avatar name={u.fullName} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {u.fullName}
                      {u.platformRoles.map((r) => <Badge key={r} tone="warn" className="ml-2">{r}</Badge>)}
                    </p>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                  </div>
                </div>
              ),
            },
            { key: 'soc', header: 'Societies', wide: true, className: 'tabular', cell: (u) => u.societyCount },
            { key: 'seen', header: 'Last sign-in', wide: true, cell: (u) => <span className="text-sm">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</span> },
            { key: 'joined', header: 'Joined', wide: true, cell: (u) => <span className="text-sm">{formatDate(u.createdAt)}</span> },
            { key: 'status', header: 'Status', cell: (u) => <StatusBadge status={u.status} /> },
            {
              key: 'a',
              header: '',
              className: 'text-right',
              cell: (u) =>
                canPlatform('platform.users.manage') && u.id !== me?.id ? (
                  <Button size="sm" variant={u.status === 'ACTIVE' ? 'ghost' : 'secondary'} onClick={() => setTarget(u)}>
                    {u.status === 'ACTIVE' ? 'Disable' : 'Re-enable'}
                  </Button>
                ) : null,
            },
          ]}
        />
        {list.data && <Pagination page={page} limit={20} total={list.data.total} onPage={setPage} />}
      </Panel>
      {target && (
        <ConfirmDialog
          open
          title={target.status === 'ACTIVE' ? `Disable ${target.fullName}?` : `Re-enable ${target.fullName}?`}
          message={target.status === 'ACTIVE' ? 'They are signed out everywhere at once and can’t sign in until re-enabled.' : 'They can sign in again.'}
          confirmLabel={target.status === 'ACTIVE' ? 'Disable account' : 'Re-enable account'}
          tone={target.status === 'ACTIVE' ? 'danger' : 'primary'}
          loading={toggle.isPending}
          onConfirm={() => toggle.mutate(target)}
          onClose={() => {
            setTarget(null);
            toggle.reset();
          }}
        >
          {toggle.isError && <p role="alert" className="text-sm text-bad">{errorMessage(toggle.error)}</p>}
        </ConfirmDialog>
      )}
    </>
  );
}
