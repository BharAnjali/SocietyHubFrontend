import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router-dom';
import { Spinner } from '../components/ui/States';
import { useAccess } from '../contexts/AccessContext';
import { AccountPage } from '../features/account/AccountPage';
import { AuditLogPage } from '../features/audit/AuditLogPage';
import { AcceptInvitePage } from '../features/auth/AcceptInvitePage';
import { LoginPage } from '../features/auth/LoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from '../features/auth/PasswordPages';
import { RegisterPage } from '../features/auth/RegisterPage';
import { CrashPage, NotFoundPage } from '../features/auth/StatusPages';
import { SocietyDashboard } from '../features/dashboard/SocietyDashboard';
import { DocumentsPage } from '../features/documents/DocumentsPage';
import { FlatDetailPage } from '../features/flats/FlatDetailPage';
import { FlatsPage } from '../features/flats/FlatsPage';
import { AnnouncementsPage } from '../features/announcements/AnnouncementsPage';
import { CommitteeDetailPage, CommitteesPage } from '../features/committees/CommitteesPages';
import { ElectionDetailPage } from '../features/elections/ElectionDetailPage';
import { ElectionsPage } from '../features/elections/ElectionsPage';
import { MeetingDetailPage, MeetingsPage, TasksPage } from '../features/meetings/MeetingsPages';
import { BillingPage } from '../features/finance/BillingPage';
import { DuesPage } from '../features/finance/DuesPage';
import { ExpensesPage } from '../features/finance/ExpensesPage';
import { ComplaintDetailPage } from '../features/complaints/ComplaintDetailPage';
import { ComplaintsPage } from '../features/complaints/ComplaintsPage';
import { ServicesPage } from '../features/services/ServicesPage';
import { StaffPage } from '../features/staff/StaffPage';
import { StaffTasksPage } from '../features/staff/StaffTasksPage';
import { VisitorsPage } from '../features/visitors/VisitorsPage';
import { AmenitiesPage } from '../features/facilities/AmenitiesPage';
import { EmergencyPage } from '../features/facilities/EmergencyPage';
import { InventoryPage } from '../features/facilities/InventoryPage';
import { LostFoundPage } from '../features/facilities/LostFoundPage';
import { ParkingPage } from '../features/facilities/ParkingPage';
import { UtilitiesPage } from '../features/facilities/UtilitiesPage';
import { VehiclesPetsPage } from '../features/facilities/VehiclesPetsPage';
import { MembersPage } from '../features/memberships/MembersPage';
import { ResidentsPage } from '../features/residents/ResidentsPage';
import { PlatformRoleEditorPage, PlatformRolesPage, SocietyRoleEditorPage, SocietyRolesPage } from '../features/permissions/RolesPages';
import { PlatformSocietiesPage } from '../features/platform/PlatformSocietiesPage';
import { PlatformUsersPage } from '../features/platform/PlatformUsersPage';
import { HomeRedirect } from '../features/societies/HomeRedirect';
import { MySocietiesPage } from '../features/societies/MySocietiesPage';
import { SocietyProfilePage } from '../features/societies/SocietyProfilePage';
import { PersonalLayout } from '../layouts/PersonalLayout';
import { PlatformLayout } from '../layouts/PlatformLayout';
import { SocietyLayout } from '../layouts/SocietyLayout';
import { RedirectIfAuthed, RequireAuth, RequirePermission, RequirePlatform } from './guards';

// Charts are only used on the platform overview: keep them out of everyone else's download.
const PlatformDashboard = lazy(() => import('../features/platform/PlatformDashboard').then((m) => ({ default: m.PlatformDashboard })));

const FinanceOverview = lazy(() => import('../features/finance/FinanceOverview').then((m) => ({ default: m.FinanceOverview })));

function SocietyAudit() {
  const { societyId } = useAccess();
  return <AuditLogPage path={`/societies/${societyId}/audit`} title="Audit log" description="Every change made in this society, and who made it." />;
}

const p = (anyOf: string[], el: React.ReactNode) => <RequirePermission anyOf={anyOf}>{el}</RequirePermission>;
const pp = (anyOf: string[], el: React.ReactNode) => <RequirePlatform anyOf={anyOf}>{el}</RequirePlatform>;

export const routes = [
  {
    element: <RedirectIfAuthed />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/invite', element: <AcceptInvitePage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/', element: <HomeRedirect /> },
      {
        element: <PersonalLayout />,
        children: [
          { path: '/societies', element: <MySocietiesPage /> },
          { path: '/account', element: <AccountPage /> },
        ],
      },
      {
        path: '/s/:societyId',
        element: <SocietyLayout />,
        children: [
          { index: true, element: p(['society.view'], <SocietyDashboard />) },
          { path: 'members', element: p(['memberships.view'], <MembersPage />) },
          { path: 'flats', element: p(['flats.view'], <FlatsPage />) },
          { path: 'flats/:flatId', element: p(['flats.view'], <FlatDetailPage />) },
          { path: 'residents', element: p(['residents.view'], <ResidentsPage />) },
          { path: 'documents', element: p(['documents.view'], <DocumentsPage />) },
          { path: 'announcements', element: p(['announcements.view'], <AnnouncementsPage />) },
          { path: 'elections', element: p(['elections.view'], <ElectionsPage />) },
          { path: 'elections/:electionId', element: p(['elections.view'], <ElectionDetailPage />) },
          { path: 'committees', element: p(['committees.view'], <CommitteesPage />) },
          { path: 'committees/:committeeId', element: p(['committees.view'], <CommitteeDetailPage />) },
          { path: 'meetings', element: p(['meetings.view'], <MeetingsPage />) },
          { path: 'meetings/:meetingId', element: p(['meetings.view'], <MeetingDetailPage />) },
          { path: 'tasks', element: p(['meetings.manage_action_items'], <TasksPage />) },
          { path: 'dues', element: p(['maintenance.view'], <DuesPage />) },
          { path: 'billing', element: p(['maintenance.view'], <BillingPage />) },
          { path: 'expenses', element: p(['expenses.view'], <ExpensesPage />) },
          { path: 'finance', element: p(['reports.financial'], <Suspense fallback={<Spinner />}><FinanceOverview /></Suspense>) },
          { path: 'complaints', element: p(['complaints.view', 'complaints.create'], <ComplaintsPage />) },
          { path: 'complaints/:complaintId', element: p(['complaints.view', 'complaints.create'], <ComplaintDetailPage />) },
          { path: 'visitors', element: p(['visitors.view', 'visitors.register', 'visitors.preapprove', 'visitors.approve'], <VisitorsPage />) },
          { path: 'staff', element: p(['staff.view'], <StaffPage />) },
          { path: 'staff-tasks', element: p(['staff.tasks.view', 'staff.tasks.manage'], <StaffTasksPage />) },
          { path: 'services', element: p(['services.view', 'services.manage'], <ServicesPage />) },
          { path: 'amenities', element: p(['amenities.view', 'amenities.manage'], <AmenitiesPage />) },
          { path: 'parking', element: p(['parking.view'], <ParkingPage />) },
          { path: 'vehicles', element: p(['vehicles.view', 'pets.view'], <VehiclesPetsPage />) },
          { path: 'lost-found', element: p(['lostfound.view'], <LostFoundPage />) },
          { path: 'emergency', element: p(['emergency.view', 'emergency.broadcast'], <EmergencyPage />) },
          { path: 'inventory', element: p(['inventory.view'], <InventoryPage />) },
          { path: 'utilities', element: p(['utilities.view'], <UtilitiesPage />) },
          { path: 'roles', element: p(['roles.view'], <SocietyRolesPage />) },
          { path: 'roles/:roleId', element: p(['roles.view'], <SocietyRoleEditorPage />) },
          { path: 'profile', element: p(['society.view'], <SocietyProfilePage />) },
          { path: 'audit', element: p(['audit.view'], <SocietyAudit />) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      {
        path: '/platform',
        element: <PlatformLayout />,
        children: [
          { index: true, element: pp(['platform.analytics.view'], <Suspense fallback={<Spinner />}><PlatformDashboard /></Suspense>) },
          { path: 'societies', element: pp(['platform.societies.view'], <PlatformSocietiesPage />) },
          { path: 'users', element: pp(['platform.users.view'], <PlatformUsersPage />) },
          { path: 'roles', element: pp(['platform.roles.manage'], <PlatformRolesPage />) },
          { path: 'roles/:roleId', element: pp(['platform.roles.manage'], <PlatformRoleEditorPage />) },
          { path: 'templates', element: pp(['platform.templates.manage'], <PlatformRolesPage templates />) },
          { path: 'templates/:roleId', element: pp(['platform.templates.manage'], <PlatformRoleEditorPage templates />) },
          {
            path: 'audit',
            element: pp(['platform.audit.view'], <AuditLogPage path="/platform/audit" title="Platform audit log" description="Every recorded action across all societies." />),
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter([{ element: <Outlet />, errorElement: <CrashPage />, children: routes }]);
