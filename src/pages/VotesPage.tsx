import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { resolveActiveSocietyId } from '../app/activeSociety';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { useRoleAccess } from '../app/useRoleAccess';
import { fetchVotesBySocietyThunk } from '../features/votes/votesSlice';

export function VotesPage() {
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);
  const voteState = useAppSelector((state) => state.votes);
  const activeSocietyId = useMemo(() => resolveActiveSocietyId(authUser, currentSociety), [authUser, currentSociety]);
  const { canCreatePoll } = useRoleAccess();

  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState('Yes,No');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!activeSocietyId) {
      return;
    }

    dispatch(fetchVotesBySocietyThunk(activeSocietyId));
  }, [activeSocietyId, dispatch]);

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeSocietyId) {
      setMessage('Select a society first');
      return;
    }

    const parsedOptions = options
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    await apiClient.post('/votes', {
      societyId: activeSocietyId,
      question,
      options: parsedOptions,
      allowedRoleNames: ['Admin', 'Member', 'Security', 'Treasurer'],
      isActive: true,
    });

    setQuestion('');
    setOptions('Yes,No');
    setMessage('Poll created');
    await dispatch(fetchVotesBySocietyThunk(activeSocietyId));
  };

  const onVote = async (pollId: string, optionIndex: number) => {
    if (!activeSocietyId) return;
    await apiClient.post(`/votes/${pollId}/respond`, { optionIndex });
    await dispatch(fetchVotesBySocietyThunk(activeSocietyId));
  };

  return (
    <>
      <section className="panel">
        <h2>Voting</h2>
        <p>Anonymous voting. Adults-only participation enforced by backend.</p>
        {message ? <p className="info-text">{message}</p> : null}
      </section>

      {canCreatePoll ? (
        <section className="panel">
          <h3>Create Poll</h3>
          <form className="grid-form" onSubmit={onCreate}>
            <input placeholder="Poll question" value={question} onChange={(e) => setQuestion(e.target.value)} required />
            <input placeholder="Comma separated options" value={options} onChange={(e) => setOptions(e.target.value)} required />
            <button type="submit">Create Poll</button>
          </form>
        </section>
      ) : null}

      <section className="panel">
        <h3>Polls</h3>
        {voteState.status === 'loading' ? <p>Loading polls...</p> : null}
        {voteState.error ? <p className="error-text">{voteState.error}</p> : null}
        <div className="cards-grid">
          {voteState.results.map((poll) => (
            <article key={poll.id} className="mini-card">
              <h4>{poll.question}</h4>
              <p>Total Votes: {poll.totalVotes}</p>
              <ul className="result-list">
                {poll.results.map((result, index) => (
                  <li key={result.option}>
                    <span>{result.option}: {result.votes}</span>
                    <button onClick={() => onVote(poll.id, index)}>Vote</button>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
