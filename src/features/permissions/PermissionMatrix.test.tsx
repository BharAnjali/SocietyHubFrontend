import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { Catalogue, DataScope } from '../../services/types';
import type { Selection } from './api';
import { PermissionMatrix } from './PermissionMatrix';

const catalogue: Catalogue = {
  modules: [
    { key: 'roles', name: 'Roles & permissions', level: 'SOCIETY' },
    { key: 'complaints', name: 'Complaints', level: 'SOCIETY' },
    { key: 'platform', name: 'Platform administration', level: 'PLATFORM' },
  ],
  permissions: [
    { key: 'roles.view', module: 'roles', level: 'SOCIETY', scopes: [], sensitive: false, description: 'View roles' },
    { key: 'roles.manage', module: 'roles', level: 'SOCIETY', scopes: [], sensitive: false, description: 'Manage roles' },
    { key: 'complaints.view', module: 'complaints', level: 'SOCIETY', scopes: ['ALL', 'ASSIGNED', 'OWN'], sensitive: false, description: 'View complaints' },
    { key: 'platform.users.view', module: 'platform', level: 'PLATFORM', scopes: [], sensitive: false, description: 'View all users' },
  ],
};

function Harness({ allowed, readOnly }: { allowed: (k: string, s: DataScope) => boolean; readOnly?: boolean }) {
  const [sel, setSel] = useState<Selection>(new Map());
  return (
    <>
      <PermissionMatrix catalogue={catalogue} level="SOCIETY" value={sel} onChange={setSel} allowed={allowed} readOnly={readOnly} />
      <output data-testid="sel">{[...sel].map(([k, v]) => `${k}:${[...v].join('+')}`).join(',')}</output>
    </>
  );
}

describe('PermissionMatrix', () => {
  it('lists only modules of the requested level', () => {
    render(<Harness allowed={() => true} />);
    expect(screen.getByText('View complaints')).toBeInTheDocument();
    expect(screen.queryByText('View all users')).not.toBeInTheDocument();
  });

  it('locks permissions above the editor’s own ceiling', () => {
    render(<Harness allowed={(k) => k !== 'roles.manage'} />);
    expect(screen.getByLabelText(/Manage roles/)).toBeDisabled();
    expect(screen.getByText('You don’t hold this')).toBeInTheDocument();
  });

  it('ticking picks the widest scope the editor may grant; chips narrow it', () => {
    render(<Harness allowed={(_k, s) => s !== 'ALL'} />);
    fireEvent.click(screen.getByLabelText(/View complaints/));
    expect(screen.getByTestId('sel').textContent).toBe('complaints.view:ASSIGNED');
    fireEvent.click(screen.getByRole('button', { name: 'Their own' }));
    expect(screen.getByTestId('sel').textContent).toBe('complaints.view:ASSIGNED+OWN');
    expect(screen.getByRole('button', { name: 'All records' })).toBeDisabled();
  });

  it('select all respects the ceiling; read-only disables everything', () => {
    const { unmount } = render(<Harness allowed={(k) => k === 'roles.view'} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Select all' })[0]!);
    expect(screen.getByTestId('sel').textContent).toBe('roles.view:NONE');
    unmount();
    render(<Harness allowed={() => true} readOnly />);
    expect(screen.queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/View roles/)).toBeDisabled();
  });
});
