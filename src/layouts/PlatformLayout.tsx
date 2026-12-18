import { Outlet } from 'react-router-dom';
import { SocietyPlaque } from '../components/layout/SocietyPlaque';
import { useSession } from '../contexts/SessionContext';
import { ForbiddenPage } from '../features/auth/StatusPages';
import { PLATFORM_NAV, visibleGroups } from '../features/navigation';
import { AppShell } from './AppShell';

export function PlatformLayout() {
  const { isPlatformUser, canPlatform } = useSession();
  return (
    <AppShell groups={visibleGroups(PLATFORM_NAV, canPlatform)} plaque={<SocietyPlaque current={{ name: 'Platform', caption: 'All societies' }} />}>
      {isPlatformUser ? <Outlet /> : <ForbiddenPage />}
    </AppShell>
  );
}
