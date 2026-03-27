import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { logout } from '../features/auth/authSlice';

export function TopBar() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);

  const onLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <header className="topbar">
      <div>
        <h1>Society Management System</h1>
        <p>{user?.fullName} | {user?.globalRole === 'SUPER_ADMIN' ? 'Super Admin' : user?.societyRole || 'Member'}</p>
      </div>
      <button onClick={onLogout} className="button-secondary">Logout</button>
    </header>
  );
}
