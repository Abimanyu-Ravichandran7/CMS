import { useCallback, useEffect, useState } from 'react';
import { PLACEMENT_TRACK_CATEGORIES } from '@ims/shared';
import { placementAdminApi } from '../api/placementApi.js';
import PlacementQuickForm from '../components/forms/PlacementQuickForm.jsx';
import { PlacementCard } from '../../components/PlacementShowcase.jsx';
import PageHeader, { SECTION } from '../components/PageHeader.jsx';
import PermissionGuard from '../components/PermissionGuard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext';
import { ShimmerPanel } from '../../components/ui/States';

export default function PlacementManagement() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trackFilter, setTrackFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await placementAdminApi.list(trackFilter !== 'all' ? { tag: trackFilter } : undefined);
      setItems(res.data?.placements || []);
    } catch (e) {
      setError(e.message || 'Could not load placements.');
    } finally {
      setLoading(false);
    }
  }, [trackFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const togglePublish = async (item) => {
    try {
      await placementAdminApi.togglePublish(item.id);
      toast.success(item.status === 'published' ? 'Moved to draft.' : 'Published to website.');
      load();
    } catch (e) {
      toast.error(e.message || 'Status update failed.');
    }
  };

  const handleDelete = async (item) => {
    const label = item?.data?.name || item?.title || 'this placement';
    if (!window.confirm(`Remove "${label}" from the Placement Showcase?`)) return;
    try {
      await placementAdminApi.remove(item.id);
      toast.success('Placement record removed.');
      load();
    } catch (e) {
      toast.error(e.message || 'Delete failed.');
    }
  };

  return (
    <PermissionGuard permission="placement.read">
      <PageHeader
        title="Placement Showcase"
        description="Manage placed student posters shown on Learnings -> Explore All Programs."
        breadcrumbs={[{ label: SECTION.website }, { label: 'Placement Showcase' }]}
        actions={
          hasPermission('placement.create') && (
            <button
              type="button"
              className="admin-btn"
              onClick={() => {
                setEditing(null);
                setShowAdd((v) => !v);
              }}
            >
              {showAdd ? 'Close Add Form' : '+ Add Upcoming Photo'}
            </button>
          )
        }
      />

      {error && <div className="admin-alert error">{error}</div>}

      {(showAdd || editing) && (
        <div className="admin-card" style={{ marginBottom: '20px' }}>
          <h3 style={{ marginTop: 0, marginBottom: '14px' }}>
            {editing ? `Edit Placement: ${editing.data?.name || editing.title}` : 'Add Upcoming Placement Photo'}
          </h3>
          <PlacementQuickForm
            key={editing?.id || 'new'}
            initial={editing}
            onSaved={() => {
              setShowAdd(false);
              setEditing(null);
              load();
            }}
            onCancel={() => {
              setShowAdd(false);
              setEditing(null);
            }}
          />
        </div>
      )}

      <div className="admin-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`admin-btn ${trackFilter === 'all' ? '' : 'ghost'}`}
              onClick={() => setTrackFilter('all')}
            >
              All ({items.length})
            </button>
            {PLACEMENT_TRACK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`admin-btn ${trackFilter === cat ? '' : 'ghost'}`}
                onClick={() => setTrackFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <a href="/courses#placements" target="_blank" rel="noreferrer" className="admin-btn ghost">
            View on Explore All Programs ↗
          </a>
        </div>

        {loading ? (
          <ShimmerPanel variant="table" header={false} />
        ) : items.length === 0 ? (
          <div className="admin-alert info">No placement records found yet. Click "+ Add Upcoming Photo" to upload one.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '16px' }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  border: '1px solid var(--admin-border)',
                  borderRadius: '14px',
                  padding: '10px',
                  background: 'var(--admin-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <PlacementCard item={item} compact />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                  <span className={`badge ${item.status === 'published' ? 'success' : 'warning'}`}>
                    {item.status === 'published' ? 'Published' : 'Draft'}
                  </span>
                  <span style={{ color: 'var(--admin-muted)' }}>Order #{item.displayOrder ?? 0}</span>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {hasPermission('placement.update') && (
                    <button
                      type="button"
                      className="admin-btn ghost"
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                      onClick={() => {
                        setShowAdd(false);
                        setEditing(item);
                      }}
                    >
                      Edit
                    </button>
                  )}
                  {hasPermission('website.publish') && (
                    <button
                      type="button"
                      className="admin-btn ghost"
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                      onClick={() => togglePublish(item)}
                    >
                      {item.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                  )}
                  {hasPermission('placement.delete') && (
                    <button
                      type="button"
                      className="admin-btn danger"
                      style={{ padding: '5px 10px', fontSize: '12px' }}
                      onClick={() => handleDelete(item)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PermissionGuard>
  );
}
