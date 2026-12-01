import { useCallback, useEffect, useState } from 'react';
import { contentApi } from '../api/contentApi.js';
import { reviewAdminApi } from '../api/reviewApi.js';
import PageHeader, { SECTION } from '../components/PageHeader.jsx';
import PermissionGuard from '../components/PermissionGuard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext';
import { ShimmerPanel } from '../../components/ui/States';

function emptyReview(initial) {
  return {
    author: initial?.author || '',
    role: initial?.role || '',
    rating: initial?.rating ?? 5,
    text: initial?.text || '',
    relativeTime: initial?.relativeTime || '',
    reviewUri: initial?.reviewUri || '',
    displayOrder: initial?.displayOrder ?? 1,
    status: initial?.status || 'published',
  };
}

export default function ReviewManagement() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [showAdd, setShowAdd] = useState(true);
  const [form, setForm] = useState(() => emptyReview(null));
  const [mapsSettings, setMapsSettings] = useState({
    reviewsMapsUri: '',
    reviewsWriteUri: '',
    reviewsRating: '',
    reviewsTotal: '',
  });
  const [savingMaps, setSavingMaps] = useState(false);
  const [aboutData, setAboutData] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [revRes, aboutRes] = await Promise.all([
        reviewAdminApi.list(),
        contentApi.get('about').catch(() => null),
      ]);
      setReviews(revRes.data?.reviews || []);
      const d = aboutRes?.data?.content?.data || {};
      setAboutData(d);
      setMapsSettings({
        reviewsMapsUri: d.reviewsMapsUri || '',
        reviewsWriteUri: d.reviewsWriteUri || '',
        reviewsRating: d.reviewsRating != null ? String(d.reviewsRating) : '',
        reviewsTotal: d.reviewsTotal != null ? String(d.reviewsTotal) : '',
      });
    } catch (e) {
      toast.error(e.message || 'Could not load reviews.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (item) => {
    setEditing(item);
    setShowAdd(true);
    setForm(emptyReview(item));
  };

  const resetForm = () => {
    setEditing(null);
    setForm(emptyReview(null));
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!form.author.trim() || !form.text.trim()) {
      toast.error('Reviewer name and review text are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        author: form.author.trim(),
        role: form.role.trim(),
        rating: Number(form.rating) || 5,
        text: form.text.trim(),
        relativeTime: form.relativeTime.trim(),
        reviewUri: form.reviewUri.trim(),
        displayOrder: Number(form.displayOrder) || 0,
      };
      if (editing?.id) {
        await reviewAdminApi.update(editing.id, payload);
        toast.success('Review updated.');
      } else {
        await reviewAdminApi.create(payload);
        toast.success('Review added to public website.');
      }
      resetForm();
      load();
    } catch (err) {
      toast.error(err.message || 'Failed to save review.');
    } finally {
      setSaving(false);
    }
  };

  const saveMapsSettings = async (e) => {
    e.preventDefault();
    setSavingMaps(true);
    try {
      await contentApi.update('about', {
        ...aboutData,
        reviewsMapsUri: mapsSettings.reviewsMapsUri.trim(),
        reviewsWriteUri: mapsSettings.reviewsWriteUri.trim(),
        reviewsRating: mapsSettings.reviewsRating.trim() ? Number(mapsSettings.reviewsRating) : undefined,
        reviewsTotal: mapsSettings.reviewsTotal.trim() ? Number(mapsSettings.reviewsTotal) : undefined,
      });
      toast.success('Google Maps links saved.');
      load();
    } catch (err) {
      toast.error(err.message || 'Could not save Google Maps links.');
    } finally {
      setSavingMaps(false);
    }
  };

  const togglePublish = async (item) => {
    try {
      await reviewAdminApi.togglePublish(item.id);
      toast.success(item.status === 'published' ? 'Moved to draft.' : 'Published to website.');
      load();
    } catch (err) {
      toast.error(err.message || 'Could not update status.');
    }
  };

  const removeReview = async (item) => {
    if (!window.confirm(`Delete review from "${item.author}"?`)) return;
    try {
      await reviewAdminApi.remove(item.id);
      toast.success('Review deleted.');
      load();
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    }
  };

  return (
    <PermissionGuard permission="review.read">
      <PageHeader
        title="Reviews & Testimonials"
        description="Add verified 5-star student and client reviews shown on About, Home, and Contact (free — no Google API billing needed)."
        breadcrumbs={[{ label: SECTION.website }, { label: 'Reviews' }]}
        actions={
          hasPermission('review.create') && (
            <button
              type="button"
              className="admin-btn ghost"
              onClick={() => {
                if (editing) resetForm();
                setShowAdd((v) => !v);
              }}
            >
              {showAdd ? 'Hide Add Form' : '+ Add Review'}
            </button>
          )
        }
      />

      {showAdd && (hasPermission('review.create') || hasPermission('review.update')) && (
        <div className="admin-card" style={{ marginBottom: '20px' }}>
          <h3 style={{ marginTop: 0, marginBottom: '12px' }}>
            {editing ? `Edit Review from ${editing.author}` : 'Add Verified 5-Star Review'}
          </h3>
          <form className="admin-form" onSubmit={submitReview}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
              <div className="field">
                <label htmlFor="rev-author">Reviewer Name *</label>
                <input
                  id="rev-author"
                  type="text"
                  required
                  placeholder="e.g. Karthik S"
                  value={form.author}
                  onChange={(e) => setForm((p) => ({ ...p, author: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="rev-role">Course / Company Role (optional)</label>
                <input
                  id="rev-role"
                  type="text"
                  placeholder="e.g. Full Stack Graduate"
                  value={form.role}
                  onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="rev-rating">Star Rating</label>
                <select
                  id="rev-rating"
                  value={form.rating}
                  onChange={(e) => setForm((p) => ({ ...p, rating: Number(e.target.value) }))}
                >
                  <option value={5}>5 Stars (★★★★★)</option>
                  <option value={4}>4 Stars (★★★★)</option>
                  <option value={3}>3 Stars (★★★)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="rev-time">Date / Time Label (optional)</label>
                <input
                  id="rev-time"
                  type="text"
                  placeholder="e.g. 2 weeks ago · Verified on Google"
                  value={form.relativeTime}
                  onChange={(e) => setForm((p) => ({ ...p, relativeTime: e.target.value }))}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="rev-text">Review Text *</label>
              <textarea
                id="rev-text"
                rows={3}
                required
                placeholder="Write or paste the real review in the reviewer's words..."
                value={form.text}
                onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
              <div className="field">
                <label htmlFor="rev-url">Google Maps Review Link (optional)</label>
                <input
                  id="rev-url"
                  type="url"
                  placeholder="https://maps.google.com/..."
                  value={form.reviewUri}
                  onChange={(e) => setForm((p) => ({ ...p, reviewUri: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="rev-order">Display Order</label>
                <input
                  id="rev-order"
                  type="number"
                  value={form.displayOrder}
                  onChange={(e) => setForm((p) => ({ ...p, displayOrder: e.target.value }))}
                />
              </div>
            </div>

            <div className="field" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <input
                id="rev-publish"
                type="checkbox"
                checked={form.status === 'published'}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.checked ? 'published' : 'draft' }))}
                style={{ width: 'auto' }}
              />
              <label htmlFor="rev-publish" style={{ margin: 0, cursor: 'pointer' }}>
                Publish immediately on About, Home &amp; Contact pages
              </label>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button type="submit" className="admin-btn" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save review update' : 'Add Review'}
              </button>
              {editing && (
                <button type="button" className="admin-btn ghost" onClick={resetForm}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {hasPermission('content.update') && (
        <div className="admin-card" style={{ marginBottom: '20px' }}>
          <h3 style={{ marginTop: 0, marginBottom: '6px' }}>Google Maps Profile Buttons (Optional)</h3>
          <p style={{ marginTop: 0, marginBottom: '14px', fontSize: '13px', color: 'var(--admin-muted)' }}>
            Add your Qaroo India Private Limited Google Maps links to show &ldquo;See all reviews on Google&rdquo; and &ldquo;Write a review&rdquo; buttons cleanly with zero API cost.
          </p>
          <form className="admin-form" onSubmit={saveMapsSettings}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
              <div className="field">
                <label htmlFor="maps-uri">Google Maps Profile / Reviews URL</label>
                <input
                  id="maps-uri"
                  type="url"
                  placeholder="https://maps.google.com/?cid=..."
                  value={mapsSettings.reviewsMapsUri}
                  onChange={(e) => setMapsSettings((s) => ({ ...s, reviewsMapsUri: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="write-uri">Write a Review URL</label>
                <input
                  id="write-uri"
                  type="url"
                  placeholder="https://g.page/r/.../review"
                  value={mapsSettings.reviewsWriteUri}
                  onChange={(e) => setMapsSettings((s) => ({ ...s, reviewsWriteUri: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="maps-rating">Overall Google Rating (optional, e.g. 4.9)</label>
                <input
                  id="maps-rating"
                  type="number"
                  step="0.1"
                  min="1"
                  max="5"
                  placeholder="Auto from published reviews"
                  value={mapsSettings.reviewsRating}
                  onChange={(e) => setMapsSettings((s) => ({ ...s, reviewsRating: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="maps-total">Total Google Reviews Count (optional)</label>
                <input
                  id="maps-total"
                  type="number"
                  min="1"
                  placeholder="Auto from published reviews"
                  value={mapsSettings.reviewsTotal}
                  onChange={(e) => setMapsSettings((s) => ({ ...s, reviewsTotal: e.target.value }))}
                />
              </div>
            </div>
            <button type="submit" className="admin-btn ghost" disabled={savingMaps}>
              {savingMaps ? 'Saving...' : 'Save Google Maps Links'}
            </button>
          </form>
        </div>
      )}

      <div className="admin-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <h3 style={{ margin: 0 }}>Saved Reviews ({reviews.length})</h3>
          <a href="/about" target="_blank" rel="noreferrer" className="admin-btn ghost">
            View on About Page ↗
          </a>
        </div>

        {loading ? (
          <ShimmerPanel variant="table" header={false} />
        ) : reviews.length === 0 ? (
          <div className="admin-alert info">No reviews added yet. Use the form above to add your first verified 5-star review.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
            {reviews.map((r) => (
              <div
                key={r.id}
                style={{
                  border: '1px solid var(--admin-border)',
                  borderRadius: '12px',
                  padding: '14px',
                  background: 'var(--admin-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                  <div>
                    <strong>{r.author}</strong>
                    {r.role && <div style={{ fontSize: '12px', color: 'var(--admin-muted)' }}>{r.role}</div>}
                  </div>
                  <span className={`badge ${r.status === 'published' ? 'success' : 'warning'}`}>
                    {r.status === 'published' ? 'Published' : 'Draft'}
                  </span>
                </div>
                <div style={{ color: '#D97706', fontWeight: 700, fontSize: '13px' }}>
                  {'★'.repeat(r.rating || 5)} ({r.rating || 5}.0)
                </div>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.5 }}>{r.text}</p>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '6px' }}>
                  {hasPermission('review.update') && (
                    <button type="button" className="admin-btn ghost" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => startEdit(r)}>
                      Edit
                    </button>
                  )}
                  {hasPermission('website.publish') && (
                    <button type="button" className="admin-btn ghost" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => togglePublish(r)}>
                      {r.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                  )}
                  {hasPermission('review.delete') && (
                    <button type="button" className="admin-btn danger" style={{ padding: '4px 10px', fontSize: '12px' }} onClick={() => removeReview(r)}>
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
