import { useCallback, useEffect, useState } from 'react';
import { errorsApi } from '../api/errorsApi.js';
import PermissionGuard from '../components/PermissionGuard.jsx';
import { ShimmerPanel, EmptyState, ErrorState } from '../../components/ui/States';
import PageHeader, { SECTION } from '../components/PageHeader.jsx';

/**
 * Errors that visitors' browsers hit on the public website (the old
 * website's crash reports). Kept for diagnosis: the newest 500 only.
 */
export default function ClientErrors() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems((await errorsApi.list()).data?.errors || []);
    } catch (e) {
      setError(e.message || 'Could not load the reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <PermissionGuard permission="errors.read">
      <PageHeader
        title="Error reports"
        description="Errors visitors' browsers reported from the public website, newest first."
        breadcrumbs={[{ label: SECTION.inbox }, { label: 'Error reports' }]}
      />
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>When</th><th>Error</th><th>Page</th><th /></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan="4"><ShimmerPanel variant="table" header={false} /></td></tr>
            : error ? <tr><td colSpan="4"><ErrorState compact title="Couldn't load reports" text={error} onRetry={load} /></td></tr>
            : items.length === 0 ? <tr><td colSpan="4"><EmptyState compact title="No errors reported" text="When a visitor's browser hits an error on the website, it appears here." /></td></tr>
            : items.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.createdAt).toLocaleString()}</td>
                <td>
                  <strong>{e.message}</strong>
                  {open === e.id && (e.stack || e.userAgent) && (
                    <pre style={{ whiteSpace: 'pre-wrap', fontSize: 11.5, marginTop: 6 }}>{[e.stack, e.userAgent].filter(Boolean).join('\n\n')}</pre>
                  )}
                </td>
                <td style={{ wordBreak: 'break-all' }}>{e.url || '-'}</td>
                <td>{(e.stack || e.userAgent) && <button type="button" className="admin-icon-btn act-view" onClick={() => setOpen(open === e.id ? null : e.id)}>{open === e.id ? 'Hide' : 'Details'}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PermissionGuard>
  );
}
