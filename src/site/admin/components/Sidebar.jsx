import { NavLink } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';

const SECTIONS = [
  {
    label: 'Overview',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard', icon: '▦', permission: 'dashboard.view' },
    ],
  },
  {
    label: 'Website & Content',
    items: [
      { to: '/admin/content', label: 'Website Content', icon: '◎', permission: 'content.update' },
      { to: '/admin/placements', label: 'Placement Showcase', icon: 'P', permission: 'placement.read' },
      { to: '/admin/reviews', label: 'Reviews', icon: '★', permission: 'review.read' },
      { to: '/admin/learning', label: 'Learning Programs', icon: 'L', permission: 'learning.read' },
      { to: '/admin/business-solutions', label: 'Business Solutions', icon: 'B', permission: 'business.read' },
      { to: '/admin/csr', label: 'CSR Projects', icon: 'C', permission: 'csr.read' },
      { to: '/admin/mous', label: 'MOU Directory', icon: 'M', permission: 'mou.read' },
    ],
  },
  {
    label: 'Recruitment',
    items: [
      { to: '/admin/careers', label: 'Careers', icon: '◆', permission: 'careers.read' },
      { to: '/admin/applications', label: 'Applications', icon: '⤓', permission: 'applications.read', badge: 'applications' },
      { to: '/admin/assessments', label: 'Assessments', icon: '✎', permission: 'applications.read' },
    ],
  },
  {
    label: 'Inbox & System',
    items: [
      { to: '/admin/messages', label: 'Messages', icon: '✉', permission: 'contact.read', badge: 'messages' },
      { to: '/admin/errors', label: 'Error reports', icon: '!', permission: 'errors.read' },
    ],
  },
];

export default function Sidebar({ onNavigate }) {
  const { hasPermission } = useAuth();
  const { newMessages, newApplications } = useNotifications();
  const counts = { messages: newMessages, applications: newApplications };

  const visibleSections = SECTIONS.map((sec) => ({
    ...sec,
    items: sec.items.filter((it) => hasPermission(it.permission)),
  })).filter((sec) => sec.items.length > 0);

  if (visibleSections.length === 0) {
    visibleSections.push(SECTIONS[0]);
  }

  return (
    <aside className="admin-sidebar" aria-label="Website Admin Navigation">
      <NavLink to="/admin/dashboard" onClick={onNavigate} className="admin-sidebar-brand admin-sidebar-brand--link">
        <img
          src="/logos/qaroo-logo.jpg"
          alt="Qaroo India"
          style={{ height: '34px', width: 'auto', objectFit: 'contain', borderRadius: '8px', background: '#fff', padding: '5px 10px' }}
        />
        <div>
          <strong>Qaroo India</strong>
          <span className="admin-sub">Website Admin</span>
        </div>
      </NavLink>
      <nav className="admin-sidebar-nav" aria-label="Admin sections">
        {visibleSections.map((sec) => (
          <div key={sec.label} className="admin-nav-group">
            <div className="admin-nav-group__title">{sec.label}</div>
            {sec.items.map((it) => {
              const count = it.badge ? counts[it.badge] : 0;
              return (
                <NavLink
                  key={it.to}
                  to={it.to}
                  onClick={onNavigate}
                  className={({ isActive }) => 'admin-nav-link' + (isActive ? ' active' : '')}
                >
                  <span className="admin-nav-icon" aria-hidden="true">{it.icon}</span>
                  <span className="admin-nav-label">{it.label}</span>
                  {count > 0 && (
                    <span className="admin-nav-badge" title={`${count} new`}>{count}</span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="admin-sidebar-foot">
        <a href="/app" className="admin-nav-link" onClick={onNavigate}>
          <span className="admin-nav-icon" aria-hidden="true">⌂</span>
          <span className="admin-nav-label">CRM &amp; Back Office</span>
        </a>
        <a href="/" className="admin-nav-link" onClick={onNavigate}>
          <span className="admin-nav-icon" aria-hidden="true">↗</span>
          <span className="admin-nav-label">Public Website</span>
        </a>
      </div>
    </aside>
  );
}
