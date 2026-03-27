import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { loginThunk } from '../features/auth/authSlice';

export function LoginPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { user, status, error } = useAppSelector((state) => state.auth);
  const [email, setEmail] = useState('superadmin@society.local');
  const [password, setPassword] = useState('Admin@123');

  const destination = useMemo(() => {
    if (!user) {
      return '/login';
    }

    return '/app/home';
  }, [user]);

  useEffect(() => {
    if (user) {
      navigate(destination, { replace: true });
    }
  }, [destination, navigate, user]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await dispatch(loginThunk({ email, password }));
  };

  return (
    <main className="auth-layout">
      <section className="auth-card">
        <h2>Welcome Back</h2>
        <p>Sign in to manage societies, members, services, and voting.</p>
        <form onSubmit={onSubmit} className="grid-form">
          <label>
            Email
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required />
          </label>
          <label>
            Password
            <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required />
          </label>
          <button type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? 'Signing in...' : 'Login'}
          </button>
          {error ? <p className="error-text">{error}</p> : null}
        </form>
      </section>
    </main>
  );
}
