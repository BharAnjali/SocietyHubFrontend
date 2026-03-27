import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { resolveActiveSocietyId } from '../app/activeSociety';
import { useAppSelector } from '../app/hooks';
import { useRoleAccess } from '../app/useRoleAccess';
import type { Flat } from '../types/models';

export function FlatsPage() {
  const authUser = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);
  const activeSocietyId = useMemo(() => resolveActiveSocietyId(authUser, currentSociety), [authUser, currentSociety]);
  const { loaded, canManageFlats } = useRoleAccess();

  const [rows, setRows] = useState<Flat[]>([]);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({ unitNumber: '', membersCount: 1, adultsCount: 1 });

  const load = async () => {
    if (authUser?.globalRole === 'SUPER_ADMIN' && !activeSocietyId) {
      setRows([]);
      setMessage('Select a society first');
      return;
    }

    const params = activeSocietyId ? { societyId: activeSocietyId } : undefined;
    const response = await apiClient.get('/flats', { params });
    setRows(response.data);
  };

  useEffect(() => {
    if (!canManageFlats) return;
    load().catch((error: any) => setMessage(error?.response?.data?.message || 'Unable to load flats'));
  }, [activeSocietyId, authUser?.globalRole, canManageFlats]);

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId) {
      setMessage('Select a society first');
      return;
    }

    await apiClient.post('/flats', {
      societyId: activeSocietyId,
      unitNumber: form.unitNumber,
      membersCount: Number(form.membersCount),
      adultsCount: Number(form.adultsCount),
    });

    setForm({ unitNumber: '', membersCount: 1, adultsCount: 1 });
    await load();
  };

  const onEdit = async (row: Flat) => {
    const unitNumber = window.prompt('Update flat number', row.unitNumber) || row.unitNumber;
    const membersCount = Number(window.prompt('Update member count', String(row.membersCount)) || row.membersCount);
    const adultsCount = Number(window.prompt('Update adult count', String(row.adultsCount)) || row.adultsCount);
    await apiClient.patch(`/flats/${row.id}`, { unitNumber, membersCount, adultsCount });
    setMessage('Flat updated');
    await load();
  };

  const onDelete = async (id: string) => {
    const confirmed = window.confirm('Delete this flat?');
    if (!confirmed) return;
    await apiClient.delete(`/flats/${id}`);
    setMessage('Flat deleted');
    await load();
  };

  if (!loaded) {
    return <section className="panel"><h2>Flats</h2><p>Loading access...</p></section>;
  }

  if (!canManageFlats) {
    return <section className="panel"><h2>Flats</h2><p>Only admin roles can manage flats and member counts.</p></section>;
  }

  return (
    <>
      <section className="panel">
        <h2>Flat Management</h2>
        <p>Track total members and adult counts per flat.</p>
        {message ? <p className="info-text">{message}</p> : null}
      </section>

      <section className="panel">
        <h3>Add Flat</h3>
        <form className="grid-form three-columns" onSubmit={onCreate}>
          <input
            placeholder="Flat Number"
            value={form.unitNumber}
            onChange={(e) => setForm((p) => ({ ...p, unitNumber: e.target.value }))}
            required
          />
          <input
            type="number"
            min={0}
            value={form.membersCount}
            onChange={(e) => setForm((p) => ({ ...p, membersCount: Number(e.target.value) }))}
            required
          />
          <input
            type="number"
            min={0}
            value={form.adultsCount}
            onChange={(e) => setForm((p) => ({ ...p, adultsCount: Number(e.target.value) }))}
            required
          />
          <button type="submit">Add Flat</button>
        </form>
      </section>

      <section className="panel">
        <h3>Flats</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Flat</th>
                <th>Members</th>
                <th>Adults</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.unitNumber}</td>
                  <td>{row.membersCount}</td>
                  <td>{row.adultsCount}</td>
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
