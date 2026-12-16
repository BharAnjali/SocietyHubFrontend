import { clsx } from 'clsx';
import { Lock, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchBox } from '../../components/ui/DataTable';
import type { Catalogue, DataScope, PermissionDef } from '../../services/types';
import { SCOPE_LABEL, type Selection } from './api';

interface Props {
  catalogue: Catalogue;
  level: 'SOCIETY' | 'PLATFORM';
  value: Selection;
  onChange: (next: Selection) => void;
  readOnly?: boolean;
  /** Whether the editor may grant this permission at this scope (permission ceiling). */
  allowed: (key: string, scope: DataScope) => boolean;
}

/**
 * Module-by-module permission editor. Ticking a permission picks the widest
 * scope you are allowed to grant; scope chips narrow it. Locked rows are
 * permissions you do not hold yourself, which the API would refuse anyway.
 */
export function PermissionMatrix({ catalogue, level, value, onChange, readOnly, allowed }: Props) {
  const [q, setQ] = useState('');
  const modules = useMemo(() => {
    const needle = q.toLowerCase();
    return catalogue.modules
      .filter((m) => m.level === level)
      .map((m) => ({
        ...m,
        permissions: catalogue.permissions.filter(
          (p) => p.module === m.key && (!needle || p.key.includes(needle) || p.description.toLowerCase().includes(needle) || m.name.toLowerCase().includes(needle)),
        ),
      }))
      .filter((m) => m.permissions.length > 0);
  }, [catalogue, level, q]);

  const scopesFor = (p: PermissionDef): DataScope[] => (p.scopes.length ? p.scopes : ['NONE']);
  const grantable = (p: PermissionDef) => scopesFor(p).filter((s) => allowed(p.key, s));

  const update = (fn: (draft: Selection) => void) => {
    const next: Selection = new Map([...value].map(([k, v]) => [k, new Set(v)]));
    fn(next);
    onChange(next);
  };

  const toggle = (p: PermissionDef, on: boolean) =>
    update((d) => {
      if (!on) return void d.delete(p.key);
      const g = grantable(p);
      if (g.length) d.set(p.key, new Set([g[0]!]));
    });

  const toggleScope = (p: PermissionDef, s: DataScope) =>
    update((d) => {
      const cur = new Set(d.get(p.key) ?? []);
      if (s === 'ALL') {
        d.set(p.key, new Set<DataScope>(['ALL']));
        return;
      }
      cur.delete('ALL');
      if (cur.has(s)) cur.delete(s);
      else cur.add(s);
      if (cur.size) d.set(p.key, cur);
      else d.delete(p.key);
    });

  const setModule = (perms: PermissionDef[], on: boolean) =>
    update((d) => {
      for (const p of perms) {
        if (!on) d.delete(p.key);
        else if (!d.has(p.key) && grantable(p).length) d.set(p.key, new Set([grantable(p)[0]!]));
      }
    });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search permissions" label="Search permissions" />
        <p className="text-sm text-muted tabular">{value.size} permission{value.size === 1 ? '' : 's'} selected</p>
      </div>
      {modules.length === 0 && <p className="px-4 py-10 text-center text-muted">No permission matches “{q}”.</p>}
      {modules.map((m) => {
        const selected = m.permissions.filter((p) => value.has(p.key)).length;
        return (
          <fieldset key={m.key} className="border-b border-line last:border-0">
            <legend className="sr-only">{m.name}</legend>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-page/70 px-4 py-2.5">
              <p className="font-semibold">
                {m.name} <span className="ml-1 text-sm font-normal text-muted tabular">{selected} of {m.permissions.length}</span>
              </p>
              {!readOnly && (
                <div className="flex gap-3 text-sm">
                  <button type="button" className="font-medium text-action hover:underline" onClick={() => setModule(m.permissions, true)}>
                    Select all
                  </button>
                  <button type="button" className="font-medium text-muted hover:text-ink hover:underline" onClick={() => setModule(m.permissions, false)}>
                    Clear
                  </button>
                </div>
              )}
            </div>
            <ul>
              {m.permissions.map((p) => {
                const held = value.get(p.key);
                const locked = grantable(p).length === 0 && !held;
                const id = `perm-${p.key}`;
                return (
                  <li key={p.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <input
                        id={id}
                        type="checkbox"
                        checked={!!held}
                        disabled={readOnly || locked}
                        onChange={(e) => toggle(p, e.target.checked)}
                        className="mt-1 size-4 shrink-0 accent-[var(--color-action)]"
                      />
                      <label htmlFor={id} className={clsx('min-w-0', locked && 'text-muted')}>
                        <span className="block">{p.description}</span>
                        <span className="flex items-center gap-2 text-[0.8125rem] text-faint">
                          {p.key}
                          {p.sensitive && (
                            <span className="inline-flex items-center gap-1 text-warn">
                              <ShieldAlert className="size-3.5" aria-hidden /> Sensitive
                            </span>
                          )}
                          {locked && (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="size-3.5" aria-hidden /> You don’t hold this
                            </span>
                          )}
                        </span>
                      </label>
                    </div>
                    {p.scopes.length > 0 && held && (
                      <div role="group" aria-label={`Records covered by ${p.key}`} className="flex flex-wrap gap-1.5 pl-7 sm:pl-0">
                        {p.scopes.map((s) => {
                          const on = held.has(s) || (s !== 'ALL' && held.has('ALL'));
                          const can = allowed(p.key, s);
                          return (
                            <button
                              key={s}
                              type="button"
                              aria-pressed={held.has(s)}
                              disabled={readOnly || !can}
                              onClick={() => toggleScope(p, s)}
                              className={clsx(
                                'rounded-full border px-2.5 py-0.5 text-[0.8125rem] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                                held.has(s) ? 'border-action bg-action text-white' : on ? 'border-action/40 bg-action-soft text-action' : 'border-line-strong text-ink-soft hover:border-action',
                              )}
                            >
                              {SCOPE_LABEL[s as keyof typeof SCOPE_LABEL]}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}
