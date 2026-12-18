import { clsx } from 'clsx';
import { CircleCheck, CircleDashed, CircleMinus, CirclePause, CircleX, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type Tone = 'neutral' | 'info' | 'good' | 'warn' | 'bad';

const TONES: Record<Tone, string> = {
  neutral: 'bg-wash text-ink-soft',
  info: 'bg-action-soft text-action',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
};

export function Badge({ tone = 'neutral', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.8125rem] font-medium whitespace-nowrap', TONES[tone], className)}>
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  );
}

/** Status words always come with a distinct glyph, so they never rely on colour alone. */
const STATUS: Record<string, { tone: Tone; icon: LucideIcon; label: string }> = {
  ACTIVE: { tone: 'good', icon: CircleCheck, label: 'Active' },
  PENDING: { tone: 'warn', icon: CircleDashed, label: 'Pending' },
  REJECTED: { tone: 'bad', icon: CircleX, label: 'Rejected' },
  SUSPENDED: { tone: 'bad', icon: CirclePause, label: 'Suspended' },
  LEFT: { tone: 'neutral', icon: CircleMinus, label: 'Left' },
  DISABLED: { tone: 'bad', icon: CirclePause, label: 'Disabled' },
  INACTIVE: { tone: 'neutral', icon: CirclePause, label: 'Inactive' },
  ACCEPTED: { tone: 'good', icon: CircleCheck, label: 'Accepted' },
  EXPIRED: { tone: 'neutral', icon: CircleMinus, label: 'Expired' },
  REVOKED: { tone: 'neutral', icon: CircleX, label: 'Revoked' },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { tone: 'neutral' as Tone, icon: CircleDashed, label: status };
  return (
    <Badge tone={s.tone} icon={s.icon}>
      {s.label}
    </Badge>
  );
}
