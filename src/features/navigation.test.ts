import { describe, expect, it } from 'vitest';
import { SOCIETY_NAV, visibleGroups } from './navigation';

const labels = (can: string[]) =>
  visibleGroups(SOCIETY_NAV, (k) => can.includes(k)).flatMap((g) => g.items.map((i) => i.label));

describe('permission-driven navigation', () => {
  it('shows only items the user may open', () => {
    expect(labels(['society.view'])).toEqual(['Dashboard', 'Society profile']);
    expect(labels(['society.view', 'roles.view', 'memberships.view'])).toEqual(['Dashboard', 'Members', 'Roles & permissions', 'Society profile']);
  });

  it('drops a whole group when none of its items is visible', () => {
    const groups = visibleGroups(SOCIETY_NAV, (k) => k === 'memberships.view');
    expect(groups.map((g) => g.label)).toEqual(['Community']);
  });

  it('shows nothing without permissions', () => {
    expect(labels([])).toEqual([]);
  });
});
