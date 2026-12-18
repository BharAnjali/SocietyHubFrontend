import { CircleAlert, Compass, ShieldOff } from 'lucide-react';
import { Link, useRouteError } from 'react-router-dom';
import { EmptyState } from '../../components/ui/States';

export function ForbiddenPage() {
  return (
    <EmptyState
      icon={ShieldOff}
      title="You don’t have access to this page"
      action={
        <Link to="/" className="font-medium text-action hover:underline">
          Go to your home page
        </Link>
      }
    >
      Your roles in this society don’t include it. Ask a society administrator if you need access.
    </EmptyState>
  );
}

export function NotFoundPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-page">
      <EmptyState
        icon={Compass}
        title="Page not found"
        action={
          <Link to="/" className="font-medium text-action hover:underline">
            Go to your home page
          </Link>
        }
      >
        The link may be old, or the page may have moved.
      </EmptyState>
    </div>
  );
}

/** Shown instead of a blank screen if a page crashes. */
export function CrashPage() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);
  return (
    <div className="grid min-h-dvh place-items-center bg-page p-6">
      <EmptyState
        icon={CircleAlert}
        title="This page hit a problem"
        action={
          <a href="/" className="font-medium text-action hover:underline">
            Reload SocietyHub
          </a>
        }
      >
        Reloading usually fixes it. If it keeps happening, tell your society administrator what you were doing.
      </EmptyState>
    </div>
  );
}
