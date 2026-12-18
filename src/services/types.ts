export type DataScope = 'NONE' | 'ALL' | 'ASSIGNED' | 'OWN_FLAT' | 'OWN';

export interface User {
  id: string;
  email: string;
  mobile: string | null;
  fullName: string;
  status: 'ACTIVE' | 'DISABLED';
  emailVerified: boolean;
  mobileVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export type MembershipStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED' | 'LEFT';
export const RESIDENT_CATEGORIES = ['OWNER', 'CO_OWNER', 'TENANT', 'OWNER_FAMILY', 'TENANT_FAMILY', 'STAFF', 'OTHER'] as const;
export type ResidentCategory = (typeof RESIDENT_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<ResidentCategory, string> = {
  OWNER: 'Owner',
  CO_OWNER: 'Co-owner',
  TENANT: 'Tenant',
  OWNER_FAMILY: "Owner's family",
  TENANT_FAMILY: "Tenant's family",
  STAFF: 'Staff',
  OTHER: 'Other occupant',
};

export interface MyMembership {
  id: string;
  status: MembershipStatus;
  category: ResidentCategory | null;
  unit: string | null;
  decisionReason: string | null;
  createdAt: string;
  joinedAt: string | null;
  societyId: string;
  societyName: string;
  societyCode: string;
  societyCity: string;
  societyStatus: 'ACTIVE' | 'SUSPENDED';
}

export interface SocietyAccess {
  roles: { id: string; name: string }[];
  society: { id: string; name: string; status: 'ACTIVE' | 'SUSPENDED' } | null;
  membership: { id: string; status: MembershipStatus } | null;
  viaPlatformAuthority: boolean;
  permissions: Record<string, DataScope[]>;
}

export interface PlatformAccess {
  grantsAll: boolean;
  permissions: string[];
}

export interface Society {
  id: string;
  code: string;
  name: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  pinCode: string;
  registrationNumber: string | null;
  registrationDate: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  description: string | null;
  facilities: string[];
  status: 'ACTIVE' | 'SUSPENDED';
  suspendedReason: string | null;
  createdAt: string;
  activeMembers?: number;
  pendingRequests?: number;
  roleCount?: number;
}

export interface PermissionDef {
  key: string;
  module: string;
  level: 'PLATFORM' | 'SOCIETY';
  scopes: DataScope[];
  sensitive: boolean;
  description: string;
}
export interface Catalogue {
  modules: { key: string; name: string; level: 'PLATFORM' | 'SOCIETY' }[];
  permissions: PermissionDef[];
}

export interface RoleSummary {
  id: string;
  name: string;
  description: string | null;
  kind: 'PLATFORM' | 'SOCIETY' | 'TEMPLATE';
  isSystem: boolean;
  isActive: boolean;
  isDefaultMemberRole: boolean;
  templateKey: string | null;
  permissionCount: number;
  holderCount: number;
  createdAt: string;
  updatedAt: string;
}
export interface Grant {
  key: string;
  scope: DataScope;
}
export interface RoleDetail extends RoleSummary {
  grantsAll: boolean;
  permissions: Grant[];
}

export interface AuditEntry {
  id: string;
  societyId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  details: Record<string, unknown> | null;
  viaPlatformAuthority: boolean;
  createdAt: string;
  actorUserId: string | null;
  actorName: string | null;
}
