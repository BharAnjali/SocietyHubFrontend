import type { AuthUser, Society } from '../types/models';

export function resolveActiveSocietyId(user: AuthUser | null, currentSociety: Society | null): string | undefined {
  if (!user) {
    return undefined;
  }

  if (user.globalRole === 'SUPER_ADMIN') {
    return currentSociety?.id;
  }

  return user.societyId;
}

export function resolveActiveSocietyName(user: AuthUser | null, currentSociety: Society | null): string {
  if (!user) {
    return 'No society selected';
  }

  if (user.globalRole === 'SUPER_ADMIN') {
    return currentSociety?.name || 'Choose a society from Societies page';
  }

  return currentSociety?.name || 'My Society';
}
