export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  contactNumber?: string;
  globalRole: 'SUPER_ADMIN' | 'NONE';
  societyRole?: string;
  societyId?: string;
  isAdult: boolean;
};

export type Society = {
  id: string;
  name: string;
  address?: string;
};

export type Flat = {
  id: string;
  unitNumber: string;
  membersCount: number;
  adultsCount: number;
};

export type ServiceCatalog = {
  id: string;
  key: string;
  name: string;
  description?: string;
};

export type SocietyRole = {
  id: string;
  name: string;
  description?: string;
  society?: Society;
};

export type PollResult = {
  option: string;
  votes: number;
};

export type PollSummary = {
  id: string;
  question: string;
  isActive: boolean;
  totalVotes: number;
  results: PollResult[];
};
