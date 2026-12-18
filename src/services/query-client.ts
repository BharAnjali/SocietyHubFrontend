import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { statusOf } from './api';

/**
 * A 403 means our idea of the user's permissions is stale (someone changed a
 * role). Refetch the access map so the UI hides what is no longer allowed.
 */
const onError = (error: unknown) => {
  if (statusOf(error) === 403) void queryClient.invalidateQueries({ queryKey: ['access'] });
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: (count, error) => {
        const s = statusOf(error);
        return s === undefined || s >= 500 ? count < 2 : false;
      },
      refetchOnWindowFocus: true,
    },
  },
});
