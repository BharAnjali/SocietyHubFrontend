import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '../../services/api';
import type { DocumentRow, FlatDetail, FlatRow, Resident, Tower } from './types';

export const useTowers = (societyId: string) =>
  useQuery({ queryKey: ['towers', societyId], queryFn: async () => (await api.get<Tower[]>(`/societies/${societyId}/towers`)).data });

export const useFlats = (societyId: string, params: Record<string, unknown>, enabled = true) =>
  useQuery({
    queryKey: ['flats', societyId, params],
    queryFn: async () => (await api.get<Page<FlatRow>>(`/societies/${societyId}/flats`, { params })).data,
    placeholderData: (prev) => prev,
    enabled,
  });

export const useFlat = (societyId: string, flatId: string) =>
  useQuery({ queryKey: ['flat', societyId, flatId], queryFn: async () => (await api.get<FlatDetail>(`/societies/${societyId}/flats/${flatId}`)).data });

export const useFlatResidents = (societyId: string, flatId: string, enabled = true) =>
  useQuery({
    queryKey: ['residents', societyId, 'flat', flatId],
    queryFn: async () => (await api.get<Resident[]>(`/societies/${societyId}/flats/${flatId}/residents`)).data,
    enabled,
  });

export const useDocuments = (societyId: string, params: Record<string, unknown>, enabled = true) =>
  useQuery({
    queryKey: ['documents', societyId, params],
    queryFn: async () => (await api.get<Page<DocumentRow>>(`/societies/${societyId}/documents`, { params })).data,
    placeholderData: (prev) => prev,
    enabled,
  });

export const usePropertySummary = (societyId: string, enabled = true) =>
  useQuery({
    queryKey: ['property-summary', societyId],
    queryFn: async () =>
      (
        await api.get<{
          towers: number;
          flats: { total: number; ownerOccupied: number; rented: number; vacant: number; underRenovation: number; other: number };
          residents: { residents: number; pendingVerification: number };
        }>(`/societies/${societyId}/property-summary`)
      ).data,
    enabled,
  });

export const downloadUrl = (societyId: string, documentId: string, versionId?: string) =>
  `/api/v1/societies/${societyId}/documents/${documentId}/download${versionId ? `?versionId=${versionId}` : ''}`;

export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
