import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select } from '../../components/ui/Field';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { invalidateResidents } from './invalidate';
import {
  HOUSEHOLD_CATEGORIES, RESIDENT_CATEGORIES, RESIDENT_CATEGORY_LABEL, VISIBILITY_LABEL, type ContactVisibility, type FlatResidentCategory, type Resident,
} from '../flats/types';

const mobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => v === '' || /^\+?[1-9]\d{9,14}$/.test(v), 'Enter a number like +919876543210');

const schema = z.object({
  fullName: z.string().trim().min(2, 'Enter the name').max(120),
  category: z.enum(RESIDENT_CATEGORIES),
  relationship: z.string().trim().max(40).optional(),
  phone: mobile.optional(),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional(),
  dateOfBirth: z.string().optional(),
  occupation: z.string().trim().max(80).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: mobile.optional(),
  contactVisibility: z.enum(['PRIVATE', 'COMMITTEE', 'SOCIETY']),
  moveInDate: z.string().optional(),
});
type Form = z.output<typeof schema>;

const clean = (v: Form) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined));


/** Add a household member, or edit someone (contact details, visibility, category where allowed). */
export function ResidentDialog({ flatId, resident, onClose }: { flatId: string; resident?: Resident; onClose: () => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const wide = can(resident ? 'residents.edit' : 'residents.create', 'ALL');
  const categories = wide ? RESIDENT_CATEGORIES : HOUSEHOLD_CATEGORIES;
  const form = useForm<z.input<typeof schema>, unknown, Form>({
    resolver: zodResolver(schema),
    defaultValues: resident
      ? {
          fullName: resident.fullName, category: resident.category, relationship: resident.relationship ?? '', phone: resident.phone ?? '',
          email: resident.email ?? '', dateOfBirth: resident.dateOfBirth ?? '', occupation: resident.occupation ?? '',
          emergencyContactName: resident.emergencyContactName ?? '', emergencyContactPhone: resident.emergencyContactPhone ?? '',
          contactVisibility: resident.contactVisibility, moveInDate: resident.moveInDate ?? '',
        }
      : { fullName: '', category: 'OWNER_FAMILY', relationship: '', phone: '', email: '', contactVisibility: 'PRIVATE', moveInDate: '' },
  });
  const save = useMutation({
    mutationFn: (v: Form) =>
      resident ? api.patch(`/societies/${societyId}/residents/${resident.id}`, clean(v)) : api.post(`/societies/${societyId}/flats/${flatId}/residents`, clean(v)),
    onSuccess: (_, v) => {
      toast.success(resident ? 'Saved' : `Added ${v.fullName}`);
      invalidateResidents(qc, societyId, flatId);
      onClose();
    },
  });
  const e = form.formState.errors;
  const lockedCategory = !!resident && !wide && !HOUSEHOLD_CATEGORIES.includes(resident.category);
  return (
    <Dialog
      open
      onClose={onClose}
      title={resident ? `Edit ${resident.fullName}` : 'Add a household member'}
      description={!resident && !can('residents.approve') ? 'The society office verifies new entries.' : undefined}
      width="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={form.handleSubmit((v) => save.mutate(v))} loading={save.isPending}>{resident ? 'Save changes' : 'Add member'}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {save.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad sm:col-span-2">{errorMessage(save.error)}</p>}
        <Field label="Full name" error={e.fullName?.message} className="sm:col-span-2">
          {(p) => <Input {...p} autoFocus {...form.register('fullName')} />}
        </Field>
        <Field label="Lives here as">
          {(p) => (
            <Select {...p} disabled={lockedCategory} {...form.register('category')}>
              {(lockedCategory ? [resident!.category] : categories).map((c: FlatResidentCategory) => (
                <option key={c} value={c}>{RESIDENT_CATEGORY_LABEL[c]}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Relationship" optional hint="e.g. Son, Mother, Spouse">
          {(p) => <Input {...p} {...form.register('relationship')} />}
        </Field>
        <Field label="Mobile" optional error={e.phone?.message}>
          {(p) => <Input {...p} type="tel" {...form.register('phone')} />}
        </Field>
        <Field label="Email" optional error={e.email?.message}>
          {(p) => <Input {...p} type="email" {...form.register('email')} />}
        </Field>
        <Field label="Date of birth" optional>
          {(p) => <Input {...p} type="date" {...form.register('dateOfBirth')} />}
        </Field>
        <Field label="Moved in on" optional>
          {(p) => <Input {...p} type="date" {...form.register('moveInDate')} />}
        </Field>
        <Field label="Emergency contact" optional>
          {(p) => <Input {...p} {...form.register('emergencyContactName')} />}
        </Field>
        <Field label="Emergency contact’s mobile" optional error={e.emergencyContactPhone?.message}>
          {(p) => <Input {...p} type="tel" {...form.register('emergencyContactPhone')} />}
        </Field>
        <Field label="Who can see these contact details" className="sm:col-span-2">
          {(p) => (
            <Select {...p} {...form.register('contactVisibility')}>
              {(Object.keys(VISIBILITY_LABEL) as ContactVisibility[]).map((v) => (
                <option key={v} value={v}>{VISIBILITY_LABEL[v]}</option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  );
}
