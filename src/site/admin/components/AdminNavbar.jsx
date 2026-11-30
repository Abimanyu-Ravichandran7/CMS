/**
 * The website admin's top bar: the application's top bar (search / command
 * palette, new-item counts, theme, account menu), with the same icons and
 * the same Radix menu underneath.
 */
import { DropdownMenu } from 'radix-ui';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import {
  ExternalLink,
  FileText,
  Inbox,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { useAdminTheme } from '../context/AdminThemeContext.jsx';

const THEME_ICONS = { dark: Moon, light: Sun, system: Monitor };
const THEME_LABELS = { dark: 'Dark', light: 'Light', system: 'System' };
const NEXT_THEME = { dark: 'light', light: 'system', system: 'dark' };

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Dark -> light -> system; the new theme spreads from the button where the browser can. */
function ThemeButton() {
  const { preference, cycle } = useAdminTheme();
  const Icon = THEME_ICONS[preference];
  const onClick = (event) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) return cycle();
    const box = event.currentTarget.getBoundingClientRect();
    document.documentElement.style.setProperty('--vt-x', `${box.left + box.width / 2}px`);
    document.documentElement.style.setProperty('--vt-y', `${box.top + box.height / 2}px`);
    document.startViewTransition(() => flushSync(cycle));
    return undefined;
  };
  return (
    <button
      type="button"
      className="admin-tb-icon"
      onClick={onClick}
      aria-label={`Theme: ${THEME_LABELS[preference]}. Switch to ${THEME_LABELS[NEXT_THEME[preference]]}.`}
      title={`Theme: ${THEME_LABELS[preference]}`}
    >
      <Icon key={preference} aria-hidden className="admin-icon-swap" />
    </button>
  );
}

/** An icon link with a count, shown only when there is something new. */
function NewItems({ to, count, singular, icon: Icon }) {
  if (!(count > 0)) return null;
  const label = `${count} new ${singular}${count > 1 ? 's' : ''}`;
  return (
    <Link to={to} className="admin-tb-icon" aria-label={label} title={label}>
      <Icon aria-hidden />
      <span className="admin-tb-count">{count > 99 ? '99+' : count}</span>
    </Link>
  );
}

export default function AdminNavbar({ onMenuClick }) {
  const { admin, logout, hasPermission } = useAuth();
  const { newMessages, newApplications } = useNotifications();
  const inBeta = import.meta.env.VITE_BETA_MODE === 'true';
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="admin-topbar">
      <div className="admin-topbar__mobile">
        <button type="button" className="admin-menu-btn" onClick={onMenuClick} aria-label="Open navigation">
          <MenuIcon aria-hidden />
        </button>
        <Link to="/admin/dashboard" className="admin-topbar__logo" aria-label="Website admin home">
          <img src="/logo.png" alt="Qaroo India Private Limited" />
        </Link>
      </div>

      <button
        type="button"
        className="admin-cmd-trigger"
        aria-label="Search or jump to a section"
        onClick={() => window.dispatchEvent(new CustomEvent('qaroo:palette'))}
      >
        <Search aria-hidden />
        <span className="admin-cmd-trigger__text">Search or jump to a section…</span>
        <kbd>{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </button>

      <div className="admin-topbar-right">
        {inBeta && <span className="admin-badge yellow" title="Beta build (VITE_BETA_MODE=true)">Beta</span>}
        {hasPermission('applications.read') && (
          <NewItems to="/admin/applications" count={newApplications} singular="application" icon={FileText} />
        )}
        {hasPermission('contact.read') && (
          <NewItems to="/admin/messages" count={newMessages} singular="message" icon={Inbox} />
        )}
        <a
          href="/"
          target="_blank"
          rel="noopener"
          className="admin-tb-icon admin-tb-icon--wide"
          aria-label="View the website (opens in a new tab)"
          title="View the website"
        >
          <ExternalLink aria-hidden />
        </a>
        <ThemeButton />

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button type="button" className="admin-account" aria-label="Account menu">
              <span aria-hidden className="admin-account__ring" />
              <span className="admin-account__initials" aria-hidden>{initials(admin?.name)}</span>
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="admin-menu" align="end" sideOffset={6} collisionPadding={8}>
              <div className="admin-menu__who">
                <p className="admin-menu__name">{admin?.name}</p>
                {admin?.email && <p className="admin-menu__email">{admin.email}</p>}
                <p className="admin-menu__role">{admin?.role === 'superadmin' ? 'Owner' : 'Website team'}</p>
              </div>
              <DropdownMenu.Separator className="admin-menu__sep" />
              <DropdownMenu.Item asChild className="admin-menu__item">
                <a href="/app">
                  <LayoutGrid aria-hidden />
                  CRM &amp; back office
                </a>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild className="admin-menu__item">
                <a href="/app/account">
                  <KeyRound aria-hidden />
                  Account &amp; password
                </a>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild className="admin-menu__item">
                <a href="/" target="_blank" rel="noopener">
                  <ExternalLink aria-hidden />
                  Public website
                </a>
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="admin-menu__sep" />
              <DropdownMenu.Item className="admin-menu__item admin-menu__item--danger" onSelect={() => void logout()}>
                <LogOut aria-hidden />
                Sign out
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
