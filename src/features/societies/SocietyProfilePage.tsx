import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Spinner } from '../../components/ui/States';
import { Can, useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import type { Society } from '../../services/types';
import { formatDate } from '../../utils/format';
import { useSocietyProfile } from './api';
import { societySchema, toSocietyBody, type SocietyForm } from './society-form';

export function SocietyFormFields({ form }: { form: ReturnType<typeof useForm<SocietyForm>> }) {
  const e = form.formState.errors;
  const r = form.register;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Society name" error={e.name?.message} className="sm:col-span-2">
        {(p) => <Input {...p} {...r('name')} />}
      </Field>
      <Field label="Address line 1" error={e.addressLine1?.message} className="sm:col-span-2">
        {(p) => <Input {...p} autoComplete="address-line1" {...r('addressLine1')} />}
      </Field>
      <Field label="Address line 2" optional className="sm:col-span-2">
        {(p) => <Input {...p} autoComplete="address-line2" {...r('addressLine2')} />}
      </Field>
      <Field label="City" error={e.city?.message}>
        {(p) => <Input {...p} {...r('city')} />}
      </Field>
      <Field label="State" error={e.state?.message}>
        {(p) => <Input {...p} {...r('state')} />}
      </Field>
      <Field label="PIN code" error={e.pinCode?.message}>
        {(p) => <Input {...p} inputMode="numeric" className="tabular" {...r('pinCode')} />}
      </Field>
      <Field label="Registration number" optional>
        {(p) => <Input {...p} {...r('registrationNumber')} />}
      </Field>
      <Field label="Registered on" optional>
        {(p) => <Input {...p} type="date" {...r('registrationDate')} />}
      </Field>
      <Field label="Office email" optional error={e.contactEmail?.message}>
        {(p) => <Input {...p} type="email" {...r('contactEmail')} />}
      </Field>
      <Field label="Office phone" optional error={e.contactPhone?.message}>
        {(p) => <Input {...p} type="tel" {...r('contactPhone')} />}
      </Field>
      <Field label="Facilities" optional hint="Separate with commas, e.g. Gym, Clubhouse, Pool" className="sm:col-span-2">
        {(p) => <Input {...p} {...r('facilities')} />}
      </Field>
      <Field label="About the society" optional className="sm:col-span-2">
        {(p) => <Textarea {...p} rows={3} {...r('description')} />}
      </Field>
    </div>
  );
}

const toForm = (s: Society): SocietyForm => ({
  name: s.name,
  addressLine1: s.addressLine1,
  addressLine2: s.addressLine2 ?? '',
  city: s.city,
  state: s.state,
  pinCode: s.pinCode,
  registrationNumber: s.registrationNumber ?? '',
  registrationDate: s.registrationDate ?? '',
  contactEmail: s.contactEmail ?? '',
  contactPhone: s.contactPhone ?? '',
  description: s.description ?? '',
  facilities: s.facilities.join(', '),
});

export function SocietyProfilePage() {
  const { societyId } = useAccess();
  const profile = useSocietyProfile(societyId);
  const [editing, setEditing] = useState(false);
  if (profile.isPending) return <Spinner />;
  if (profile.isError) return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />;
  const s = profile.data;
  const rows: [string, string][] = [
    ['Society code', s.code],
    ['Address', [s.addressLine1, s.addressLine2, `${s.city}, ${s.state} ${s.pinCode}`].filter(Boolean).join(', ')],
    ['Registration number', s.registrationNumber ?? '—'],
    ['Registered on', formatDate(s.registrationDate)],
    ['Office email', s.contactEmail ?? '—'],
    ['Office phone', s.contactPhone ?? '—'],
    ['Facilities', s.facilities.join(', ') || '—'],
    ['On SocietyHub since', formatDate(s.createdAt)],
  ];
  return (
    <>
      <PageHeader
        title={s.name}
        description={s.description ?? undefined}
        actions={
          <Can permission="society.edit">
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
              Edit profile
            </Button>
          </Can>
        }
      />
      <Panel>
        <dl className="divide-y divide-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[220px_1fr]">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className={k === 'Society code' ? 'tabular font-semibold' : ''}>{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      {editing && <EditSocietyDialog society={s} onClose={() => setEditing(false)} />}
    </>
  );
}

function EditSocietyDialog({ society, onClose }: { society: Society; onClose: () => void }) {
  const qc = useQueryClient();
  const form = useForm<SocietyForm>({ resolver: zodResolver(societySchema), defaultValues: toForm(society) });
  const save = useMutation({
    mutationFn: (v: SocietyForm) => api.patch(`/societies/${society.id}`, toSocietyBody(v)),
    onSuccess: () => {
      toast.success('Society profile saved');
      void qc.invalidateQueries({ queryKey: ['society', society.id] });
      void qc.invalidateQueries({ queryKey: ['my-societies'] });
      onClose();
    },
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit society profile"
      width="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={form.handleSubmit((v) => save.mutate(v))} loading={save.isPending}>
            Save profile
          </Button>
        </>
      }
    >
      {save.isError && <p role="alert" className="mb-4 rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(save.error)}</p>}
      <SocietyFormFields form={form} />
    </Dialog>
  );
}
