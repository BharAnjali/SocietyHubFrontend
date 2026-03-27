import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { resolveActiveSocietyId } from '../app/activeSociety';
import { useAppSelector } from '../app/hooks';
import { useRoleAccess } from '../app/useRoleAccess';
import type { SocietyRole } from '../types/models';

type UserRow = {
  id: string;
  fullName: string;
  email: string;
  contactNumber?: string;
  flatNumber?: string;
  isAdult: boolean;
  societyRole?: { name?: string };
};

export function UsersPage() {
  const authUser = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);
  const activeSocietyId = useMemo(() => resolveActiveSocietyId(authUser, currentSociety), [authUser, currentSociety]);
  const { loaded, canManageUsers } = useRoleAccess();

  const [rows, setRows] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<SocietyRole[]>([]);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: 'User@123',
    contactNumber: '',
    flatNumber: '',
    isAdult: true,
    societyRoleId: '',
  });

  const load = async () => {
    if (authUser?.globalRole === 'SUPER_ADMIN' && !activeSocietyId) {
      setRows([]);
      setRoles([]);
      setMessage('Select a society first');
      return;
    }

    const params = activeSocietyId ? { societyId: activeSocietyId } : undefined;
    const [usersRes, rolesRes] = await Promise.all([
      apiClient.get('/users', { params }),
      apiClient.get('/roles', { params }),
    ]);
    setRows(usersRes.data);
    setRoles(rolesRes.data);
  };

  useEffect(() => {
    if (!canManageUsers) return;
    load().catch((error: any) => setMessage(error?.response?.data?.message || 'Unable to load users'));
  }, [activeSocietyId, authUser?.globalRole, canManageUsers]);

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId) {
      setMessage('Select a society first');
      return;
    }

    await apiClient.post('/users', {
      ...form,
      societyId: activeSocietyId,
      societyRoleId: form.societyRoleId || undefined,
    });

    setForm({
      fullName: '',
      email: '',
      password: 'User@123',
      contactNumber: '',
      flatNumber: '',
      isAdult: true,
      societyRoleId: '',
    });
    setMessage('User created');
    await load();
  };

  const onEdit = async (row: UserRow) => {
    const fullName = window.prompt('Update full name', row.fullName) || row.fullName;
    const contactNumber = window.prompt('Update contact number', row.contactNumber || '') || '';
    const flatNumber = window.prompt('Update flat number', row.flatNumber || '') || '';

    await apiClient.patch(`/users/${row.id}`, { fullName, contactNumber, flatNumber });
    setMessage('User updated');
    await load();
  };

  const onDelete = async (id: string) => {
    const confirmed = window.confirm('Delete this user?');
    if (!confirmed) return;
    await apiClient.delete(`/users/${id}`);
    setMessage('User deleted');
    await load();
  };

  if (!loaded) {
    return <section className="panel"><h2>Users</h2><p>Loading access...</p></section>;
  }

  if (!canManageUsers) {
    return <section className="panel"><h2>Users</h2><p>Only admin roles can manage users.</p></section>;
  }

  return (
    <>
      <section className="panel">
        <h2>User Management</h2>
        <p>Create and list society users. Adults are eligible for voting.</p>
        {message ? <p className="info-text">{message}</p> : null}
      </section>

      <section className="panel">
        <h3>Add User</h3>
        <form onSubmit={onCreate} className="grid-form two-columns">
          <label>
            Full Name
            <input value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} required />
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} required />
          </label>
          <label>
            Password
            <input type="password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} required />
          </label>
          <label>
            Contact Number
            <input value={form.contactNumber} onChange={(e) => setForm((p) => ({ ...p, contactNumber: e.target.value }))} />
          </label>
          <label>
            Flat Number
            <input value={form.flatNumber} onChange={(e) => setForm((p) => ({ ...p, flatNumber: e.target.value }))} />
          </label>
          <label>
            Role
            <select value={form.societyRoleId} onChange={(e) => setForm((p) => ({ ...p, societyRoleId: e.target.value }))}>
              <option value="">Select Role</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>{role.name}</option>
              ))}
            </select>
          </label>
          <label>
            Adult
            <select
              value={form.isAdult ? 'yes' : 'no'}
              onChange={(e) => setForm((p) => ({ ...p, isAdult: e.target.value === 'yes' }))}
            >
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </label>
          <button type="submit">Create User</button>
        </form>
      </section>

      <section className="panel">
        <h3>Users</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Contact</th>
                <th>Role</th>
                <th>Flat</th>
                <th>Adult</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.fullName}</td>
                  <td>{row.email}</td>
                  <td>{row.contactNumber || '-'}</td>
                  <td>{row.societyRole?.name || '-'}</td>
                  <td>{row.flatNumber || '-'}</td>
                  <td>{row.isAdult ? 'Yes' : 'No'}</td>
                  <td>
                    <div className="action-row">
                      <button onClick={() => onEdit(row)}>Edit</button>
                      <button className="button-secondary" onClick={() => onDelete(row.id)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
