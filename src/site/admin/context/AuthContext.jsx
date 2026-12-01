import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { sessionApi } from '../api/sessionApi.js';
import { signInUrl } from '../api/client.js';

/**
 * Who is signed in. The website admin has no accounts of its own: it uses the
 * application's session (one sign-in at /app/login for everything), and the
 * person's permissions from the application.
 *
 * The admin pages were written against the old website's permission names
 * ("mou.read", "careers.update", ...). Each is mapped here to the
 * application's permission that grants it. The server checks the real
 * permission on every request; hiding a button is only convenience.
 */
const PERMISSION_MAP = {
  'mou.read': 'website:read',
  'csr.read': 'website:read',
  'learning.read': 'website:read',
  'business.read': 'website:read',
  'placement.read': 'website:read',
  'review.read': 'website:read',
  'mou.create': 'website:write',
  'mou.update': 'website:write',
  'csr.create': 'website:write',
  'csr.update': 'website:write',
  'learning.create': 'website:write',
  'learning.update': 'website:write',
  'business.create': 'website:write',
  'business.update': 'website:write',
  'placement.create': 'website:write',
  'placement.update': 'website:write',
  'review.create': 'website:write',
  'review.update': 'website:write',
  'home.update': 'website:write',
  'content.update': 'website:write',
  'mou.delete': 'website:publish',
  'csr.delete': 'website:publish',
  'learning.delete': 'website:publish',
  'business.delete': 'website:publish',
  'placement.delete': 'website:publish',
  'review.delete': 'website:publish',
  'website.publish': 'website:publish',
  'careers.read': 'jobPostings:read',
  'careers.create': 'jobPostings:write',
  'careers.update': 'jobPostings:write',
  'careers.delete': 'jobPostings:write',
  'applications.read': 'applications:read',
  'applications.update': 'applications:write',
  'applications.delete': 'applications:write',
  'contact.read': 'leads:read',
  'contact.update': 'leads:write',
  'contact.delete': 'leads:write',
  'errors.read': 'settings:read',
};

/** Anything at all to do in the website admin. */
const ANY_ADMIN = ['website:read', 'jobPostings:read', 'applications:read', 'leads:read', 'settings:read'];

const holds = (user, permission) => user.permissions.includes('*') || user.permissions.includes(permission);

/** The application's session user, in the shape the admin pages read. */
function toAdmin(user) {
  return {
    _id: user.id,
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role === 'owner' ? 'superadmin' : 'admin',
    accountType: user.accountType,
    jobRole: user.jobRole,
    permissions: user.permissions,
    mustChangePassword: user.mustChangePassword,
  };
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      const res = await sessionApi.me();
      setAdmin(toAdmin(res.data.user));
    } catch {
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const logout = async () => {
    try {
      await sessionApi.logout();
    } catch {
      // Signing out locally is what matters; the cookies are cleared server-side when reachable.
    }
    setAdmin(null);
    window.location.assign('/');
  };

  const refreshMe = async () => {
    const res = await sessionApi.me();
    const next = toAdmin(res.data.user);
    setAdmin(next);
    return next;
  };

  const hasPermission = useCallback(
    (permission) => {
      if (!admin) return false;
      if (permission === 'dashboard.view') return ANY_ADMIN.some((p) => holds(admin, p));
      const mapped = PERMISSION_MAP[permission];
      return mapped ? holds(admin, mapped) : false;
    },
    [admin],
  );

  return (
    <AuthContext.Provider value={{ admin, loading, logout, refreshMe, hasPermission, signInUrl }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
