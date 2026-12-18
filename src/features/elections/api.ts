import { useQuery } from '@tanstack/react-query';
import type { Tone } from '../../components/ui/Badge';
import { api } from '../../services/api';

export type ElectionStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'CLOSED' | 'RESULTS_PUBLISHED' | 'ARCHIVED';
export const STATUS: Record<ElectionStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SCHEDULED: { label: 'Scheduled', tone: 'info' },
  ACTIVE: { label: 'Voting open', tone: 'good' },
  CLOSED: { label: 'Voting closed', tone: 'warn' },
  RESULTS_PUBLISHED: { label: 'Results out', tone: 'info' },
  ARCHIVED: { label: 'Archived', tone: 'neutral' },
};
export const UNIT_LABEL = { FLAT: 'One vote per flat', PERSON: 'One vote per person' };
export const GROUP_LABEL = { OWNERS: 'Owners', RESIDENTS: 'Residents', ALL_MEMBERS: 'All members' };

export interface ElectionRow {
  id: string;
  title: string;
  kind: 'COMMITTEE' | 'GENERAL_POLL' | 'SURVEY';
  status: ElectionStatus;
  votingUnit: 'FLAT' | 'PERSON';
  eligibleGroup: 'OWNERS' | 'RESIDENTS' | 'ALL_MEMBERS';
  isSecret: boolean;
  startsAt: string;
  endsAt: string;
  resultsPublishAt: string | null;
  voterUnits: number | null;
  votesCast: number;
  amEligible: boolean;
  myUnitsVoted: number;
}

export interface ElectionDetail extends Omit<ElectionRow, 'votesCast' | 'amEligible' | 'myUnitsVoted'> {
  description: string | null;
  maxChoices: number;
  positionId: string | null;
  rulesText: string | null;
  candidates: { id: string; userId: string | null; displayName: string; manifesto: string | null; withdrawnAt: string | null }[];
  myStatus: { unitKey: string; flatNumber: string | null; voted: boolean; votedByMe: boolean }[] | null;
  resultsVisible: boolean;
}

export const useElections = (societyId: string) =>
  useQuery({ queryKey: ['elections', societyId], queryFn: async () => (await api.get<ElectionRow[]>(`/societies/${societyId}/elections`)).data, refetchInterval: 60_000 });

export const useElection = (societyId: string, id: string) =>
  useQuery({ queryKey: ['elections', societyId, id], queryFn: async () => (await api.get<ElectionDetail>(`/societies/${societyId}/elections/${id}`)).data, refetchInterval: 60_000 });
