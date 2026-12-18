import axios, { AxiosError, type AxiosRequestConfig } from 'axios';

/**
 * One axios instance for the whole app. Sessions live in HttpOnly cookies the
 * browser sends automatically; the app never sees or stores a token.
 *
 * When the 15-minute access cookie expires, the first 401 triggers a single
 * shared refresh call; every request that failed meanwhile is retried after it.
 */
export const api = axios.create({ baseURL: '/api/v1', withCredentials: true, timeout: 20_000 });

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  requestId?: string;
}

let refreshing: Promise<boolean> | null = null;
const sessionListeners = new Set<() => void>();

/** Called when the session is gone for good (refresh failed). */
export function onSessionExpired(fn: () => void) {
  sessionListeners.add(fn);
  return () => {
    sessionListeners.delete(fn);
  };
}

function refreshOnce(): Promise<boolean> {
  refreshing ??= api
    .post('/auth/refresh', undefined, { _skipRefresh: true } as AxiosRequestConfig)
    .then(() => true)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (AxiosRequestConfig & { _retried?: boolean; _skipRefresh?: boolean }) | undefined;
  if (error.response?.status === 401 && config && !config._retried && !config._skipRefresh && !config.url?.startsWith('/auth/')) {
    config._retried = true;
    if (await refreshOnce()) return api(config);
    sessionListeners.forEach((fn) => fn());
  }
  throw error;
});

/** A readable message for any API error (validation lists are joined). */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Check your connection and try again.';
    const body = error.response.data as Partial<ApiErrorBody> | undefined;
    const msg = body?.message;
    if (Array.isArray(msg)) return msg.join('. ');
    if (typeof msg === 'string' && msg) return msg;
  }
  return fallback;
}

export const statusOf = (error: unknown): number | undefined => (axios.isAxiosError(error) ? error.response?.status : undefined);

export interface Page<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}
