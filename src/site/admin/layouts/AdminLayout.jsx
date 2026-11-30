import { useEffect, useRef, useState, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';
import Sidebar from '../components/Sidebar.jsx';
import AdminNavbar from '../components/AdminNavbar.jsx';
import CommandPalette from '../components/CommandPalette.jsx';
import useSpotlight from '../hooks/useSpotlight.js';
import { ShimmerPanel } from '../../components/ui/States';

/** The thin light bar that sweeps the top on each page change, as in the application. */
function RouteProgress({ pathname }) {
  const first = useRef(true);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setRun((n) => n + 1);
  }, [pathname]);
  if (run === 0) return null;
  return <div key={run} aria-hidden="true" className="admin-route-progress" />;
}

export default function AdminLayout() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = () => setMobileOpen(false);
  const shellRef = useSpotlight();

  // Close the mobile drawer on navigation.
  useEffect(() => setMobileOpen(false), [pathname]);

  return (
    <div ref={shellRef} className={`admin-shell${mobileOpen ? ' sidebar-open' : ''}`}>
      <a href="#admin-main" className="admin-skip">Skip to content</a>
      <RouteProgress pathname={pathname} />
      <div className="admin-sidebar-backdrop" onClick={close} />
      <Sidebar onNavigate={close} />
      <div className="admin-main">
        <AdminNavbar onMenuClick={() => setMobileOpen((o) => !o)} />
        <main id="admin-main" tabIndex={-1} className="admin-content">
          {/* Keyed by address: each page arrives with the application's fade. */}
          <div key={pathname} className="admin-page">
            <Suspense fallback={<ShimmerPanel variant="table" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
      <CommandPalette />
    </div>
  );
}
