import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../../contexts/SessionContext';
import { api } from '../../services/api';
import { RedirectIfAuthed, RequireAuth } from '../../routes/guards';
import { LoginPage } from './LoginPage';

const unauthorized = (message: string) =>
  new AxiosError(message, '401', undefined, undefined, {
    status: 401, statusText: 'Unauthorized', headers: {}, config: { headers: new AxiosHeaders() },
    data: { statusCode: 401, error: 'Unauthorized', message },
  });

function renderApp(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<RedirectIfAuthed />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>
            <Route element={<RequireAuth />}>
              <Route path="/" element={<p>Home after sign-in</p>} />
              <Route path="/private" element={<p>Private area</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe('sign-in and protected routes', () => {
  beforeEach(() => {
    vi.spyOn(api, 'get').mockRejectedValue(unauthorized('Not signed in'));
  });

  it('sends signed-out visitors from a protected page to sign in', async () => {
    renderApp('/private');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText('Private area')).not.toBeInTheDocument();
  });

  it('validates before calling the API', async () => {
    const post = vi.spyOn(api, 'post');
    renderApp('/login');
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter your email')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('shows the API’s message when the credentials are wrong', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(unauthorized('Invalid email or password'));
    renderApp('/login');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong-pass-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password'));
  });

  it('hides the demo sign-in unless the build has a demo password', async () => {
    renderApp('/login');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(screen.queryByText('Look around without an account')).not.toBeInTheDocument();
  });

  it('signs in to a demo account in one click', async () => {
    vi.stubEnv('VITE_DEMO_PASSWORD', 'Demo-password-123');
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { user: { id: 'u1', email: 'owner@greenvalley.demo', fullName: 'Sanjay Gupta' } } });
    renderApp('/login');
    fireEvent.click(await screen.findByRole('button', { name: /Try as resident/ }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/auth/login', { email: 'owner@greenvalley.demo', password: 'Demo-password-123' }),
    );
    vi.unstubAllEnvs();
  });

  it('leaves the login page as soon as the sign-in succeeds, without a reload', async () => {
    const user = { id: 'u1', email: 'asha@example.com', fullName: 'Asha' };
    vi.spyOn(api, 'get').mockImplementation((url: string) =>
      url === '/me/access'
        ? Promise.resolve({ data: { grantsAll: false, permissions: [] } })
        : Promise.reject(unauthorized('Not signed in')),
    );
    vi.spyOn(api, 'post').mockResolvedValue({ data: { user } });
    renderApp('/login');
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: user.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Correct-horse-9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Home after sign-in')).toBeInTheDocument();
  });
});
