import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CircleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../contexts/SessionContext';
import { api } from '../../services/api';
import { timeAgo } from '../../utils/format';
import { useNotifications, type AppNotification } from './api';

export function NotificationBell() {
  const { user } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const list = useNotifications(!!user);
  const unread = list.data?.unread ?? 0;
  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/me/notifications/${id}/read`),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markAll = useMutation({
    mutationFn: () => api.post('/me/notifications/read-all'),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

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

  const openItem = (n: AppNotification) => {
    if (!n.readAt) markRead.mutate(n.id);
    setOpen(false);
    // Only in-app paths are followed; anything else is ignored.
    if (n.link?.startsWith('/')) navigate(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative rounded-full p-2 text-ink-soft hover:bg-wash"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-bad px-1 text-[0.6875rem] leading-5 font-semibold text-white tabular">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 z-40 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-[var(--radius-panel)] border border-line bg-panel shadow-[0_12px_32px_-12px_rgba(19,35,61,0.35)]">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p className="font-semibold">Notifications</p>
            {unread > 0 && (
              <button className="text-sm font-medium text-action hover:underline" onClick={() => markAll.mutate()}>
                Mark all as read
              </button>
            )}
          </div>
          <ul className="max-h-[60dvh] divide-y divide-line overflow-y-auto">
            {list.data?.items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">Nothing yet. Notices, votes and meetings show up here.</li>}
            {list.data?.items.map((n) => (
              <li key={n.id}>
                <button onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-page ${n.readAt ? '' : 'bg-action-soft/40'}`}>
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.readAt ? 'bg-transparent' : 'bg-action'}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-medium">
                      {(n.priority === 'EMERGENCY' || n.priority === 'HIGH') && <CircleAlert className="size-4 shrink-0 text-warn" aria-label="Important" />}
                      <span className="truncate">{n.title}</span>
                    </span>
                    {n.body && <span className="line-clamp-2 text-sm text-muted">{n.body}</span>}
                    <span className="text-[0.8125rem] text-faint">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
