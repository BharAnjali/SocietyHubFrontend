import { useQuery } from '@tanstack/react-query';
import { KeyRound, Plus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { useAccess } from '../../contexts/AccessContext';
import { useSession } from '../../contexts/SessionContext';
import { api } from '../../services/api';
import type { DataScope, RoleSummary } from '../../services/types';
import { useRoles } from '../memberships/api';
import { RoleEditor } from './RoleEditor';

function RoleTable({ rows, loading, error, onRetry, onOpen, empty }: { rows?: RoleSummary[]; loading: boolean; error: unknown; onRetry: () => void; onOpen: (r: RoleSummary) => void; empty: string }) {
  return (
    <DataTable
      caption="Roles"
      rows={rows}
      rowKey={(r) => r.id}
      loading={loading}
      error={error}
      onRetry={onRetry}
      onRowClick={onOpen}
      empty={{ icon: KeyRound, title: empty }}
      columns={[
        {
          key: 'name',
          header: 'Role',
          cell: (r) => (
            <div>
              <p className="font-medium">
                {r.name}
                {r.isDefaultMemberRole && <Badge tone="info" className="ml-2">Default for new members</Badge>}
                {r.isSystem && <Badge className="ml-2">Built-in</Badge>}
              </p>
              {r.description && <p className="line-clamp-1 max-w-xl text-sm text-muted">{r.description}</p>}
            </div>
          ),
        },
        { key: 'perms', header: 'Permissions', wide: true, className: 'tabular', cell: (r) => (r.isSystem ? 'All' : r.permissionCount) },
        ...(rows?.[0]?.kind === 'TEMPLATE' ? [] : [{ key: 'holders', header: 'People', wide: true, className: 'tabular', cell: (r: RoleSummary) => r.holderCount }]),
        { key: 'status', header: 'Status', cell: (r) => <StatusBadge status={r.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
      ]}
    />
  );
}

export function SocietyRolesPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const roles = useRoles(societyId);
  return (
    <>
      <PageHeader
        title="Roles & permissions"
        description="Roles decide what each person can see and do here. Create roles that match how your society actually works."
        actions={
          can('roles.manage') && (
            <Link to="new" className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-action px-4 font-medium text-white hover:bg-action-hover">
              <Plus className="size-4" /> New role
            </Link>
          )
        }
      />
      <Panel>
        <RoleTable rows={roles.data} loading={roles.isPending} error={roles.error} onRetry={() => void roles.refetch()} onOpen={(r) => navigate(r.id)} empty="No roles yet" />
      </Panel>
    </>
  );
}

export function SocietyRoleEditorPage() {
  const { roleId = 'new' } = useParams();
  const { societyId, can, access } = useAccess();
  const allowed = (key: string, scope: DataScope) => {
    if (access.viaPlatformAuthority) return true;
    const held = access.permissions[key] ?? [];
    return held.includes('ALL') || held.includes(scope) || (scope === 'NONE' && held.length > 0);
  };
  return (
    <RoleEditor
      key={roleId}
      roleId={roleId}
      config={{
        apiBase: `/societies/${societyId}/roles`,
        listPath: `/s/${societyId}/roles`,
        level: 'SOCIETY',
        kindLabel: 'Role',
        canManage: can('roles.manage'),
        canAssign: can('roles.assign'),
        allowed,
        holders: { mode: 'society', societyId, canSearchMembers: can('memberships.view') },
        showHistory: true,
        allowDefaultToggle: true,
      }}
    />
  );
}

const usePlatformList = (path: string) => useQuery({ queryKey: ['platform-roles', path], queryFn: async () => (await api.get<RoleSummary[]>(path)).data });

export function PlatformRolesPage({ templates = false }: { templates?: boolean }) {
  const navigate = useNavigate();
  const list = usePlatformList(templates ? '/platform/templates' : '/platform/roles');
  return (
    <>
      <PageHeader
        title={templates ? 'Role templates' : 'Platform roles'}
        description={
          templates
            ? 'Every new society gets an editable copy of these. Changing a template does not change roles in existing societies.'
            : 'Roles for people who run SocietyHub itself. They apply across all societies.'
        }
        actions={
          !templates && (
            <Link to="new" className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-action px-4 font-medium text-white hover:bg-action-hover">
              <Plus className="size-4" /> New platform role
            </Link>
          )
        }
      />
      <Panel>
        <RoleTable rows={list.data} loading={list.isPending} error={list.error} onRetry={() => void list.refetch()} onOpen={(r) => navigate(r.id)} empty="No roles yet" />
      </Panel>
    </>
  );
}

export function PlatformRoleEditorPage({ templates = false }: { templates?: boolean }) {
  const { roleId = 'new' } = useParams();
  const { canPlatform, platform } = useSession();
  const canManage = canPlatform(templates ? 'platform.templates.manage' : 'platform.roles.manage');
  return (
    <RoleEditor
      key={roleId}
      roleId={roleId}
      config={{
        apiBase: templates ? '/platform/templates' : '/platform/roles',
        listPath: templates ? '/platform/templates' : '/platform/roles',
        level: templates ? 'SOCIETY' : 'PLATFORM',
        kindLabel: templates ? 'Template' : 'Platform role',
        canManage,
        canAssign: !templates && canManage,
        allowed: (key) => templates || !!platform?.grantsAll || canPlatform(key),
        holders: templates ? null : { mode: 'platform' },
        showHistory: false,
        allowDefaultToggle: templates,
      }}
    />
  );
}
