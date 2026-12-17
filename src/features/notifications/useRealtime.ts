import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import type { AppNotification } from './api';

/**
 * One Socket.IO connection per signed-in session (same-origin, session cookie).
 * Where WebSockets are unavailable (e.g. behind some proxies) Socket.IO falls
 * back to HTTP long-polling. Payloads are short; details are fetched over REST.
 */
const POLLING_ONLY = import.meta.env.PROD && import.meta.env.VITE_SOCKET_WEBSOCKET !== 'true';

export function useRealtime(userId: string | undefined) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const socket = io({
      path: '/socket.io',
      withCredentials: true,
      reconnectionDelayMax: 30_000,
      // Vercel's rewrite cannot carry WebSockets, so hosted builds use long-polling
      // through the same origin. Local Docker (nginx) sets VITE_SOCKET_WEBSOCKET=true.
      ...(POLLING_ONLY && { transports: ['polling'] }),
    });
    socket.on('notification', (n: AppNotification) => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      const show = n.priority === 'EMERGENCY' || n.priority === 'HIGH' ? toast.warning : toast;
      show(n.title, { description: n.body ?? undefined });
      // Lists that may have changed because of this event.
      if (n.type.startsWith('ANNOUNCEMENT')) void qc.invalidateQueries({ queryKey: ['announcements'] });
      if (n.type.startsWith('ELECTION')) void qc.invalidateQueries({ queryKey: ['elections'] });
      if (n.type.startsWith('MEETING') || n.type.startsWith('ACTION')) void qc.invalidateQueries({ queryKey: ['meetings'] });
      if (n.type.startsWith('COMPLAINT')) void qc.invalidateQueries({ queryKey: ['complaints'] });
      if (n.type.startsWith('VISITOR')) void qc.invalidateQueries({ queryKey: ['visitors'] });
      if (n.type.startsWith('PROVIDER')) void qc.invalidateQueries({ queryKey: ['services'] });
      if (n.type.startsWith('STAFF')) void qc.invalidateQueries({ queryKey: ['staff'] });
      if (n.type.startsWith('AMENITY')) void qc.invalidateQueries({ queryKey: ['amenities'] });
      if (n.type.startsWith('EMERGENCY')) void qc.invalidateQueries({ queryKey: ['emergency'] });
      if (n.type.startsWith('LOST_FOUND')) void qc.invalidateQueries({ queryKey: ['lostfound'] });
    });
    socket.on('access.changed', () => void qc.invalidateQueries({ queryKey: ['access'] }));
    return () => {
      socket.close();
    };
  }, [userId, qc]);
}
