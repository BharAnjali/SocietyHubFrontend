import {
  Building2, ClipboardList, Gauge, KeyRound, LayoutDashboard, ScrollText, ShieldCheck, Users, UserRoundCog, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Shown when the user holds any of these permissions. */
  anyOf: string[];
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
    label: 'Community',
    items: [{ label: 'Members', to: 'members', icon: Users, anyOf: ['memberships.view'] }],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Roles & permissions', to: 'roles', icon: KeyRound, anyOf: ['roles.view'] },
      { label: 'Society profile', to: 'profile', icon: Building2, anyOf: ['society.view'] },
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

export function visibleGroups(groups: NavGroup[], can: (key: string) => boolean): NavGroup[] {
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => i.anyOf.some(can)) }))
    .filter((g) => g.items.length > 0);
}
