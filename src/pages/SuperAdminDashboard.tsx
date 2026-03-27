import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { TopBar } from '../components/TopBar';
import { createSocietyThunk, fetchSocietiesThunk, setCurrentSociety } from '../features/society/societySlice';

export function SuperAdminDashboard() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { societiesList, status, error } = useAppSelector((state) => state.society);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  useEffect(() => {
    dispatch(fetchSocietiesThunk());
  }, [dispatch]);

  const onCreateSociety = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.trim()) {
      return;
    }

    await dispatch(createSocietyThunk({ name, address }));
    setName('');
    setAddress('');
  };

  const openSociety = (society: { id: string; name: string; address?: string }) => {
    dispatch(setCurrentSociety(society));
    navigate('/society');
  };

  return (
    <main className="dashboard-layout">
      <TopBar />

      <section className="panel">
        <h2>Super Admin Dashboard</h2>
        <p>Manage all societies and open society-level operations.</p>
      </section>

      <section className="panel">
        <h3>Add Society</h3>
        <form onSubmit={onCreateSociety} className="grid-form two-columns">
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
              <button onClick={() => openSociety(society)}>Enter Society Dashboard</button>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
