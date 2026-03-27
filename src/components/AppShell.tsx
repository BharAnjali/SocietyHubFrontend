import { useMemo } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { useRoleAccess } from '../app/useRoleAccess';
import { resolveActiveSocietyName } from '../app/activeSociety';
import { logout } from '../features/auth/authSlice';

export function AppShell() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);
  const { canManageUsers, canManageRoles, canManageServices, canManageFlats } = useRoleAccess();

  const menu = useMemo(
    () => [
      { to: '/app/home', label: 'Home', show: true },
      { to: '/app/users', label: 'Users', show: canManageUsers },
      { to: '/app/roles', label: 'Roles', show: canManageRoles },
      { to: '/app/services', label: 'Services', show: canManageServices },
      { to: '/app/flats', label: 'Flats', show: canManageFlats },
      { to: '/app/votes', label: 'Voting', show: true },
      { to: '/app/about', label: 'About', show: true },
    ],
    [canManageFlats, canManageRoles, canManageServices, canManageUsers],
  );

  const onLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <aside className="drawer">
        <div className="drawer-brand">
          <h2>Society Hub</h2>
          <p>Management Console</p>
        </div>
        <nav className="drawer-nav">
          {menu.filter((item) => item.show).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'drawer-link active' : 'drawer-link')}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <section className="shell-main">
        <header className="shell-header panel">
          <div>
            <h3>{user?.fullName}</h3>
            <p>
              {user?.globalRole === 'SUPER_ADMIN' ? 'Super Admin' : user?.societyRole || 'Member'} | {resolveActiveSocietyName(user || null, currentSociety)}
            </p>
          </div>
          <div className="shell-actions">
            {user?.globalRole === 'SUPER_ADMIN' ? (
              <button type="button" onClick={() => navigate('/super-admin/societies')}>
                Switch Society
              </button>
            ) : null}
            <button type="button" className="button-secondary" onClick={onLogout}>
              Logout
            </button>
          </div>
        </header>

        <main className="shell-content">
          <Outlet />
        </main>
      </section>
    </div>
  );
}
