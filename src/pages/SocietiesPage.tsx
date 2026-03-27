import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { createSocietyThunk, fetchSocietiesThunk, setCurrentSociety } from '../features/society/societySlice';

export function SocietiesPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { societiesList, status, error } = useAppSelector((state) => state.society);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  useEffect(() => {
    dispatch(fetchSocietiesThunk());
  }, [dispatch]);

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) return;

    await dispatch(createSocietyThunk({ name, address }));
    setName('');
    setAddress('');
  };

  const enterSociety = (society: { id: string; name: string; address?: string }) => {
    dispatch(setCurrentSociety(society));
    navigate('/app/home');
  };

  const onEdit = async (id: string, currentName: string, currentAddress?: string) => {
    const name = window.prompt('Update society name', currentName);
    if (!name || !name.trim()) return;
    const address = window.prompt('Update address', currentAddress || '') || '';
    await apiClient.patch(`/societies/${id}`, { name, address });
    await dispatch(fetchSocietiesThunk());
  };

  const onDelete = async (id: string) => {
    const confirmed = window.confirm('Delete this society? This will remove related scoped records.');
    if (!confirmed) return;
    await apiClient.delete(`/societies/${id}`);
    await dispatch(fetchSocietiesThunk());
  };

  return (
    <>
      <section className="panel">
        <h2>Society Management</h2>
        <p>Choose one society to enter its dedicated dashboard context.</p>
      </section>

      <section className="panel">
        <h3>Add Society</h3>
        <form onSubmit={onCreate} className="grid-form two-columns">
          <label>
            Society Name
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            Address
            <input value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <button type="submit">Create Society</button>
        </form>
      </section>

      <section className="panel">
        <h3>All Societies</h3>
        {status === 'loading' ? <p>Loading societies...</p> : null}
        {error ? <p className="error-text">{error}</p> : null}
        <div className="cards-grid">
          {societiesList.map((society) => (
            <article key={society.id} className="mini-card">
              <h4>{society.name}</h4>
              <p>{society.address || 'No address provided'}</p>
              <button onClick={() => enterSociety(society)}>Visit Society Dashboard</button>
              <div className="action-row">
                <button onClick={() => onEdit(society.id, society.name, society.address)}>Edit</button>
                <button className="button-secondary" onClick={() => onDelete(society.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
