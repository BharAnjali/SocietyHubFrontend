import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../services/api';
import { NotificationBell } from './NotificationBell';

vi.mock('../../contexts/SessionContext', () => ({ useSession: () => ({ user: { id: 'u1', fullName: 'Asha' } }) }));

const page = (items: object[], unread: number) => ({ data: { items, unread, total: items.length, page: 1, limit: 15 } });

function renderBell() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/home']}>
        <Routes>
          <Route path="/home" element={<NotificationBell />} />
          <Route path="/s/1/announcements" element={<p>Announcements page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('NotificationBell', () => {
  beforeEach(() => vi.spyOn(api, 'post').mockResolvedValue({ data: {} }));

  it('shows the unread count and opens in-app links', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(page([{ id: 'n1', type: 'ANNOUNCEMENT', title: 'Water shutdown', body: null, link: '/s/1/announcements', priority: 'HIGH', readAt: null, createdAt: new Date().toISOString() }], 1));
    renderBell();
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    fireEvent.click(screen.getByText('Water shutdown'));
    expect(await screen.findByText('Announcements page')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/me/notifications/n1/read');
  });

  it('never follows a link that leaves the app', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(page([{ id: 'n2', type: 'X', title: 'Odd link', body: null, link: 'https://evil.example/phish', priority: 'NORMAL', readAt: null, createdAt: new Date().toISOString() }], 1));
    renderBell();
    fireEvent.click(await screen.findByRole('button', { name: /Notifications/ }));
    fireEvent.click(screen.getByText('Odd link'));
    expect(screen.queryByText('Announcements page')).not.toBeInTheDocument();
    expect(window.location.href).not.toContain('evil.example');
  });
});
