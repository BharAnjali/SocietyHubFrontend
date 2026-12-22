import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { useSession } from '../../contexts/SessionContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { errorMessage } from '../../services/api';
import { DEMO_ACCOUNTS, demoPassword } from './demo';
import { loginSchema } from './schemas';

export function LoginPage() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const demo = demoPassword();
  const [demoBusy, setDemoBusy] = useState<string | null>(null);

  const tryDemo = async (email: string) => {
    setError(null);
    setDemoBusy(email);
    try {
      await signIn(email, demo!);
      navigate('/', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDemoBusy(null);
    }
  };

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await signIn(v.email, v.password);
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Welcome back to your society."
      footer={
        <>
          New to SocietyHub?{' '}
          <Link to="/register" className="font-medium text-action hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {error && (
          <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">
            {error}
          </p>
        )}
        <Field label="Email" error={form.formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" autoFocus {...form.register('email')} />}
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          {(p) => <Input {...p} type="password" autoComplete="current-password" {...form.register('password')} />}
        </Field>
        <div className="-mt-2 text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-action hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
      {demo && (
        <section aria-labelledby="demo-heading" className="mt-8 border-t border-line pt-6">
          <h2 id="demo-heading" className="font-semibold">Look around without an account</h2>
          <p className="mt-1 text-sm text-muted">
            Sign in to Green Valley Apartments, a sample society with residents, bills, complaints and visitors. Try things
            out: raise a complaint, approve a visitor, book the clubhouse. Other visitors share this demo, and accounts, roles
            and settings are locked.
          </p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => void tryDemo(a.email)}
                  disabled={!!demoBusy}
                  className="flex w-full flex-col items-start rounded-[var(--radius-control)] border border-line-strong px-3 py-2 text-left hover:border-action hover:bg-wash disabled:opacity-60"
                >
                  <span className="font-medium">{demoBusy === a.email ? 'Signing in…' : `Try as ${a.role.toLowerCase()}`}</span>
                  <span className="text-sm text-muted">{a.who}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AuthLayout>
  );
}
