import { Building, UserRound } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { SocietyPlaque } from '../components/layout/SocietyPlaque';
import { useSession } from '../contexts/SessionContext';
import type { NavGroup } from '../features/navigation';
import { AppShell } from './AppShell';

const NAV: NavGroup[] = [
  {
    items: [
      { label: 'My societies', to: '/societies', icon: Building, anyOf: ['*'] },
      { label: 'Account settings', to: '/account', icon: UserRound, anyOf: ['*'] },
    ],
  },
];

/** Pages about the person rather than a society: memberships, joining, account. */
export function PersonalLayout() {
  const { user } = useSession();
  return (
    <AppShell groups={NAV} plaque={<SocietyPlaque current={{ name: user?.fullName ?? 'You', caption: 'Personal' }} />}>
      <Outlet />
    </AppShell>
  );
}
