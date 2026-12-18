import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { AuthLayout } from '../../layouts/AuthLayout';
import { api, errorMessage } from '../../services/api';
import { emailSchema, resetSchema } from './schemas';

const forgotSchema = z.object({ email: emailSchema });

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await api.post('/auth/forgot-password', v);
      setSentTo(v.email);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We’ll send a link to choose a new one."
      footer={
        <Link to="/login" className="font-medium text-action hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sentTo ? (
        <div role="status" className="flex gap-3 rounded-[var(--radius-panel)] border border-line bg-page p-4">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
          <p className="text-sm text-ink-soft">
            If an account exists for <strong>{sentTo}</strong>, a reset link is on its way. It works for 30 minutes.
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {error && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{error}</p>}
          <Field label="Email" error={form.formState.errors.email?.message}>
            {(p) => <Input {...p} type="email" autoComplete="email" autoFocus {...form.register('email')} />}
          </Field>
          <Button type="submit" loading={form.formState.isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } });

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, password: v.password });
      toast.success('Password changed. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  return (
    <AuthLayout title="Choose a new password" subtitle="This signs you out on every device.">
      {!token ? (
        <p role="alert" className="text-bad">
          This link is incomplete. <Link to="/forgot-password" className="font-medium underline">Request a new one</Link>.
        </p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {error && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{error}</p>}
          <Field label="New password" hint="At least 10 characters, with a letter and a digit." error={form.formState.errors.password?.message}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" autoFocus {...form.register('password')} />}
          </Field>
          <Field label="Repeat new password" error={form.formState.errors.confirm?.message}>
            {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('confirm')} />}
          </Field>
          <Button type="submit" loading={form.formState.isSubmitting}>
            Change password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
