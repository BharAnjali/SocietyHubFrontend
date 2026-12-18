import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building, Search } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import { api, errorMessage } from '../../services/api';
import { CATEGORY_LABEL, RESIDENT_CATEGORIES, type MyMembership } from '../../services/types';
import { formatDate } from '../../utils/format';
import { useMySocieties } from './api';

export function MySocietiesPage() {
  const mine = useMySocieties();
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id: string) => api.delete(`/me/memberships/${id}`),
    onSuccess: () => {
      toast.success('Request withdrawn');
      void qc.invalidateQueries({ queryKey: ['my-societies'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const rows = (mine.data ?? []).filter((m) => m.status !== 'LEFT');

  return (
    <>
      <PageHeader title="My societies" description="Societies you belong to, and requests waiting for approval." />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Panel>
          {mine.isPending ? (
            <div className="space-y-3 p-5">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-5 w-2/3" />
            </div>
          ) : mine.isError ? (
            <ErrorState error={mine.error} onRetry={() => void mine.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState icon={Building} title="You haven’t joined a society yet">
              Ask your society office for its code, then request to join with the form on this page.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((m) => (
                <MembershipRow key={m.id} m={m} onCancel={() => cancel.mutate(m.id)} cancelling={cancel.isPending && cancel.variables === m.id} />
              ))}
            </ul>
          )}
        </Panel>
        <JoinSocietyPanel />
      </div>
    </>
  );
}

function MembershipRow({ m, onCancel, cancelling }: { m: MyMembership; onCancel: () => void; cancelling: boolean }) {
  const canOpen = m.status === 'ACTIVE' && m.societyStatus === 'ACTIVE';
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {canOpen ? (
            <Link to={`/s/${m.societyId}`} className="hover:text-action hover:underline">
              {m.societyName}
            </Link>
          ) : (
            m.societyName
          )}
        </p>
        <p className="mt-0.5 text-sm text-muted">
          <span className="tabular">{m.societyCode}</span>, {m.societyCity}
        </p>
        {m.category && (
          <p className="text-sm text-muted">
            {CATEGORY_LABEL[m.category]}
            {m.unit && <>, flat {m.unit}</>}
          </p>
        )}
        {m.status === 'PENDING' && <p className="mt-1 text-sm text-muted">Requested {formatDate(m.createdAt)}. An administrator will review it.</p>}
        {m.status === 'REJECTED' && m.decisionReason && <p className="mt-1 text-sm text-bad">Reason: {m.decisionReason}</p>}
        {m.societyStatus === 'SUSPENDED' && <p className="mt-1 text-sm text-bad">This society is suspended on SocietyHub.</p>}
      </div>
      <StatusBadge status={m.status} />
      {m.status === 'PENDING' && (
        <Button variant="secondary" size="sm" onClick={onCancel} loading={cancelling}>
          Withdraw request
        </Button>
      )}
      {canOpen && (
        <Link to={`/s/${m.societyId}`} className="text-sm font-medium text-action hover:underline">
          Open
        </Link>
      )}
    </li>
  );
}

const codeSchema = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,12}$/, 'Codes look like GV2026') });
const joinSchema = z.object({
  category: z.enum(RESIDENT_CATEGORIES),
  unit: z.string().trim().max(40).optional(),
  message: z.string().trim().max(500).optional(),
});

function JoinSocietyPanel() {
  const qc = useQueryClient();
  const [code, setCode] = useState<string | null>(null);
  const codeForm = useForm<z.input<typeof codeSchema>, unknown, z.output<typeof codeSchema>>({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });
  const lookup = useQuery({
    queryKey: ['society-lookup', code],
    queryFn: async () => (await api.get<{ code: string; name: string; city: string; state: string }>('/societies/lookup', { params: { code } })).data,
    enabled: !!code,
    retry: false,
  });
  const joinForm = useForm<z.infer<typeof joinSchema>>({ resolver: zodResolver(joinSchema), defaultValues: { category: 'OWNER', unit: '', message: '' } });
  const join = useMutation({
    mutationFn: (v: z.infer<typeof joinSchema>) => api.post('/societies/join-requests', { code, ...v, unit: v.unit || undefined, message: v.message || undefined }),
    onSuccess: () => {
      toast.success('Request sent. You’ll get access once it’s approved.');
      setCode(null);
      codeForm.reset();
      joinForm.reset();
      void qc.invalidateQueries({ queryKey: ['my-societies'] });
    },
  });

  return (
    <Panel title="Join a society" padded>
      <form onSubmit={codeForm.handleSubmit((v) => setCode(v.code))} noValidate className="flex items-end gap-2">
        <Field label="Society code" hint="Your society office can tell you this." error={codeForm.formState.errors.code?.message} className="flex-1">
          {(p) => <Input {...p} placeholder="GV2026" autoCapitalize="characters" className="tabular uppercase" {...codeForm.register('code')} />}
        </Field>
        <Button type="submit" variant="secondary" icon={<Search className="size-4" />} loading={lookup.isFetching} className="mb-[1.625rem]">
          Find
        </Button>
      </form>

      {lookup.isError && <p role="alert" className="mt-3 text-sm text-bad">{errorMessage(lookup.error)}</p>}

      {lookup.data && (
        <form onSubmit={joinForm.handleSubmit((v) => join.mutate(v))} noValidate className="mt-5 flex flex-col gap-4 border-t border-line pt-5">
          <div>
            <p className="font-semibold">{lookup.data.name}</p>
            <p className="text-sm text-muted">
              {lookup.data.city}, {lookup.data.state}
            </p>
          </div>
          <Field label="You are joining as">
            {(p) => (
              <Select {...p} {...joinForm.register('category')}>
                {RESIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Flat or unit" optional hint="For example A-204. The approver checks this.">
            {(p) => <Input {...p} {...joinForm.register('unit')} />}
          </Field>
          <Field label="Note to the administrator" optional>
            {(p) => <Textarea {...p} rows={3} {...joinForm.register('message')} />}
          </Field>
          {join.isError && <p role="alert" className="text-sm text-bad">{errorMessage(join.error)}</p>}
          <Button type="submit" loading={join.isPending}>
            Request to join
          </Button>
        </form>
      )}
    </Panel>
  );
}
