import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { signInUrl } from '../api/client.js';

/**
 * Signed-in back-office accounts only. Signing in happens in the application
 * (/app/login), which returns here afterwards; a temporary password is
 * replaced there first, since the server answers nothing else until it is.
 */
export default function ProtectedRoute({ children }) {
  const { admin, loading, hasPermission } = useAuth();
  const leaveTo = !loading && (!admin ? signInUrl() : admin.mustChangePassword ? '/app/' : null);

  useEffect(() => {
    if (leaveTo) window.location.replace(leaveTo);
  }, [leaveTo]);

  if (loading || leaveTo) {
    return (
      <div className="admin-auth-page">
        <div className="admin-auth-card">
          <div className="admin-spinner"></div>
          <p>{loading ? 'Loading...' : 'Taking you to sign in...'}</p>
        </div>
      </div>
    );
  }

  if (admin.accountType !== 'team' || !hasPermission('dashboard.view')) {
    return (
      <div className="admin-auth-page">
        <div className="admin-auth-card">
          <h2>No access to the website admin</h2>
          <p>Your account does not manage the website. Ask the institute owner if you need it.</p>
          <a href="/app" className="admin-btn">Back to the back office</a>
        </div>
      </div>
    );
  }

  return children;
}
