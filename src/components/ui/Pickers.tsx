import { useMemo, useState } from 'react';
import { useAccess } from '../../contexts/AccessContext';
import { useFlats } from '../../features/flats/api';
import { useMembers } from '../../features/memberships/api';
import { Field, Input, Select } from './Field';

/**
 * Pick an active member of this society, or (when allowed) type the name of
 * someone who is not on SocietyHub. Members are searched on the server.
 */
export function PersonPicker({
  label, hint, userId, name, onChange, allowNameOnly = true,
}: {
  label: string;
  hint?: string;
  userId: string;
  name: string;
  onChange: (v: { userId: string; name: string }) => void;
  allowNameOnly?: boolean;
}) {
  const { societyId, can } = useAccess();
  const [q, setQ] = useState('');
  const canSearch = can('memberships.view');
  const members = useMembers(societyId, { status: 'ACTIVE', q: q || undefined, limit: 50 }, canSearch);
  const [mode, setMode] = useState<'member' | 'name'>(canSearch ? 'member' : 'name');
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      {canSearch && allowNameOnly && (
        <div role="radiogroup" className="flex gap-4 text-sm">
          {(['member', 'name'] as const).map((m) => (
            <label key={m} className="flex items-center gap-1.5">
              <input type="radio" checked={mode === m} onChange={() => (setMode(m), onChange({ userId: '', name: '' }))} className="accent-[var(--color-action)]" />
              {m === 'member' ? 'A member of this society' : 'Someone not on SocietyHub'}
            </label>
          ))}
        </div>
      )}
      {mode === 'member' && canSearch ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search members" />
          <Select value={userId} onChange={(e) => onChange({ userId: e.target.value, name: members.data?.items.find((m) => m.userId === e.target.value)?.fullName ?? '' })} aria-label={label}>
            <option value="">Choose a member</option>
            {members.data?.items.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.fullName} ({m.email})
              </option>
            ))}
          </Select>
        </div>
      ) : (
        <Input value={name} onChange={(e) => onChange({ userId: '', name: e.target.value })} placeholder="Full name" aria-label={`${label} name`} maxLength={120} />
      )}
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </fieldset>
  );
}

/** Pick a flat by number (server-side search over the flats the user may see). */
export function FlatPicker({ value, onChange, label = 'Flat', hint, initialQuery = '' }: { value: string; onChange: (id: string) => void; label?: string; hint?: string; initialQuery?: string }) {
  const { societyId } = useAccess();
  const [q, setQ] = useState(initialQuery);
  const flats = useFlats(societyId, { q: q || undefined, limit: 30 });
  const options = useMemo(() => flats.data?.items ?? [], [flats.data]);
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a flat number, e.g. A-2" aria-label="Search flats" />
          <Select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Choose a flat</option>
            {options.map((f) => (
              <option key={f.id} value={f.id}>
                {f.number}, {f.towerName}
              </option>
            ))}
          </Select>
        </div>
      )}
    </Field>
  );
}
