import { describe, expect, it } from 'vitest';
import { SOCIETY_NAV, visibleGroups } from './navigation';

import type { DataScope } from '../services/types';

const labels = (can: string[] | Record<string, DataScope[]>) => {
  const held = Array.isArray(can) ? Object.fromEntries(can.map((k) => [k, ['NONE' as DataScope]])) : can;
  return visibleGroups(SOCIETY_NAV, (k, scope) => !!held[k] && (!scope || held[k]!.includes('ALL') || held[k]!.includes(scope))).flatMap((g) =>
    g.items.map((i) => i.label),
  );
};

describe('permission-driven navigation', () => {
  it('shows only items the user may open', () => {
    expect(labels(['society.view'])).toEqual(['Dashboard', 'Society profile']);
    expect(labels(['society.view', 'roles.view', 'memberships.view'])).toEqual(['Dashboard', 'Members', 'Roles & permissions', 'Society profile']);
  });

  it('drops a whole group when none of its items is visible', () => {
    const groups = visibleGroups(SOCIETY_NAV, (k) => k === 'memberships.view');
    expect(groups.map((g) => g.label)).toEqual(['Community']);
  });

  it('the office sees "Flats" and the directory; a household sees "My home"', () => {
    expect(labels({ 'flats.view': ['ALL'], 'residents.view': ['ALL'] })).toEqual(['Flats', 'Residents']);
    expect(labels({ 'flats.view': ['OWN_FLAT'], 'residents.view': ['OWN_FLAT'], 'documents.view': ['OWN_FLAT'] })).toEqual(['My home', 'Documents']);
  });

  it('community items follow permissions; action items show as "My tasks" for assignees', () => {
    expect(labels({ 'announcements.view': ['NONE'], 'elections.view': ['NONE'], 'meetings.view': ['NONE'], 'meetings.manage_action_items': ['ASSIGNED'] })).toEqual([
      'Announcements', 'Elections & polls', 'Meetings', 'My tasks',
    ]);
    expect(labels({ 'meetings.manage_action_items': ['ALL'] })).toEqual(['Action items']);
  });

  it('finance: households get "My dues"; the office gets billing, expenses and the overview', () => {
    expect(labels({ 'maintenance.view': ['OWN_FLAT'] })).toEqual(['My dues']);
    expect(labels({ 'maintenance.view': ['ALL'], 'expenses.view': ['NONE'], 'reports.financial': ['NONE'] })).toEqual(['Billing', 'Expenses', 'Finance overview']);
  });

  it('operations: the gate, households and staff each see their own entries', () => {
    const resident = { 'complaints.create': ['NONE'], 'complaints.view': ['OWN'], 'visitors.view': ['OWN_FLAT'], 'visitors.preapprove': ['OWN_FLAT'], 'services.view': ['NONE'] } as Record<string, DataScope[]>;
    expect(labels(resident)).toEqual(['Complaints', 'Visitors', 'Service directory']);
    const guard = { 'visitors.view': ['ALL'], 'visitors.register': ['NONE'], 'staff.tasks.view': ['ASSIGNED'] } as Record<string, DataScope[]>;
    expect(labels(guard)).toEqual(['Gate', 'My work']);
    const secretary = { 'complaints.view': ['ALL'], 'visitors.view': ['ALL'], 'staff.view': ['NONE'], 'staff.tasks.view': ['ALL'], 'staff.tasks.manage': ['NONE'] } as Record<string, DataScope[]>;
    expect(labels(secretary)).toEqual(['Complaints', 'Visitor log', 'Staff', 'Staff tasks']);
  });

  it('facilities follow permissions', () => {
    const resident = { 'amenities.view': ['NONE'], 'amenities.book': ['NONE'], 'parking.view': ['NONE'], 'vehicles.view': ['OWN_FLAT'], 'pets.view': ['OWN_FLAT'], 'lostfound.view': ['NONE'], 'emergency.view': ['NONE'] } as Record<string, DataScope[]>;
    expect(labels(resident)).toEqual(['Amenities', 'Parking', 'Vehicles & pets', 'Lost & found', 'Emergency']);
    expect(labels({ 'inventory.view': ['NONE'], 'utilities.view': ['NONE'] })).toEqual(['Inventory', 'Utilities']);
  });

  it('shows nothing without permissions', () => {
    expect(labels([])).toEqual([]);
  });
});
