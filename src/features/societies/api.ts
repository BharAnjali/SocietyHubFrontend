import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import type { MyMembership, Society } from '../../services/types';

export const useMySocieties = () =>
  useQuery({ queryKey: ['my-societies'], queryFn: async () => (await api.get<MyMembership[]>('/me/societies')).data });

export const useSocietyProfile = (societyId: string) =>
  useQuery({ queryKey: ['society', societyId], queryFn: async () => (await api.get<Society>(`/societies/${societyId}`)).data });

export const LAST_SOCIETY_KEY = 'societyhub:lastSociety';
