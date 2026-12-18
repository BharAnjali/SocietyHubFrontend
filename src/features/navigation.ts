import {
  BarChart3, Boxes, CalendarCheck, Car, PackageSearch, ParkingSquare, Siren, Building2, ClipboardCheck, DoorOpen, HardHat, MessageSquareWarning, Wrench, CalendarDays, IndianRupee, Receipt, Wallet, ClipboardList, Contact, FileText, Landmark, ListTodo, Megaphone, Users2, Vote, Gauge, House, KeyRound, LayoutDashboard, ScrollText, ShieldCheck, Users, UserRoundCog,
  type LucideIcon,
} from 'lucide-react';
import type { DataScope } from '../services/types';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Shown when the user holds any of these permissions. */
  anyOf: string[];
  /** Only when the (first) permission is held with this scope… */
  scope?: DataScope;
  /** …or only when it is NOT held with this scope (e.g. residents see "My home", the office sees "Flats"). */
  notScope?: DataScope;
  /** Hidden when the user holds this permission (another item covers them). */
  unless?: string;
  end?: boolean;
}
export interface NavGroup {
  label?: string;
  items: NavItem[];
}

/**
 * Society navigation. Every item declares the permissions that make it
 * visible; groups with no visible items are not rendered at all.
 * Paths are relative to /s/:societyId.
 */
export const SOCIETY_NAV: NavGroup[] = [
  { items: [{ label: 'Dashboard', to: '', icon: LayoutDashboard, anyOf: ['society.view'], end: true }] },
  {
    label: 'Property',
    items: [
      { label: 'Flats', to: 'flats', icon: Building2, anyOf: ['flats.view'], scope: 'ALL' },
      { label: 'My home', to: 'flats', icon: House, anyOf: ['flats.view'], notScope: 'ALL' },
      { label: 'Residents', to: 'residents', icon: Contact, anyOf: ['residents.view'], scope: 'ALL' },
      { label: 'Documents', to: 'documents', icon: FileText, anyOf: ['documents.view'] },
    ],
  },
  {
    label: 'Finance',
    items: [
      { label: 'My dues', to: 'dues', icon: Wallet, anyOf: ['maintenance.view'], notScope: 'ALL' },
      { label: 'Billing', to: 'billing', icon: Receipt, anyOf: ['maintenance.view'], scope: 'ALL' },
      { label: 'Expenses', to: 'expenses', icon: IndianRupee, anyOf: ['expenses.view'] },
      { label: 'Finance overview', to: 'finance', icon: BarChart3, anyOf: ['reports.financial'] },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Complaints', to: 'complaints', icon: MessageSquareWarning, anyOf: ['complaints.view', 'complaints.create'] },
      { label: 'Gate', to: 'visitors', icon: DoorOpen, anyOf: ['visitors.register'] },
      { label: 'Visitors', to: 'visitors', icon: DoorOpen, anyOf: ['visitors.view', 'visitors.preapprove'], notScope: 'ALL', unless: 'visitors.register' },
      { label: 'Visitor log', to: 'visitors', icon: DoorOpen, anyOf: ['visitors.view'], scope: 'ALL', unless: 'visitors.register' },
      { label: 'Staff', to: 'staff', icon: HardHat, anyOf: ['staff.view'] },
      { label: 'Staff tasks', to: 'staff-tasks', icon: ClipboardCheck, anyOf: ['staff.tasks.manage'] },
      { label: 'My work', to: 'staff-tasks', icon: ClipboardCheck, anyOf: ['staff.tasks.view'], scope: 'ASSIGNED', unless: 'staff.tasks.manage' },
      { label: 'Service directory', to: 'services', icon: Wrench, anyOf: ['services.view', 'services.manage'] },
    ],
  },
  {
    label: 'Facilities',
    items: [
      { label: 'Amenities', to: 'amenities', icon: CalendarCheck, anyOf: ['amenities.view', 'amenities.manage'] },
      { label: 'Parking', to: 'parking', icon: ParkingSquare, anyOf: ['parking.view'] },
      { label: 'Vehicles & pets', to: 'vehicles', icon: Car, anyOf: ['vehicles.view', 'pets.view'] },
      { label: 'Lost & found', to: 'lost-found', icon: PackageSearch, anyOf: ['lostfound.view'] },
      { label: 'Emergency', to: 'emergency', icon: Siren, anyOf: ['emergency.view', 'emergency.broadcast'] },
      { label: 'Inventory', to: 'inventory', icon: Boxes, anyOf: ['inventory.view'] },
      { label: 'Utilities', to: 'utilities', icon: Gauge, anyOf: ['utilities.view'] },
    ],
  },
  {
    label: 'Community',
    items: [
      { label: 'Announcements', to: 'announcements', icon: Megaphone, anyOf: ['announcements.view'] },
      { label: 'Elections & polls', to: 'elections', icon: Vote, anyOf: ['elections.view'] },
      { label: 'Meetings', to: 'meetings', icon: CalendarDays, anyOf: ['meetings.view'] },
      { label: 'My tasks', to: 'tasks', icon: ListTodo, anyOf: ['meetings.manage_action_items'], notScope: 'ALL' },
      { label: 'Action items', to: 'tasks', icon: ListTodo, anyOf: ['meetings.manage_action_items'], scope: 'ALL' },
      { label: 'Committees', to: 'committees', icon: Users2, anyOf: ['committees.view'] },
      { label: 'Members', to: 'members', icon: Users, anyOf: ['memberships.view'] },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Roles & permissions', to: 'roles', icon: KeyRound, anyOf: ['roles.view'] },
      { label: 'Society profile', to: 'profile', icon: Landmark, anyOf: ['society.view'] },
      { label: 'Audit log', to: 'audit', icon: ScrollText, anyOf: ['audit.view'] },
    ],
  },
];

/** Platform navigation (paths are absolute). */
export const PLATFORM_NAV: NavGroup[] = [
  {
    items: [
      { label: 'Overview', to: '/platform', icon: Gauge, anyOf: ['platform.analytics.view'], end: true },
      { label: 'Societies', to: '/platform/societies', icon: Building2, anyOf: ['platform.societies.view'] },
      { label: 'Users', to: '/platform/users', icon: UserRoundCog, anyOf: ['platform.users.view'] },
    ],
  },
  {
    label: 'Access control',
    items: [
      { label: 'Platform roles', to: '/platform/roles', icon: ShieldCheck, anyOf: ['platform.roles.manage'] },
      { label: 'Role templates', to: '/platform/templates', icon: ClipboardList, anyOf: ['platform.templates.manage'] },
      { label: 'Audit log', to: '/platform/audit', icon: ScrollText, anyOf: ['platform.audit.view'] },
    ],
  },
];

export function visibleGroups(groups: NavGroup[], can: (key: string, scope?: DataScope) => boolean): NavGroup[] {
  const show = (i: NavItem) => {
    if (!i.anyOf.some((k) => can(k))) return false;
    if (i.scope && !can(i.anyOf[0]!, i.scope)) return false;
    if (i.notScope && can(i.anyOf[0]!, i.notScope)) return false;
    if (i.unless && can(i.unless)) return false;
    return true;
  };
  return groups.map((g) => ({ ...g, items: g.items.filter(show) })).filter((g) => g.items.length > 0);
}
