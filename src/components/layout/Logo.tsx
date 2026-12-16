/** Three tower bars: a housing society at a glance. */
export function LogoMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#1D4ED8" />
      <rect x="7" y="13" width="5" height="12" rx="1" fill="#8FB0FF" />
      <rect x="13.5" y="7" width="5" height="18" rx="1" fill="#FFFFFF" />
      <rect x="20" y="10" width="5" height="15" rx="1" fill="#8FB0FF" />
    </svg>
  );
}

export function Wordmark({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  return (
    <span className={`flex items-center gap-2 text-[1.0625rem] font-semibold tracking-tight ${tone === 'light' ? 'text-white' : 'text-ink'}`}>
      <LogoMark />
      SocietyHub
    </span>
  );
}
