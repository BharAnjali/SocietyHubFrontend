import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '../../services/api';
import type { MembershipStatus, ResidentCategory, RoleSummary } from '../../services/types';

export interface MemberRow {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  status: MembershipStatus;
  source: string;
  category: ResidentCategory | null;
  unit: string | null;
  message: string | null;
  decisionReason: string | null;
  createdAt: string;
  joinedAt: string | null;
  roles: string[];
}

export const useMembers = (societyId: string, params: { status?: string; q?: string; page?: number; limit?: number }, enabled = true) =>
  useQuery({
    queryKey: ['members', societyId, params],
    queryFn: async () => (await api.get<Page<MemberRow>>(`/societies/${societyId}/memberships`, { params })).data,
    enabled,
    placeholderData: (prev) => prev,
  });

export const useRoles = (societyId: string, enabled = true) =>
  useQuery({
    queryKey: ['roles', societyId],
    queryFn: async () => (await api.get<RoleSummary[]>(`/societies/${societyId}/roles`)).data,
    enabled,
  });
