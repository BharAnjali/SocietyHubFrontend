import type { Tone } from '../../components/ui/Badge';

export const FLAT_TYPES = ['1RK', '1BHK', '2BHK', '3BHK', '4BHK', '5BHK', 'PENTHOUSE', 'SHOP', 'OFFICE', 'OTHER'] as const;
export type FlatType = (typeof FLAT_TYPES)[number];
export const OCCUPANCY = ['OWNER_OCCUPIED', 'RENTED', 'VACANT', 'UNDER_RENOVATION', 'OTHER'] as const;
export type Occupancy = (typeof OCCUPANCY)[number];

export const OCCUPANCY_TONE: Record<Occupancy, Tone> = { OWNER_OCCUPIED: 'good', RENTED: 'info', VACANT: 'neutral', UNDER_RENOVATION: 'warn', OTHER: 'neutral' };
export const OCCUPANCY_LABEL: Record<Occupancy, string> = {
  OWNER_OCCUPIED: 'Owner lives here',
  RENTED: 'Rented',
  VACANT: 'Vacant',
  UNDER_RENOVATION: 'Under renovation',
  OTHER: 'Other',
};

export interface Tower {
  id: string;
  name: string;
  code: string;
  sortOrder: number;
  floorCount: number;
  flatCount: number;
  occupiedCount: number;
}

export interface FlatRow {
  id: string;
  number: string;
  flatType: FlatType;
  bedrooms: number | null;
  areaSqft: number | null;
  occupancyStatus: Occupancy;
  towerId: string;
  towerName: string;
  floor: number;
  floorLabel: string;
  owners: string | null;
  tenant: string | null;
  residentCount: number;
}

export interface Ownership {
  id: string;
  userId: string | null;
  ownerName: string;
  sharePercent: number | null;
  isPrimary: boolean;
  startDate: string;
  endDate: string | null;
  endReason: string | null;
}

export interface Tenancy {
  id: string;
  tenantUserId: string | null;
  tenantName: string;
  startDate: string;
  agreedEndDate: string | null;
  endDate: string | null;
  endReason: string | null;
}

export interface FlatDetail {
  id: string;
  number: string;
  flatType: FlatType;
  bedrooms: number | null;
  areaSqft: number | null;
  occupancyStatus: Occupancy;
  notes: string | null;
  tower: { id: string; name: string; code: string };
  floor: { number: number; label: string };
  owners: Ownership[];
  ownershipHistory: Ownership[];
  tenancy: Tenancy | null;
  tenancyHistory: Tenancy[];
}

export const RESIDENT_CATEGORIES = ['OWNER', 'CO_OWNER', 'TENANT', 'OWNER_FAMILY', 'TENANT_FAMILY', 'OTHER'] as const;
export type FlatResidentCategory = (typeof RESIDENT_CATEGORIES)[number];
export const RESIDENT_CATEGORY_LABEL: Record<FlatResidentCategory, string> = {
  OWNER: 'Owner',
  CO_OWNER: 'Co-owner',
  TENANT: 'Tenant',
  OWNER_FAMILY: "Owner's family",
  TENANT_FAMILY: "Tenant's family",
  OTHER: 'Other occupant',
};
export const HOUSEHOLD_CATEGORIES: FlatResidentCategory[] = ['OWNER_FAMILY', 'TENANT_FAMILY', 'OTHER'];
export type ContactVisibility = 'PRIVATE' | 'COMMITTEE' | 'SOCIETY';
export const VISIBILITY_LABEL: Record<ContactVisibility, string> = {
  PRIVATE: 'Only the household and the office',
  COMMITTEE: 'Also the committee',
  SOCIETY: 'Everyone in the society',
};

export interface Resident {
  id: string;
  flatId: string;
  flatNumber: string;
  towerName: string;
  userId: string | null;
  fullName: string;
  category: FlatResidentCategory;
  relationship: string | null;
  occupation: string | null;
  phone: string | null;
  email: string | null;
  dateOfBirth: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  contactVisibility: ContactVisibility;
  moveInDate: string | null;
  moveOutDate: string | null;
  isMe: boolean;
  contactHidden: boolean;
}

export const DOCUMENT_CATEGORIES = [
  'REGISTRATION', 'BYLAWS', 'RULES', 'MEETING_MINUTES', 'FINANCIAL_REPORT', 'ELECTION', 'NOTICE',
  'OWNERSHIP_PROOF', 'RENTAL_AGREEMENT', 'IDENTITY', 'TENANT_VERIFICATION', 'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export const DOCUMENT_CATEGORY_LABEL: Record<DocumentCategory, string> = {
  REGISTRATION: 'Registration',
  BYLAWS: 'Bylaws',
  RULES: 'Rules',
  MEETING_MINUTES: 'Meeting minutes',
  FINANCIAL_REPORT: 'Financial report',
  ELECTION: 'Election record',
  NOTICE: 'Notice',
  OWNERSHIP_PROOF: 'Ownership proof',
  RENTAL_AGREEMENT: 'Rental agreement',
  IDENTITY: 'Identity proof',
  TENANT_VERIFICATION: 'Tenant verification',
  OTHER: 'Other',
};
export type DocumentVisibility = 'MEMBERS' | 'COMMITTEE' | 'FLAT' | 'RESTRICTED';
export const DOC_VISIBILITY_LABEL: Record<DocumentVisibility, string> = {
  MEMBERS: 'All members',
  COMMITTEE: 'Society office and committee',
  FLAT: 'The flat’s household and the office',
  RESTRICTED: 'Only people I choose',
};

export interface DocumentRow {
  id: string;
  title: string;
  category: DocumentCategory;
  entityType: 'SOCIETY' | 'FLAT' | 'RESIDENT';
  flatId: string | null;
  flatNumber: string | null;
  visibility: DocumentVisibility;
  versionCount: number;
  expiresOn: string | null;
  createdAt: string;
  updatedAt: string;
  uploadedBy: string;
  uploadedByName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface DocumentDetail extends DocumentRow {
  description: string | null;
  versions: { id: string; versionNo: number; originalName: string; mimeType: string; sizeBytes: number; createdAt: string; uploadedByName: string }[];
  access?: { userId: string | null; roleId: string | null; userName: string | null; roleName: string | null }[];
  canEdit: boolean;
  canDelete: boolean;
}
