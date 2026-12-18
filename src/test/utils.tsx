import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { AccessProvider, buildAccess } from '../contexts/AccessContext';
import type { DataScope } from '../services/types';

export function withProviders(ui: ReactNode, { route = '/', permissions }: { route?: string; permissions?: Record<string, DataScope[]> } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const content = permissions ? (
    <AccessProvider
      value={buildAccess('soc-1', { roles: [], society: { id: 'soc-1', name: 'Green Valley', status: 'ACTIVE' }, membership: null, viaPlatformAuthority: false, permissions })}
    >
      {ui}
    </AccessProvider>
  ) : (
    ui
  );
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[route]}>{content}</MemoryRouter>
    </QueryClientProvider>,
  );
}
