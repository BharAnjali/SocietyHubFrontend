import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Can } from '../contexts/AccessContext';
import { withProviders } from '../test/utils';
import { RequirePermission } from './guards';

describe('permission-based rendering', () => {
  it('renders a protected page only with the permission', () => {
    withProviders(<RequirePermission anyOf={['roles.view']}>Secret roles page</RequirePermission>, { permissions: { 'roles.view': ['NONE'] } });
    expect(screen.getByText('Secret roles page')).toBeInTheDocument();
  });

  it('shows the no-access page otherwise', () => {
    withProviders(<RequirePermission anyOf={['roles.view']}>Secret roles page</RequirePermission>, { permissions: { 'society.view': ['NONE'] } });
    expect(screen.queryByText('Secret roles page')).not.toBeInTheDocument();
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
  });

  it('<Can> respects data scopes: OWN does not imply ALL', () => {
    withProviders(
      <>
        <Can permission="complaints.view" scope="OWN">own</Can>
        <Can permission="complaints.view" scope="ALL">all</Can>
        <Can permission="complaints.assign">assign</Can>
      </>,
      { permissions: { 'complaints.view': ['OWN'] } },
    );
    expect(screen.getByText('own')).toBeInTheDocument();
    expect(screen.queryByText('all')).not.toBeInTheDocument();
    expect(screen.queryByText('assign')).not.toBeInTheDocument();
  });
});
