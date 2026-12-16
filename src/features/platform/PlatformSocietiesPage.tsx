import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { useSession } from '../../contexts/SessionContext';
import { api, errorMessage, type Page } from '../../services/api';
import type { Society } from '../../services/types';
import { formatDate } from '../../utils/format';
import { SocietyFormFields } from '../societies/SocietyProfilePage';
import { societySchema, toSocietyBody, type SocietyForm } from '../societies/society-form';

export function PlatformSocietiesPage() {
  const { canPlatform } = useSession();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [target, setTarget] = useState<Society | null>(null);
  const [reason, setReason] = useState('');
  const list = useQuery({
    queryKey: ['platform-societies', page, q, status],
    queryFn: async () => (await api.get<Page<Society>>('/platform/societies', { params: { page, limit: 20, q: q || undefined, status: status || undefined } })).data,
    placeholderData: (prev) => prev,
  });
  const toggle = useMutation({
    mutationFn: (s: Society) => api.post(`/platform/societies/${s.id}/${s.status === 'ACTIVE' ? 'suspend' : 'activate'}`, s.status === 'ACTIVE' ? { reason } : undefined),
    onSuccess: (_, s) => {
      toast.success(s.status === 'ACTIVE' ? `${s.name} suspended` : `${s.name} reactivated`);
      setTarget(null);
      setReason('');
      void qc.invalidateQueries({ queryKey: ['platform-societies'] });
    },
  });

  return (
    <>
      <PageHeader
        title="Societies"
        description="Every society on SocietyHub. Open one to manage it with administrative access."
        actions={
          canPlatform('platform.societies.create') && (
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Register society
            </Button>
          )
        }
      />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search name, code or city" label="Search societies" />
          <label className="flex items-center gap-2 text-sm text-muted">
            Status
            <Select value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="h-9 max-w-36 text-sm">
              <option value="">Any</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </Select>
          </label>
        </div>
        <DataTable
          caption="Societies"
          rows={list.data?.items}
          rowKey={(s) => s.id}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          empty={{ icon: Building2, title: q || status ? 'No society matches' : 'No societies registered yet' }}
          columns={[
            {
              key: 'name',
              header: 'Society',
              cell: (s) => (
                <div>
                  <Link to={`/s/${s.id}`} className="font-medium hover:text-action hover:underline">{s.name}</Link>
                  <p className="text-sm text-muted"><span className="tabular">{s.code}</span>, {s.city}</p>
                </div>
              ),
            },
            { key: 'members', header: 'Members', wide: true, className: 'tabular', cell: (s) => <span>{s.activeMembers ?? 0}{s.pendingRequests ? <span className="text-muted"> (+{s.pendingRequests} waiting)</span> : null}</span> },
            { key: 'since', header: 'Registered', wide: true, cell: (s) => <span className="text-sm">{formatDate(s.createdAt)}</span> },
            { key: 'status', header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
            {
              key: 'a',
              header: '',
              className: 'text-right',
              cell: (s) =>
                canPlatform('platform.societies.suspend') && (
                  <Button size="sm" variant={s.status === 'ACTIVE' ? 'ghost' : 'secondary'} onClick={() => setTarget(s)}>
                    {s.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                  </Button>
                ),
            },
          ]}
        />
        {list.data && <Pagination page={page} limit={20} total={list.data.total} onPage={setPage} />}
      </Panel>
      {creating && <CreateSocietyDialog onClose={() => setCreating(false)} />}
      {target && (
        <ConfirmDialog
          open
          title={target.status === 'ACTIVE' ? `Suspend ${target.name}?` : `Reactivate ${target.name}?`}
          message={
            target.status === 'ACTIVE'
              ? 'Its members lose access immediately and its code stops working. Nothing is deleted.'
              : 'Its members get their access back immediately.'
          }
          confirmLabel={target.status === 'ACTIVE' ? 'Suspend society' : 'Reactivate society'}
          tone={target.status === 'ACTIVE' ? 'danger' : 'primary'}
          loading={toggle.isPending}
          onConfirm={() => toggle.mutate(target)}
          onClose={() => {
            setTarget(null);
            toggle.reset();
          }}
        >
          {target.status === 'ACTIVE' && (
            <Field label="Reason" hint="Recorded in the audit log.">
              {(p) => <Textarea {...p} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}
            </Field>
          )}
          {toggle.isError && <p role="alert" className="mt-3 text-sm text-bad">{errorMessage(toggle.error)}</p>}
        </ConfirmDialog>
      )}
    </>
  );
}

function CreateSocietyDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const form = useForm<SocietyForm>({ resolver: zodResolver(societySchema), defaultValues: { name: '', addressLine1: '', city: '', state: '', pinCode: '' } });
  const create = useMutation({
    mutationFn: async (v: SocietyForm) => (await api.post<Society>('/platform/societies', toSocietyBody(v))).data,
    onSuccess: (s) => {
      toast.success(`${s.name} registered with code ${s.code}`);
      void qc.invalidateQueries({ queryKey: ['platform-societies'] });
      void qc.invalidateQueries({ queryKey: ['platform-dashboard'] });
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Register a society"
      description="It gets a unique code and a copy of every role template. Next, add its first administrator from the society’s Members page."
      width="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={form.handleSubmit((v) => create.mutate(v))} loading={create.isPending}>Register society</Button>
        </>
      }
    >
      {create.isError && <p role="alert" className="mb-4 rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(create.error)}</p>}
      <SocietyFormFields form={form} />
    </Dialog>
  );
}
