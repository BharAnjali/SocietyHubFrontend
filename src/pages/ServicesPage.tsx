import { type FormEvent, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { resolveActiveSocietyId } from '../app/activeSociety';
import { useAppSelector } from '../app/hooks';
import { useRoleAccess } from '../app/useRoleAccess';
import type { ServiceCatalog, SocietyRole } from '../types/models';

export function ServicesPage() {
  const authUser = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);
  const activeSocietyId = resolveActiveSocietyId(authUser, currentSociety);
  const { loaded, canManageServices } = useRoleAccess();

  const [roles, setRoles] = useState<SocietyRole[]>([]);
  const [services, setServices] = useState<ServiceCatalog[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  const load = async () => {
    if (authUser?.globalRole === 'SUPER_ADMIN' && !activeSocietyId) {
      setRoles([]);
      setServices([]);
      setMessage('Select a society first');
      return;
    }

    const params = activeSocietyId ? { societyId: activeSocietyId } : undefined;
    const [rolesRes, servicesRes] = await Promise.all([apiClient.get('/roles', { params }), apiClient.get('/services')]);
    setRoles(rolesRes.data);
    setServices(servicesRes.data);
  };

  useEffect(() => {
    if (!canManageServices) return;
    load().catch((error: any) => setMessage(error?.response?.data?.message || 'Unable to load service mapping data'));
  }, [activeSocietyId, authUser?.globalRole, canManageServices]);

  const onAssign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRoleId || selectedServices.length === 0) {
      setMessage('Select role and one or more services');
      return;
    }

    await apiClient.post('/services/assign-role-services', {
      roleId: selectedRoleId,
      serviceIds: selectedServices,
    });

    setMessage('Services assigned');
  };

  if (!loaded) {
    return <section className="panel"><h2>Services</h2><p>Loading access...</p></section>;
  }

  if (!canManageServices) {
    return <section className="panel"><h2>Services</h2><p>Only admin roles can assign services to roles.</p></section>;
  }

  return (
    <>
      <section className="panel">
        <h2>Role-Service Mapping</h2>
        <p>Assign accounts, security, donation, and poll-creation capabilities to society roles.</p>
        {message ? <p className="info-text">{message}</p> : null}
      </section>

      <section className="panel">
        <h3>Assign Services</h3>
        <form className="grid-form two-columns" onSubmit={onAssign}>
          <label>
            Role
            <select value={selectedRoleId} onChange={(e) => setSelectedRoleId(e.target.value)} required>
              <option value="">Select role</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>{role.name}</option>
              ))}
            </select>
          </label>

          <label>
            Services
            <select
              multiple
              value={selectedServices}
              onChange={(e) => setSelectedServices(Array.from(e.target.selectedOptions).map((option) => option.value))}
            >
              {services.map((service) => (
                <option key={service.id} value={service.id}>{service.name}</option>
              ))}
            </select>
          </label>
          <button type="submit">Save Mapping</button>
        </form>
      </section>

      <section className="panel">
        <h3>Service Catalog</h3>
        <div className="cards-grid">
          {services.map((service) => (
            <article className="mini-card" key={service.id}>
              <h4>{service.name}</h4>
              <p>{service.key}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
