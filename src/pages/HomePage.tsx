import { useAppSelector } from '../app/hooks';

export function HomePage() {
  const user = useAppSelector((state) => state.auth.user);

  return (
    <section className="panel">
      <h2>Home</h2>
      <p>
        Welcome {user?.fullName}. Use the left drawer to open users, flats, roles, services, voting, and about pages for the selected society.
      </p>
      <div className="cards-grid">
        <article className="mini-card">
          <h4>Role-based Navigation</h4>
          <p>Each role sees only relevant management pages.</p>
        </article>
        <article className="mini-card">
          <h4>Society Scope</h4>
          <p>Super Admin can switch society, all other roles are scoped to their own society.</p>
        </article>
        <article className="mini-card">
          <h4>Voting Security</h4>
          <p>Adults-only anonymous voting with result aggregation.</p>
        </article>
      </div>
    </section>
  );
}
