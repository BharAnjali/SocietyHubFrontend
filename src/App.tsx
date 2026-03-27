import { type ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAppSelector } from './app/hooks';
import { AppShell } from './components/AppShell';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AboutPage } from './pages/AboutPage';
import { FlatsPage } from './pages/FlatsPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RolesPage } from './pages/RolesPage';
import { ServicesPage } from './pages/ServicesPage';
import { SocietiesPage } from './pages/SocietiesPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { UsersPage } from './pages/UsersPage';
import { VotesPage } from './pages/VotesPage';

function HomeRedirect() {
  const user = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.globalRole === 'SUPER_ADMIN' && !currentSociety) {
    return <Navigate to="/super-admin/societies" replace />;
  }

  return <Navigate to="/app/home" replace />;
}

function SocietyContextGate({ children }: { children: ReactElement }) {
  const user = useAppSelector((state) => state.auth.user);
  const currentSociety = useAppSelector((state) => state.society.currentSociety);

  if (user?.globalRole === 'SUPER_ADMIN' && !currentSociety) {
    return <Navigate to="/super-admin/societies" replace />;
  }

  return children;
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      <Route
        path="/super-admin/societies"
        element={
          <ProtectedRoute allow={['SUPER_ADMIN']}>
            <SocietiesPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <SocietyContextGate>
              <AppShell />
            </SocietyContextGate>
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<HomePage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="services" element={<ServicesPage />} />
        <Route path="flats" element={<FlatsPage />} />
        <Route path="votes" element={<VotesPage />} />
        <Route path="about" element={<AboutPage />} />
      </Route>

      <Route path="/super-admin" element={<Navigate to="/super-admin/societies" replace />} />
      <Route path="/society" element={<Navigate to="/app/home" replace />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
