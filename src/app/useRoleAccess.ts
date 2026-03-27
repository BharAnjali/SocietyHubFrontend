import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAppSelector } from './hooks';

export function useRoleAccess() {
  const user = useAppSelector((state) => state.auth.user);
  const [serviceKeys, setServiceKeys] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const loadRoleServices = async () => {
      if (!user) {
        setServiceKeys(new Set());
        setLoaded(true);
        return;
      }

      if (user.globalRole === 'SUPER_ADMIN') {
        setServiceKeys(new Set(['manage_users', 'manage_roles', 'manage_services', 'manage_flats', 'create_poll']));
        setLoaded(true);
        return;
      }

      if (!user.societyRole) {
        setServiceKeys(new Set());
        setLoaded(true);
        return;
      }

      try {
        const rolesRes = await apiClient.get('/roles');
        const roleName = user.societyRole.trim().toLowerCase();
        const matchedRole = (rolesRes.data as Array<{ id: string; name: string }>).find(
          (role) => role.name.trim().toLowerCase() === roleName,
        );

        if (!matchedRole) {
          setServiceKeys(new Set());
          setLoaded(true);
          return;
        }

        const mappingRes = await apiClient.get(`/services/role/${matchedRole.id}`);
        const keys = new Set(
          (mappingRes.data as Array<{ service?: { key?: string } }>)
            .map((entry) => entry.service?.key)
            .filter((key): key is string => !!key),
        );
        setServiceKeys(keys);
      } catch {
        setServiceKeys(new Set());
      } finally {
        setLoaded(true);
      }
    };

    setLoaded(false);
    loadRoleServices();
  }, [user]);

  const isAdminByRoleName = user?.societyRole?.trim().toLowerCase() === 'admin';

  return {
    loaded,
    serviceKeys,
    canManageUsers: user?.globalRole === 'SUPER_ADMIN' || isAdminByRoleName || serviceKeys.has('manage_users'),
    canManageRoles: user?.globalRole === 'SUPER_ADMIN' || isAdminByRoleName || serviceKeys.has('manage_roles'),
    canManageServices: user?.globalRole === 'SUPER_ADMIN' || isAdminByRoleName || serviceKeys.has('manage_services'),
    canManageFlats: user?.globalRole === 'SUPER_ADMIN' || isAdminByRoleName || serviceKeys.has('manage_flats'),
    canCreatePoll: user?.globalRole === 'SUPER_ADMIN' || isAdminByRoleName || serviceKeys.has('create_poll'),
  };
}
