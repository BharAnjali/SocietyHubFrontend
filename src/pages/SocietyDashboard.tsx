import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { TopBar } from '../components/TopBar';
import { fetchVotesBySocietyThunk } from '../features/votes/votesSlice';
import type { Flat, ServiceCatalog, SocietyRole } from '../types/models';

export function SocietyDashboard() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((state) => state.auth.user);
  const chosenSociety = useAppSelector((state) => state.society.currentSociety);
  const voteState = useAppSelector((state) => state.votes);

  const activeSocietyId = useMemo(() => {
    if (authUser?.globalRole === 'SUPER_ADMIN') {
      return chosenSociety?.id;
    }
    return authUser?.societyId;
  }, [authUser, chosenSociety]);

  const [roles, setRoles] = useState<SocietyRole[]>([]);
  const [services, setServices] = useState<ServiceCatalog[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [roleName, setRoleName] = useState('Treasurer');
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [flatForm, setFlatForm] = useState({ unitNumber: '', membersCount: 1, adultsCount: 1 });
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState('Yes,No');
  const [message, setMessage] = useState('');

  const canManage = authUser?.globalRole === 'SUPER_ADMIN' || authUser?.societyRole === 'Admin';

  useEffect(() => {
    if (!activeSocietyId) {
      return;
    }

    const load = async () => {
      try {
        const [rolesRes, servicesRes, flatsRes] = await Promise.all([
          apiClient.get('/roles'),
          apiClient.get('/services'),
          apiClient.get('/flats'),
        ]);

        setRoles(rolesRes.data);
        setServices(servicesRes.data);
        setFlats(flatsRes.data);
        dispatch(fetchVotesBySocietyThunk(activeSocietyId));
      } catch (error: any) {
        setMessage(error?.response?.data?.message || 'Failed loading society dashboard data');
      }
    };

    load();
  }, [activeSocietyId, dispatch]);

  const createRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId) return;

    await apiClient.post('/roles', { name: roleName, societyId: activeSocietyId });
    const rolesRes = await apiClient.get('/roles');
    setRoles(rolesRes.data);
    setRoleName('');
  };

  const assignServices = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedRoleId || selectedServices.length === 0) return;

    await apiClient.post('/services/assign-role-services', {
      roleId: selectedRoleId,
      serviceIds: selectedServices,
    });
    setMessage('Services assigned to role');
  };

  const addFlat = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId) return;

    await apiClient.post('/flats', {
      societyId: activeSocietyId,
      unitNumber: flatForm.unitNumber,
      membersCount: Number(flatForm.membersCount),
      adultsCount: Number(flatForm.adultsCount),
    });

    const flatsRes = await apiClient.get('/flats');
    setFlats(flatsRes.data);
    setFlatForm({ unitNumber: '', membersCount: 1, adultsCount: 1 });
  };

  const createPoll = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId) return;

    const options = pollOptions
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);

    await apiClient.post('/votes', {
      societyId: activeSocietyId,
      question: pollQuestion,
      options,
      allowedRoleNames: ['Admin', 'Member', 'Security', 'Treasurer'],
      isActive: true,
    });

    await dispatch(fetchVotesBySocietyThunk(activeSocietyId));
    setPollQuestion('');
    setPollOptions('Yes,No');
  };

  const respondPoll = async (pollId: string, optionIndex: number) => {
    if (!activeSocietyId) return;

    await apiClient.post(`/votes/${pollId}/respond`, { optionIndex });
    await dispatch(fetchVotesBySocietyThunk(activeSocietyId));
  };

  const title = authUser?.globalRole === 'SUPER_ADMIN' ? chosenSociety?.name || 'Select a society first' : 'My Society Dashboard';

  return (
    <main className="dashboard-layout">
      <TopBar />
      <section className="panel">
        <div className="row-space">
          <h2>{title}</h2>
          {authUser?.globalRole === 'SUPER_ADMIN' ? <button onClick={() => navigate('/super-admin')}>Back to societies</button> : null}
        </div>
        <p>Manage users, roles, flats, services, and voting inside the selected society.</p>
        {message ? <p className="info-text">{message}</p> : null}
      </section>

      {canManage ? (
        <section className="panel">
          <h3>Create Society Role</h3>
          <form className="grid-form" onSubmit={createRole}>
            <input value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="Role name" required />
            <button type="submit">Add Role</button>
          </form>
        </section>
      ) : null}

      {canManage ? (
        <section className="panel">
          <h3>Role-Service Mapping</h3>
          <form className="grid-form two-columns" onSubmit={assignServices}>
            <label>
              Select Role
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
                onChange={(e) =>
                  setSelectedServices(Array.from(e.target.selectedOptions).map((option) => option.value))
                }
              >
                {services.map((service) => (
                  <option key={service.id} value={service.id}>{service.name}</option>
                ))}
              </select>
            </label>
            <button type="submit">Assign Services</button>
          </form>
        </section>
      ) : null}

      {canManage ? (
        <section className="panel">
          <h3>Flats and Members</h3>
          <form className="grid-form three-columns" onSubmit={addFlat}>
            <input
              placeholder="Flat number"
              value={flatForm.unitNumber}
              onChange={(e) => setFlatForm((prev) => ({ ...prev, unitNumber: e.target.value }))}
              required
            />
            <input
              type="number"
              min={0}
              value={flatForm.membersCount}
              onChange={(e) => setFlatForm((prev) => ({ ...prev, membersCount: Number(e.target.value) }))}
              required
            />
            <input
              type="number"
              min={0}
              value={flatForm.adultsCount}
              onChange={(e) => setFlatForm((prev) => ({ ...prev, adultsCount: Number(e.target.value) }))}
              required
            />
            <button type="submit">Add Flat</button>
          </form>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Flat</th>
                  <th>Members</th>
                  <th>Adults</th>
                </tr>
              </thead>
              <tbody>
                {flats.map((flat) => (
                  <tr key={flat.id}>
                    <td>{flat.unitNumber}</td>
                    <td>{flat.membersCount}</td>
                    <td>{flat.adultsCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="panel">
        <h3>Voting</h3>
        {canManage ? (
          <form className="grid-form" onSubmit={createPoll}>
            <input
              placeholder="Poll question"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              required
            />
            <input
              placeholder="Comma separated options"
              value={pollOptions}
              onChange={(e) => setPollOptions(e.target.value)}
              required
            />
            <button type="submit">Create Poll</button>
          </form>
        ) : null}

        <div className="cards-grid">
          {voteState.results.map((poll) => (
            <article key={poll.id} className="mini-card">
              <h4>{poll.question}</h4>
              <p>Total Votes: {poll.totalVotes}</p>
              <ul className="result-list">
                {poll.results.map((result, index) => (
                  <li key={result.option}>
                    <span>{result.option}: {result.votes}</span>
                    <button onClick={() => respondPoll(poll.id, index)}>Vote</button>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
