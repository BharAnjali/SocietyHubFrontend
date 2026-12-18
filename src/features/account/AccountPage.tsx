import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, CircleAlert, Laptop, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Skeleton } from '../../components/ui/States';
import { useSession } from '../../contexts/SessionContext';
import { api, errorMessage } from '../../services/api';
import type { User } from '../../services/types';
import { timeAgo } from '../../utils/format';
import { passwordSchema, registerSchema } from '../auth/schemas';

export function AccountPage() {
  const { user } = useSession();
  if (!user) return null;
  return (
    <>
      <PageHeader title="Account settings" description="Your details are shared by every society you belong to." />
      <div className="grid gap-6 lg:grid-cols-2">
        <ProfilePanel user={user} />
        <PasswordPanel />
        <div className="lg:col-span-2">
          <SessionsPanel />
        </div>
      </div>
    </>
  );
}

const profileSchema = registerSchema.pick({ fullName: true, mobile: true });

function ProfilePanel({ user }: { user: User }) {
  const qc = useQueryClient();
  const [verifying, setVerifying] = useState<'EMAIL' | 'MOBILE' | null>(null);
  const form = useForm<z.input<typeof profileSchema>, unknown, z.output<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: user.fullName, mobile: user.mobile ?? '' },
  });
  const save = useMutation({
    mutationFn: (v: z.output<typeof profileSchema>) => api.patch<User>('/me', { fullName: v.fullName, ...(v.mobile ? { mobile: v.mobile } : {}) }),
    onSuccess: ({ data }) => {
      qc.setQueryData(['me'], data);
      form.reset({ fullName: data.fullName, mobile: data.mobile ?? '' });
      toast.success('Profile saved');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const requestCode = useMutation({
    mutationFn: (channel: 'EMAIL' | 'MOBILE') => api.post('/auth/verify/request', { channel }),
    onSuccess: (_, channel) => setVerifying(channel),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Panel title="Profile" padded>
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="flex flex-col gap-5">
        <Field label="Full name" error={form.formState.errors.fullName?.message}>
          {(p) => <Input {...p} autoComplete="name" {...form.register('fullName')} />}
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Email</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[0.9375rem]">{user.email}</span>
            <VerifiedBadge ok={user.emailVerified} />
            {!user.emailVerified && (
              <Button variant="ghost" size="sm" onClick={() => requestCode.mutate('EMAIL')} loading={requestCode.isPending && requestCode.variables === 'EMAIL'}>
                Verify email
              </Button>
            )}
          </div>
        </div>
        <Field label="Mobile number" optional error={form.formState.errors.mobile?.message} hint={user.mobile && !user.mobileVerified ? 'Not verified yet.' : undefined}>
          {(p) => <Input {...p} type="tel" autoComplete="tel" {...form.register('mobile')} />}
        </Field>
        {user.mobile && (
          <div className="-mt-2 flex items-center gap-3">
            <VerifiedBadge ok={user.mobileVerified} />
            {!user.mobileVerified && (
              <Button variant="ghost" size="sm" onClick={() => requestCode.mutate('MOBILE')} loading={requestCode.isPending && requestCode.variables === 'MOBILE'}>
                Verify mobile
              </Button>
            )}
          </div>
        )}
        <div>
          <Button type="submit" loading={save.isPending} disabled={!form.formState.isDirty}>
            Save profile
          </Button>
        </div>
      </form>
      <VerifyDialog channel={verifying} onClose={() => setVerifying(null)} />
    </Panel>
  );
}

function VerifiedBadge({ ok }: { ok: boolean }) {
  return ok ? (
    <Badge tone="good" icon={BadgeCheck}>
      Verified
    </Badge>
  ) : (
    <Badge tone="warn" icon={CircleAlert}>
      Not verified
    </Badge>
  );
}

function VerifyDialog({ channel, onClose }: { channel: 'EMAIL' | 'MOBILE' | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const confirm = useMutation({
    mutationFn: () => api.post('/auth/verify/confirm', { channel, code }),
    onSuccess: () => {
      toast.success(channel === 'EMAIL' ? 'Email verified' : 'Mobile number verified');
      void qc.invalidateQueries({ queryKey: ['me'] });
      setCode('');
      onClose();
    },
  });
  return (
    <Dialog
      open={!!channel}
      onClose={onClose}
      title={channel === 'EMAIL' ? 'Verify your email' : 'Verify your mobile number'}
      description="Enter the 6-digit code we sent. It expires in 10 minutes."
      width="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => confirm.mutate()} loading={confirm.isPending} disabled={!/^\d{6}$/.test(code)}>
            Verify
          </Button>
        </>
      }
    >
      <Field label="Verification code" error={confirm.isError ? errorMessage(confirm.error) : undefined}>
        {(p) => (
          <Input {...p} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" className="tabular tracking-[0.3em]" />
        )}
      </Field>
    </Dialog>
  );
}

const pwSchema = z
  .object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'The passwords don’t match' });

function PasswordPanel() {
  const qc = useQueryClient();
  const form = useForm<z.infer<typeof pwSchema>>({ resolver: zodResolver(pwSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const change = useMutation({
    mutationFn: (v: z.infer<typeof pwSchema>) => api.post('/me/password', { currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: () => {
      form.reset();
      void qc.invalidateQueries({ queryKey: ['sessions'] });
      toast.success('Password changed. Your other devices were signed out.');
    },
  });
  const e = form.formState.errors;
  return (
    <Panel title="Password" padded>
      <form onSubmit={form.handleSubmit((v) => change.mutate(v))} noValidate className="flex flex-col gap-5">
        {change.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(change.error)}</p>}
        <Field label="Current password" error={e.currentPassword?.message}>
          {(p) => <Input {...p} type="password" autoComplete="current-password" {...form.register('currentPassword')} />}
        </Field>
        <Field label="New password" hint="At least 10 characters, with a letter and a digit." error={e.newPassword?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('newPassword')} />}
        </Field>
        <Field label="Repeat new password" error={e.confirm?.message}>
          {(p) => <Input {...p} type="password" autoComplete="new-password" {...form.register('confirm')} />}
        </Field>
        <div>
          <Button type="submit" loading={change.isPending}>
            Change password
          </Button>
        </div>
      </form>
    </Panel>
  );
}

interface SessionRow {
  id: string;
  userAgent: string | null;
  ip: string | null;
  lastActiveAt: string;
  current: boolean;
}

const deviceName = (ua: string | null) => {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
};

function SessionsPanel() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { signOut } = useSession();
  const [confirmAll, setConfirmAll] = useState(false);
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: async () => (await api.get<SessionRow[]>('/me/sessions')).data });
  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/me/sessions/${id}`),
    onSuccess: () => {
      toast.success('Device signed out');
      void qc.invalidateQueries({ queryKey: ['sessions'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const all = useMutation({
    mutationFn: () => api.post('/auth/logout-all'),
    onSuccess: async () => {
      await signOut().catch(() => undefined);
      navigate('/login', { replace: true });
    },
  });

  return (
    <Panel
      title="Where you’re signed in"
      actions={
        <Button variant="secondary" size="sm" icon={<LogOut className="size-4" />} onClick={() => setConfirmAll(true)}>
          Sign out everywhere
        </Button>
      }
    >
      {sessions.isPending ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-5 w-1/3" />
        </div>
      ) : sessions.isError ? (
        <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
      ) : (
        <ul className="divide-y divide-line">
          {sessions.data.map((s) => (
            <li key={s.id} className="flex items-center gap-4 px-5 py-3.5">
              <Laptop className="size-5 shrink-0 text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {deviceName(s.userAgent)}
                  {s.current && (
                    <Badge tone="info" className="ml-2">
                      This device
                    </Badge>
                  )}
                </p>
                <p className="text-sm text-muted">Active {timeAgo(s.lastActiveAt)}{s.ip ? `, from ${s.ip}` : ''}</p>
              </div>
              {!s.current && (
                <Button variant="ghost" size="sm" onClick={() => revoke.mutate(s.id)} loading={revoke.isPending && revoke.variables === s.id}>
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirmAll}
        title="Sign out everywhere?"
        message="Every device, including this one, will need to sign in again."
        confirmLabel="Sign out everywhere"
        tone="danger"
        loading={all.isPending}
        onConfirm={() => all.mutate()}
        onClose={() => setConfirmAll(false)}
      />
    </Panel>
  );
}
