import { Check, ChevronsUpDown, Gauge, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../../contexts/SessionContext';
import { useMySocieties } from '../../features/societies/api';

/**
 * The "brass plate" at the society gate: name and code of the society you are
 * in, doubling as the switcher between your societies.
 */
export function SocietyPlaque({ current }: { current: { id?: string; name: string; code?: string; caption?: string } }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { isPlatformUser } = useSession();
  const mine = useMySocieties();
  const active = (mine.data ?? []).filter((m) => m.status === 'ACTIVE');

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="group flex w-full items-center gap-3 rounded-[var(--radius-panel)] border border-white/15 bg-white/[0.06] px-3 py-2.5 text-left hover:bg-white/10"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold leading-tight">{current.name}</span>
          <span className="mt-0.5 block text-[0.8125rem] text-sky tabular">{current.code ?? current.caption}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-white/60 group-hover:text-white" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute inset-x-0 z-50 mt-2 rounded-[var(--radius-panel)] border border-line bg-panel py-1.5 text-ink shadow-[0_16px_40px_-16px_rgba(0,0,0,0.5)]">
          {active.length > 0 && <p className="px-3 pt-1 pb-1 text-[0.8125rem] text-muted">Your societies</p>}
          {active.map((m) => (
            <Link
              key={m.societyId}
              role="menuitem"
              to={`/s/${m.societyId}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-wash"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{m.societyName}</span>
                <span className="block text-[0.8125rem] text-muted tabular">{m.societyCode}</span>
              </span>
              {m.societyId === current.id && <Check className="size-4 text-action" aria-label="Current" />}
            </Link>
          ))}
          <div className="mt-1 border-t border-line pt-1">
            <Link role="menuitem" to="/societies" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-wash">
              <Plus className="size-4 text-muted" /> Join a society
            </Link>
            {isPlatformUser && (
              <Link role="menuitem" to="/platform" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-wash">
                <Gauge className="size-4 text-muted" /> Platform administration
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
