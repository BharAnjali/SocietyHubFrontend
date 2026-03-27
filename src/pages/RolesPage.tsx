import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { resolveActiveSocietyId } from '../app/activeSociety';
import { useAppSelector } from '../app/hooks';
import { useRoleAccess } from '../app/useRoleAccess';
import type { SocietyRole } from '../types/models';

export function RolesPage() {
  const authUser = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);
  const activeSocietyId = useMemo(() => resolveActiveSocietyId(authUser, currentSociety), [authUser, currentSociety]);
  const { loaded, canManageRoles } = useRoleAccess();

  const [rows, setRows] = useState<SocietyRole[]>([]);
  const [roleName, setRoleName] = useState('');
  const [message, setMessage] = useState('');
  const load = async () => {
    if (authUser?.globalRole === 'SUPER_ADMIN' && !activeSocietyId) {
      setRows([]);
      setMessage('Select a society first');
      return;
    }

    const params = activeSocietyId ? { societyId: activeSocietyId } : undefined;
    const response = await apiClient.get('/roles', { params });
    setRows(response.data);
  };

  useEffect(() => {
    if (!canManageRoles) return;
    load().catch((error: any) => setMessage(error?.response?.data?.message || 'Unable to load roles'));
  }, [activeSocietyId, authUser?.globalRole, canManageRoles]);

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId || !roleName.trim()) {
      setMessage('Select a society and role name');
      return;
    }

    await apiClient.post('/roles', { name: roleName, societyId: activeSocietyId });
    setRoleName('');
    await load();
  };

  const onEdit = async (id: string, currentName: string, currentDescription?: string) => {
    const name = window.prompt('Update role name', currentName);
    if (!name || !name.trim()) return;
    const description = window.prompt('Update description', currentDescription || '') || '';
    await apiClient.patch(`/roles/${id}`, { name, description });
    setMessage('Role updated');
    await load();
  };

  const onDelete = async (id: string) => {
    const confirmed = window.confirm('Delete this role?');
    if (!confirmed) return;
    await apiClient.delete(`/roles/${id}`);
    setMessage('Role deleted');
    await load();
  };

  if (!loaded) {
    return <section className="panel"><h2>Roles</h2><p>Loading access...</p></section>;
  }

  if (!canManageRoles) {
    return <section className="panel"><h2>Roles</h2><p>Only admin roles can manage role definitions.</p></section>;
  }

  return (
    <>
      <section className="panel">
        <h2>Role Management</h2>
        <p>Create society-specific roles like Treasurer, Security, and Committee Member.</p>
        {message ? <p className="info-text">{message}</p> : null}
      </section>

      <section className="panel">
        <h3>Add Role</h3>
        <form className="grid-form" onSubmit={onCreate}>
          <input value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="Role name" required />
          <button type="submit">Create Role</button>
        </form>
      </section>

      <section className="panel">
        <h3>Roles</h3>
        <div className="cards-grid">
          {rows.map((row) => (
            <article className="mini-card" key={row.id}>
              <h4>{row.name}</h4>
              <p>{row.description || 'No description'}</p>
              <div className="action-row">
                <button onClick={() => onEdit(row.id, row.name, row.description)}>Edit</button>
                <button className="button-secondary" onClick={() => onDelete(row.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
