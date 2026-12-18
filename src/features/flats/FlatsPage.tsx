import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { PageHeader, Panel, Tabs } from '../../components/ui/Layout';
import { EmptyState, Spinner } from '../../components/ui/States';
import { Can, useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { useFlats, useTowers } from './api';
import { FLAT_TYPES, OCCUPANCY, OCCUPANCY_LABEL, OCCUPANCY_TONE, type FlatRow, type Tower } from './types';

export function FlatsPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const wide = can('flats.view', 'ALL');
  const towers = useTowers(societyId);
  const [tower, setTower] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<'tower' | 'bulk' | null>(null);
  const flats = useFlats(societyId, { towerId: tower || undefined, status: status || undefined, q: q || undefined, page, limit: 25 });

  // Households with a single flat go straight to it.
  if (!wide && flats.data && flats.data.total === 1 && !q) return <Navigate to={flats.data.items[0]!.id} replace />;
  if (towers.isPending) return <Spinner />;

  const totals = (towers.data ?? []).reduce((a, t) => ({ flats: a.flats + t.flatCount, occupied: a.occupied + t.occupiedCount }), { flats: 0, occupied: 0 });

  return (
    <>
      <PageHeader
        title={wide ? 'Flats' : 'My home'}
        description={
          wide
            ? `${towers.data?.length ?? 0} towers, ${totals.flats} flats, ${totals.occupied} occupied.`
            : 'The flats you own, rent or live in.'
        }
        actions={
          <Can permission="flats.create">
            {(towers.data?.length ?? 0) > 0 && (
              <Button variant="secondary" onClick={() => setDialog('bulk')}>
                Add flats to a tower
              </Button>
            )}
            <Button icon={<Plus className="size-4" />} onClick={() => setDialog('tower')}>
              Add tower
            </Button>
          </Can>
        }
      />

      {wide && towers.data?.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Building2}
            title="No towers yet"
            action={can('flats.create') && <Button onClick={() => setDialog('tower')}>Add the first tower</Button>}
          >
            Add each tower or block with its floors. SocietyHub numbers the flats for you, e.g. A-101 to A-804.
          </EmptyState>
        </Panel>
      ) : (
        <Panel>
          {wide && (
            <Tabs
              label="Towers"
              value={tower}
              onChange={(v) => (setTower(v), setPage(1))}
              tabs={[{ value: '', label: 'All towers' }, ...(towers.data ?? []).map((t) => ({ value: t.id, label: t.name, count: t.flatCount }))]}
            />
          )}
          <div className="flex flex-wrap items-center gap-3 px-4 py-3">
            <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Find a flat, e.g. B-305" label="Search flats" />
            {wide && (
              <label className="flex items-center gap-2 text-sm text-muted">
                Occupancy
                <Select value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="h-9 max-w-48 text-sm">
                  <option value="">Any</option>
                  {OCCUPANCY.map((o) => (
                    <option key={o} value={o}>
                      {OCCUPANCY_LABEL[o]}
                    </option>
                  ))}
                </Select>
              </label>
            )}
          </div>
          <DataTable<FlatRow>
            caption="Flats"
            rows={flats.data?.items}
            rowKey={(f) => f.id}
            loading={flats.isPending}
            error={flats.error}
            onRetry={() => void flats.refetch()}
            onRowClick={(f) => navigate(f.id)}
            empty={{ icon: Building2, title: q || status ? 'No flat matches' : wide ? 'No flats in this tower yet' : 'You’re not linked to a flat yet', body: wide ? undefined : 'Ask the society office to add you to your flat.' }}
            columns={[
              { key: 'number', header: 'Flat', cell: (f) => <span className="font-semibold tabular">{f.number}</span> },
              { key: 'where', header: 'Where', wide: true, cell: (f) => <span className="text-sm">{f.towerName}, {f.floorLabel.toLowerCase()}</span> },
              { key: 'type', header: 'Type', wide: true, cell: (f) => <span className="text-sm tabular">{f.flatType}{f.areaSqft ? `, ${f.areaSqft} sq ft` : ''}</span> },
              {
                key: 'people',
                header: 'Owner / tenant',
                cell: (f) => (
                  <span className="text-sm">
                    {f.owners ?? <span className="text-muted">No owner recorded</span>}
                    {f.tenant && <span className="block text-muted">Rented to {f.tenant}</span>}
                  </span>
                ),
              },
              { key: 'residents', header: 'Residents', wide: true, className: 'tabular', cell: (f) => f.residentCount },
              { key: 'status', header: 'Occupancy', cell: (f) => <Badge tone={OCCUPANCY_TONE[f.occupancyStatus]}>{OCCUPANCY_LABEL[f.occupancyStatus]}</Badge> },
            ]}
          />
          {flats.data && <Pagination page={page} limit={25} total={flats.data.total} onPage={setPage} />}
        </Panel>
      )}
      {dialog === 'tower' && <AddTowerDialog onClose={() => setDialog(null)} />}
      {dialog === 'bulk' && towers.data && <BulkDialog towers={towers.data} onClose={() => setDialog(null)} />}
    </>
  );
}

const bulkFields = {
  floorFrom: z.coerce.number().int().min(0, 'Ground floor is 0').max(150),
  floorTo: z.coerce.number().int().min(0).max(150),
  flatsPerFloor: z.coerce.number().int().min(1, 'At least 1').max(30, 'At most 30'),
  flatType: z.enum(FLAT_TYPES),
  areaSqft: z.union([z.literal(''), z.coerce.number().int().min(50).max(100000)]).optional(),
};
const towerSchema = z
  .object({ name: z.string().trim().min(2, 'Enter a name').max(60), code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,8}$/, '1–8 letters or digits'), ...bulkFields })
  .refine((v) => v.floorTo >= v.floorFrom, { path: ['floorTo'], message: 'Must be at or above the first floor' });

function useInvalidateProperty() {
  const qc = useQueryClient();
  const { societyId } = useAccess();
  return () => {
    void qc.invalidateQueries({ queryKey: ['towers', societyId] });
    void qc.invalidateQueries({ queryKey: ['flats', societyId] });
    void qc.invalidateQueries({ queryKey: ['property-summary', societyId] });
  };
}

function preview(code: string, from: number, to: number, per: number) {
  if (!code || Number.isNaN(from) || Number.isNaN(to) || to < from || !per) return null;
  const n = (f: number, p: number) => `${code}-${String(f * 100 + p).padStart(3, '0')}`;
  return { first: n(from, 1), last: n(to, per), count: (to - from + 1) * per };
}

function BulkFields({ form }: { form: ReturnType<typeof useForm<z.input<typeof towerSchema>, unknown, z.output<typeof towerSchema>>> }) {
  const e = form.formState.errors;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="First floor" hint="0 is the ground floor" error={e.floorFrom?.message}>
        {(p) => <Input {...p} type="number" min={0} {...form.register('floorFrom')} />}
      </Field>
      <Field label="Last floor" error={e.floorTo?.message}>
        {(p) => <Input {...p} type="number" min={0} {...form.register('floorTo')} />}
      </Field>
      <Field label="Flats per floor" error={e.flatsPerFloor?.message}>
        {(p) => <Input {...p} type="number" min={1} max={30} {...form.register('flatsPerFloor')} />}
      </Field>
      <Field label="Flat type">
        {(p) => (
          <Select {...p} {...form.register('flatType')}>
            {FLAT_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Area (sq ft)" optional error={e.areaSqft?.message as string | undefined}>
        {(p) => <Input {...p} type="number" min={50} {...form.register('areaSqft')} />}
      </Field>
    </div>
  );
}

function AddTowerDialog({ onClose }: { onClose: () => void }) {
  const { societyId } = useAccess();
  const invalidate = useInvalidateProperty();
  const form = useForm<z.input<typeof towerSchema>, unknown, z.output<typeof towerSchema>>({
    resolver: zodResolver(towerSchema),
    defaultValues: { name: '', code: '', floorFrom: 1, floorTo: 4, flatsPerFloor: 4, flatType: '2BHK', areaSqft: '' },
  });
  const v = useWatch({ control: form.control });
  const p = preview(String(v.code ?? '').toUpperCase(), Number(v.floorFrom), Number(v.floorTo), Number(v.flatsPerFloor));
  const create = useMutation({
    mutationFn: async (x: z.output<typeof towerSchema>) =>
      (
        await api.post<{ created: number }>(`/societies/${societyId}/towers`, {
          name: x.name, code: x.code,
          flats: { floorFrom: x.floorFrom, floorTo: x.floorTo, flatsPerFloor: x.flatsPerFloor, flatType: x.flatType, areaSqft: x.areaSqft || undefined },
        })
      ).data,
    onSuccess: (r, x) => {
      toast.success(`Added ${x.name} with ${r.created} flats`);
      invalidate();
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Add a tower"
      description="Flats are numbered from the tower code, floor and position: A-101, A-102, … A-204."
      width="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={form.handleSubmit((x) => create.mutate(x))} loading={create.isPending}>
            {p ? `Add tower and ${p.count} flats` : 'Add tower'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {create.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(create.error)}</p>}
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Tower name" error={form.formState.errors.name?.message}>
            {(f) => <Input {...f} placeholder="Tower A" autoFocus {...form.register('name')} />}
          </Field>
          <Field label="Code" hint="Starts every flat number" error={form.formState.errors.code?.message}>
            {(f) => <Input {...f} placeholder="A" className="uppercase" {...form.register('code')} />}
          </Field>
        </div>
        <BulkFields form={form} />
        {p && (
          <p className="rounded-[var(--radius-control)] bg-page px-3 py-2.5 text-sm text-ink-soft">
            Creates <strong className="tabular">{p.count}</strong> flats, from <strong className="tabular">{p.first}</strong> to <strong className="tabular">{p.last}</strong>.
          </p>
        )}
      </div>
    </Dialog>
  );
}

function BulkDialog({ towers, onClose }: { towers: Tower[]; onClose: () => void }) {
  const { societyId } = useAccess();
  const invalidate = useInvalidateProperty();
  const [towerId, setTowerId] = useState(towers[0]!.id);
  const tower = towers.find((t) => t.id === towerId)!;
  const form = useForm<z.input<typeof towerSchema>, unknown, z.output<typeof towerSchema>>({
    resolver: zodResolver(towerSchema),
    defaultValues: { name: tower.name, code: tower.code, floorFrom: 0, floorTo: 0, flatsPerFloor: 4, flatType: '2BHK', areaSqft: '' },
  });
  const v = useWatch({ control: form.control });
  const p = preview(tower.code, Number(v.floorFrom), Number(v.floorTo), Number(v.flatsPerFloor));
  const bulk = useMutation({
    mutationFn: async (x: z.output<typeof towerSchema>) =>
      (await api.post<{ created: number; skipped: number }>(`/societies/${societyId}/towers/${towerId}/flats/bulk`, {
        floorFrom: x.floorFrom, floorTo: x.floorTo, flatsPerFloor: x.flatsPerFloor, flatType: x.flatType, areaSqft: x.areaSqft || undefined,
      })).data,
    onSuccess: (r) => {
      toast.success(r.skipped ? `Added ${r.created} flats; ${r.skipped} already existed` : `Added ${r.created} flats`);
      invalidate();
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Add flats to a tower"
      description="Flats that already exist are left as they are."
      width="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={form.handleSubmit((x) => bulk.mutate(x))} loading={bulk.isPending}>{p ? `Add up to ${p.count} flats` : 'Add flats'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {bulk.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(bulk.error)}</p>}
        <Field label="Tower">
          {(f) => (
            <Select {...f} value={towerId} onChange={(e) => (setTowerId(e.target.value), form.setValue('code', towers.find((t) => t.id === e.target.value)!.code))}>
              {towers.map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
              ))}
            </Select>
          )}
        </Field>
        <BulkFields form={form} />
        {p && <p className="rounded-[var(--radius-control)] bg-page px-3 py-2.5 text-sm text-ink-soft">Flats <strong className="tabular">{p.first}</strong> to <strong className="tabular">{p.last}</strong>.</p>}
      </div>
    </Dialog>
  );
}
