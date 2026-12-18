import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '../../services/api';

export const CATEGORIES = { WATER: 'Water', ELECTRICITY: 'Electricity', MEETING: 'Meeting', FESTIVAL: 'Festival', MAINTENANCE: 'Maintenance', ELECTION: 'Election', EMERGENCY: 'Emergency', GENERAL: 'General' } as const;
export type Category = keyof typeof CATEGORIES;

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: Category;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'EMERGENCY';
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string | null;
  expiresAt: string | null;
  recipientCount: number | null;
  createdAt: string;
  authorName: string;
  targets?: { type: string; id: string | null; label: string | null }[];
}

export const useAnnouncements = (societyId: string, status?: string, limit = 20) =>
  useQuery({
    queryKey: ['announcements', societyId, status, limit],
    queryFn: async () => (await api.get<Page<Announcement>>(`/societies/${societyId}/announcements`, { params: { status, limit } })).data,
  });
