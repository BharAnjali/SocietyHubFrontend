import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MailOpen } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../../components/ui/Button';
import { useSession } from '../../contexts/SessionContext';
import { AuthLayout } from '../../layouts/AuthLayout';
import { api, errorMessage } from '../../services/api';

/** Invitation links land here. Signed-out visitors sign in or register first, then come back. */
export function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { user } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const back = `/invite?token=${encodeURIComponent(token)}`;
  const accept = useMutation({
    mutationFn: async () => (await api.post<{ societyId: string; societyName: string; roleSkipped: boolean }>('/invitations/accept', { token })).data,
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ['my-societies'] });
      toast.success(`You joined ${r.societyName}`);
      if (r.roleSkipped) toast.message('The role in your invitation could not be applied. Ask an administrator to assign it.');
      navigate(`/s/${r.societyId}`, { replace: true });
    },
  });

  return (
    <AuthLayout title="Accept your invitation" subtitle="Join your society on SocietyHub.">
      {!user ? (
        <div className="flex flex-col gap-3">
          <p className="text-ink-soft">Sign in with the email address the invitation was sent to, or create an account with it.</p>
          <Link to="/login" state={{ from: back }} className="inline-flex h-10 items-center justify-center rounded-[var(--radius-control)] bg-action font-medium text-white hover:bg-action-hover">
            Sign in to accept
          </Link>
          <Link to="/register" className="text-center text-sm font-medium text-action hover:underline">
            Create an account
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 rounded-[var(--radius-panel)] border border-line bg-page p-4">
            <MailOpen className="mt-0.5 size-5 shrink-0 text-action" aria-hidden />
            <p className="text-sm text-ink-soft">
              You’re signed in as <strong>{user.email}</strong>. Accepting adds this society to your account.
            </p>
          </div>
          {accept.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(accept.error)}</p>}
          <Button onClick={() => accept.mutate()} loading={accept.isPending} disabled={!token}>
            Accept invitation
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
