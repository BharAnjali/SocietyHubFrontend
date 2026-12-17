import { clsx } from 'clsx';
import { LogOut, Menu, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Avatar } from '../components/ui/Layout';
import { useSession } from '../contexts/SessionContext';
import type { NavGroup } from '../features/navigation';
import { NotificationBell } from '../features/notifications/NotificationBell';

interface AppShellProps {
  plaque: ReactNode;
  groups: NavGroup[];
  /** Base path prepended to relative nav paths. */
  base?: string;
  banner?: ReactNode;
  children: ReactNode;
}

export function AppShell({ plaque, groups, base = '', banner, children }: AppShellProps) {
  const [open, setOpen] = useState(false);

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col bg-ink text-white">
      <div className="p-3">{plaque}</div>
      <div className="flex-1 overflow-y-auto px-3 pb-6">
        {groups.map((g, i) => (
          <div key={g.label ?? i} className="mt-4 first:mt-1">
            {g.label && <p className="px-3 pb-1.5 text-[0.8125rem] text-white/55">{g.label}</p>}
            <ul className="flex flex-col gap-0.5">
              {g.items.map((item) => {
                const to = item.to.startsWith('/') ? item.to : `${base}${item.to ? `/${item.to}` : ''}`;
                return (
                  <li key={item.label}>
                    <NavLink
                      to={to}
                      end={item.end}
                      onClick={() => setOpen(false)}
                      className={({ isActive }) =>
                        clsx(
                          'flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-[0.9375rem] transition-colors',
                          isActive ? 'bg-white/12 font-medium text-white' : 'text-white/75 hover:bg-white/6 hover:text-white',
                        )
                      }
                    >
                      <item.icon className="size-[1.125rem] shrink-0" aria-hidden />
                      {item.label}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-ink/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-72 max-w-[85vw]">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {banner}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-panel/95 px-4 backdrop-blur sm:px-6">
          <button className="-ml-1 rounded p-1.5 text-ink-soft hover:bg-wash lg:hidden" onClick={() => setOpen((v) => !v)} aria-label="Open menu" aria-expanded={open}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <div className="flex-1" />
          <NotificationBell />
          <ProfileMenu />
        </header>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

function ProfileMenu() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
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
  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} className="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 hover:bg-wash">
        <Avatar name={user.fullName} size="sm" />
        <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{user.fullName}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-60 rounded-[var(--radius-panel)] border border-line bg-panel py-1.5 shadow-[0_12px_32px_-12px_rgba(19,35,61,0.35)]">
          <div className="border-b border-line px-4 pt-1.5 pb-2.5">
            <p className="truncate font-medium">{user.fullName}</p>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
          <Link role="menuitem" to="/account" className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-wash" onClick={() => setOpen(false)}>
            <UserRound className="size-4 text-muted" /> Account settings
          </Link>
          <button
            role="menuitem"
            className="flex w-full items-center gap-2.5 px-4 py-2 text-sm hover:bg-wash"
            onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}
          >
            <LogOut className="size-4 text-muted" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
