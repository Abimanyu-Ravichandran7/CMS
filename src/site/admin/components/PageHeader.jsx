/**
 * The page header of every website admin page: the application's PageHeader
 * (breadcrumbs, title, description, actions on the right), so a page here
 * reads exactly like a page in the CRM.
 *
 *   breadcrumbs  [{ label, to? | onClick? }]; the last one is the current page
 *   back         an address, or a function, for the "Back" button. With an
 *                address, Back returns to the previous page when there is one
 *                inside the admin and opens the address otherwise.
 */
import { Fragment } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, ChevronRight } from 'lucide-react';

export default function PageHeader({ title, description, breadcrumbs, actions, back }) {
  const navigate = useNavigate();

  const goBack = () => {
    if (typeof back === 'function') return back();
    // React Router counts the entries it pushed; above zero there is a page to go back to.
    if ((window.history.state?.idx ?? 0) > 0) return navigate(-1);
    return navigate(back);
  };

  return (
    <header className="admin-page-header">
      {breadcrumbs?.length > 0 && (
        <nav aria-label="Breadcrumb">
          <ol className="admin-crumbs">
            {breadcrumbs.map((crumb, index) => (
              <li key={`${crumb.label}-${index}`}>
                {index > 0 && <ChevronRight aria-hidden />}
                {crumb.to ? (
                  <Link to={crumb.to}>{crumb.label}</Link>
                ) : crumb.onClick ? (
                  <button type="button" onClick={crumb.onClick}>{crumb.label}</button>
                ) : (
                  <span aria-current={index === breadcrumbs.length - 1 ? 'page' : undefined}>{crumb.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="admin-page-header__row">
        <div className="admin-page-header__text">
          <h1>{title}</h1>
          {description && <p className="admin-page-header__desc">{description}</p>}
        </div>
        {(actions || back) && (
          <div className="admin-page-header__actions">
            {back && (
              <button type="button" className="admin-btn ghost" onClick={goBack}>
                <ArrowLeft aria-hidden />
                Back
              </button>
            )}
            {actions && <Fragment>{actions}</Fragment>}
          </div>
        )}
      </div>
    </header>
  );
}

/** The sidebar's sections, for the first breadcrumb of each page. */
export const SECTION = {
  overview: 'Overview',
  website: 'Website & content',
  recruitment: 'Recruitment',
  inbox: 'Inbox & system',
};
