import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type { AxiosAdapter } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import { api } from '../services/api';
import { SessionProvider, useSession } from './SessionContext';

function Probe() {
  const { user, loading } = useSession();
  return <p>{loading ? 'loading' : user ? `signed in as ${user.fullName}` : 'signed out'}</p>;
}

const original = api.defaults.adapter;
afterEach(() => {
  api.defaults.adapter = original;
});

describe('SessionProvider through the real 401 → refresh interceptor', () => {
  it('settles to "signed out" when there is no session (regression: endless spinner)', async () => {
    const calls: string[] = [];
    // Every request is answered 401, exactly like the API for a visitor without cookies.
    api.defaults.adapter = (async (config) => {
      calls.push(config.url ?? '');
      const error = Object.assign(new Error('401'), {
        isAxiosError: true,
        config,
        response: { status: 401, data: { statusCode: 401, message: 'Unauthorized' }, headers: {}, config, statusText: 'Unauthorized' },
      });
      throw error;
    }) as AxiosAdapter;

    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionProvider>
          <Probe />
        </SessionProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('signed out')).toBeInTheDocument();
    expect(calls).toEqual(['/me', '/auth/refresh']); // one refresh attempt, no loop
  });
});
