import { Link } from 'react-router-dom';

export function UnauthorizedPage() {
  return (
    <main className="centered-card">
      <h2>Access denied</h2>
      <p>Your account does not have permission for that section.</p>
      <Link to="/login">Back to login</Link>
    </main>
  );
}
