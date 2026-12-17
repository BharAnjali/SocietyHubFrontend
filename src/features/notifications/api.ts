import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '../../services/api';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'EMERGENCY';
  societyId: string | null;
  readAt: string | null;
  createdAt: string;
}

export const useNotifications = (enabled: boolean) =>
  useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get<Page<AppNotification> & { unread: number }>('/me/notifications', { params: { limit: 15 } })).data,
    enabled,
    refetchInterval: 120_000, // safety net when the live connection is unavailable
  });
