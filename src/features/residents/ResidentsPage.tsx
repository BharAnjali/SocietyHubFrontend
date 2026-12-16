import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Contact, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage, type Page } from '../../services/api';
import { formatDate } from '../../utils/format';
import { useTowers } from '../flats/api';
import { RESIDENT_CATEGORIES, RESIDENT_CATEGORY_LABEL, type Resident } from '../flats/types';
import { invalidateResidents } from './invalidate';

export function ResidentsPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const towers = useTowers(societyId);
  const [f, setF] = useState({ q: '', towerId: '', category: '', verification: '', includePast: false });
  const [page, setPage] = useState(1);
  const set = (patch: Partial<typeof f>) => (setF({ ...f, ...patch }), setPage(1));
  const list = useQuery({
    queryKey: ['residents', societyId, 'directory', f, page],
    queryFn: async () =>
      (await api.get<Page<Resident>>(`/societies/${societyId}/residents`, {
        params: { q: f.q || undefined, towerId: f.towerId || undefined, category: f.category || undefined, verification: f.verification || undefined, includePast: f.includePast || undefined, page, limit: 25 },
      })).data,
    placeholderData: (prev) => prev,
  });
  const verify = useMutation({
    mutationFn: (r: Resident) => api.post(`/societies/${societyId}/residents/${r.id}/verify`, { status: 'VERIFIED' }),
    onSuccess: (_, r) => {
      toast.success(`Verified ${r.fullName}`);
      invalidateResidents(qc, societyId, r.flatId);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <>
      <PageHeader title="Residents" description="Everyone living in the society, by flat. Contact details appear only where each resident allows it." />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Search name or flat" label="Search residents" />
          <Select value={f.towerId} onChange={(e) => set({ towerId: e.target.value })} className="h-9 max-w-40 text-sm" aria-label="Tower">
            <option value="">All towers</option>
            {towers.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
          <Select value={f.category} onChange={(e) => set({ category: e.target.value })} className="h-9 max-w-44 text-sm" aria-label="Category">
            <option value="">Everyone</option>
            {RESIDENT_CATEGORIES.map((c) => <option key={c} value={c}>{RESIDENT_CATEGORY_LABEL[c]}</option>)}
          </Select>
          <Select value={f.verification} onChange={(e) => set({ verification: e.target.value })} className="h-9 max-w-44 text-sm" aria-label="Verification">
            <option value="">Any verification</option>
            <option value="PENDING">Awaiting verification</option>
            <option value="VERIFIED">Verified</option>
          </Select>
          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={f.includePast} onChange={(e) => set({ includePast: e.target.checked })} className="size-4 accent-[var(--color-action)]" />
            Include people who moved out
          </label>
        </div>
        <DataTable<Resident>
          caption="Residents"
          rows={list.data?.items}
          rowKey={(r) => r.id}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={(r) => navigate(`/s/${societyId}/flats/${r.flatId}`)}
          empty={{ icon: Contact, title: f.q ? 'No one matches that search' : 'No residents recorded yet', body: 'Residents are added from each flat’s page.' }}
          columns={[
            {
              key: 'name',
              header: 'Name',
              cell: (r) => (
                <div>
                  <p className="font-medium">{r.fullName}</p>
                  <p className="text-sm text-muted">
                    {RESIDENT_CATEGORY_LABEL[r.category]}
                    {r.relationship && `, ${r.relationship.toLowerCase()}`}
                  </p>
                </div>
              ),
            },
            { key: 'flat', header: 'Flat', cell: (r) => <span className="font-medium tabular">{r.flatNumber}</span> },
            {
              key: 'contact',
              header: 'Contact',
              wide: true,
              cell: (r) =>
                r.contactHidden ? (
                  <span className="inline-flex items-center gap-1.5 text-sm text-faint"><EyeOff className="size-3.5" aria-hidden /> Private</span>
                ) : (
                  <span className="text-sm">{r.phone ?? r.email ?? '—'}</span>
                ),
            },
            {
              key: 'status',
              header: 'Status',
              cell: (r) =>
                r.moveOutDate ? (
                  <Badge>Moved out {formatDate(r.moveOutDate)}</Badge>
                ) : r.verificationStatus === 'VERIFIED' ? (
                  <Badge tone="good" icon={BadgeCheck}>Verified</Badge>
                ) : can('residents.approve') ? (
                  <Button size="sm" variant="secondary" onClick={(e) => (e.stopPropagation(), verify.mutate(r))} loading={verify.isPending && verify.variables?.id === r.id}>
                    Verify
                  </Button>
                ) : (
                  <Badge tone="warn">Awaiting verification</Badge>
                ),
            },
          ]}
        />
        {list.data && <Pagination page={page} limit={25} total={list.data.total} onPage={setPage} />}
      </Panel>
    </>
  );
}
