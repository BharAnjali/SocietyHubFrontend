import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import type { z } from 'zod';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { useSession } from '../../contexts/SessionContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { errorMessage } from '../../services/api';
import { registerSchema } from './schemas';

export function RegisterPage() {
  const { register: createAccount } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.input<typeof registerSchema>, unknown, z.output<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', mobile: '', password: '' },
  });
  const e = form.formState.errors;

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    try {
      await createAccount({ ...v, mobile: v.mobile || undefined });
      navigate('/societies', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    }
  });

  return (
    <AuthLayout
      title="Create your account"
      subtitle="One account works across every society you belong to."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-action hover:underline">
            Sign in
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
        <Field label="Full name" error={e.fullName?.message}>
          {(p) => <Input {...p} autoComplete="name" autoFocus {...form.register('fullName')} />}
        </Field>
        <Field label="Email" error={e.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" {...form.register('email')} />}
        </Field>
        <Field label="Mobile number" optional hint="Used by your society to reach you. Hidden from other residents by default." error={e.mobile?.message}>
          {(p) => <Input {...p} type="tel" autoComplete="tel" placeholder="+91 98765 43210" {...form.register('mobile')} />}
        </Field>
        <Field label="Password" hint="At least 10 characters, with a letter and a digit." error={e.password?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('password')} />}
        </Field>
        <Button type="submit" loading={form.formState.isSubmitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
