import { useEffect } from 'react';
import { Routes, Route } from 'react-router';
import { AuthProvider } from './context/AuthContext.jsx';
import { AdminThemeProvider } from './context/AdminThemeContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import ToastProvider from '../context/ToastContext';
import ErrorBoundary from '../components/ErrorBoundary';
import NetworkStatus from '../components/NetworkStatus.jsx';
import Dashboard from './pages/Dashboard.jsx';
import MOUList from './pages/MOUList.jsx';
import CreateMOU from './pages/CreateMOU.jsx';
import EditMOU from './pages/EditMOU.jsx';
import ContentManagement from './pages/ContentManagement.jsx';
import CSRManagement from './pages/CSRManagement.jsx';
import CSREdit from './pages/CSREdit.jsx';
import LearningManagement from './pages/LearningManagement.jsx';
import LearningEdit from './pages/LearningEdit.jsx';
import PlacementManagement from './pages/PlacementManagement.jsx';
import ReviewManagement from './pages/ReviewManagement.jsx';
import BusinessSolutionManagement from './pages/BusinessSolutionManagement.jsx';
import BusinessSolutionEdit from './pages/BusinessSolutionEdit.jsx';
import CareerManagement from './pages/CareerManagement.jsx';
import CareerEdit from './pages/CareerEdit.jsx';
import Applications from './pages/Applications.jsx';
import Messages from './pages/Messages.jsx';
import { AssessmentEditor, AssessmentList } from './pages/Assessments.jsx';
import ClientErrors from './pages/ClientErrors.jsx';

/** A full page load to another page of the site. */
function Leave({ to }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);
  return null;
}

export default function AdminRoutes() {
  return (
    <AuthProvider>
      <AdminThemeProvider>
        <NotificationProvider>
        <ErrorBoundary>
          <ToastProvider>
            <NetworkStatus />
            <Routes>
          {/* Sign-in, passwords and staff accounts live in the application:
              the website admin uses its session and permissions. Old links
              to the admin's own sign-in pages go there. */}
          <Route path="/admin/login" element={<Leave to="/app/login?next=%2Fadmin" />} />
          <Route path="/admin/forgot-password" element={<Leave to="/app/forgot-password" />} />
          <Route path="/admin/change-password" element={<Leave to="/app/account" />} />
          <Route path="/admin/admins" element={<Leave to="/app/staff" />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="mous" element={<MOUList />} />
            <Route path="mous/create" element={<CreateMOU />} />
            <Route path="mous/:id/edit" element={<EditMOU />} />
            <Route path="content" element={<ContentManagement />} />
            <Route path="placements" element={<PlacementManagement />} />
            <Route path="reviews" element={<ReviewManagement />} />
            <Route path="csr" element={<CSRManagement />} />
            <Route path="csr/create" element={<CSREdit />} />
            <Route path="csr/:id/edit" element={<CSREdit />} />
            <Route path="learning" element={<LearningManagement />} />
            <Route path="learning/create" element={<LearningEdit />} />
            <Route path="learning/:id/edit" element={<LearningEdit />} />
            <Route path="business-solutions" element={<BusinessSolutionManagement />} />
            <Route path="business-solutions/create" element={<BusinessSolutionEdit />} />
            <Route path="business-solutions/:id/edit" element={<BusinessSolutionEdit />} />
            <Route path="careers" element={<CareerManagement />} />
            <Route path="careers/create" element={<CareerEdit />} />
            <Route path="careers/:id/edit" element={<CareerEdit />} />
            <Route path="applications" element={<Applications />} />
            <Route path="messages" element={<Messages />} />
            <Route path="errors" element={<ClientErrors />} />
            <Route path="assessments" element={<AssessmentList />} />
            <Route path="assessments/create" element={<AssessmentEditor />} />
            <Route path="assessments/:id" element={<AssessmentEditor />} />
            <Route path="*" element={<Leave to="/admin" />} />
          </Route>
        </Routes>
          </ToastProvider>
        </ErrorBoundary>
        </NotificationProvider>
      </AdminThemeProvider>
    </AuthProvider>
  );
}
