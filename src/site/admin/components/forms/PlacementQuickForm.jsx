import { useState } from 'react';
import { PLACEMENT_TRACK_CATEGORIES } from '@ims/shared';
import ImageInput from './ImageInput.jsx';
import { PlacementCard } from '../../../components/PlacementShowcase.jsx';
import { placementAdminApi } from '../../api/placementApi.js';
import { useToast } from '../../../context/ToastContext';

const DEFAULT_QUOTE =
  "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!";

function emptyForm(initial) {
  const d = initial?.data || initial || {};
  return {
    name: d.name || initial?.title || '',
    role: d.role || d.designation || '',
    company: d.company || '',
    tag: d.tag || initial?.tag || PLACEMENT_TRACK_CATEGORIES[0],
    quote: d.quote || DEFAULT_QUOTE,
    image: d.image || '',
    templateStyle: d.templateStyle || 'framed',
    displayOrder: initial?.displayOrder ?? d.displayOrder ?? 1,
    status: initial?.status || d.status || 'published',
  };
}

/**
 * Form + live QAROO template preview for adding or editing a placed student photo.
 * Used both inside Website Content (quick add) and on the Placement Showcase page.
 */
export default function PlacementQuickForm({ initial = null, onSaved, onCancel }) {
  const isEdit = Boolean(initial?.id);
  const [form, setForm] = useState(() => emptyForm(initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const toast = useToast();

  const update = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!form.image.trim()) {
      setError('Please upload or provide a student photo / poster image.');
      return;
    }
    if (!form.name.trim()) {
      setError('Student name is required.');
      return;
    }
    if (!form.role.trim()) {
      setError('Placed role / designation is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        name: form.name.trim(),
        role: form.role.trim(),
        company: form.company.trim(),
        tag: form.tag.trim(),
        quote: form.quote.trim() || DEFAULT_QUOTE,
        displayOrder: Number(form.displayOrder) || 0,
      };
      const res = isEdit
        ? await placementAdminApi.update(initial.id, payload)
        : await placementAdminApi.create(payload);

      const savedRecord = res?.data?.placement || res?.data || null;
      const msg = isEdit ? 'Placement entry updated.' : 'Upcoming placement photo added to website.';
      setSuccess(msg);
      toast.success(msg);
      if (!isEdit) setForm(emptyForm(null));
      if (onSaved) onSaved(savedRecord);
    } catch (err) {
      const msg = err?.message || 'Failed to save placement entry.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(260px, 0.9fr)', gap: '24px', alignItems: 'start' }}>
      <form className="admin-form" onSubmit={handleSubmit}>
        {success && <div className="admin-alert success">{success}</div>}
        {error && <div className="admin-alert error">{error}</div>}

        <div className="field">
          <label>Placement Photo / Poster *</label>
          <ImageInput
            value={form.image}
            onChange={(url) => update('image', url)}
            label="Upload student portrait or poster (max 2.5 MB)"
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          <div className="field">
            <label htmlFor="placement-name">Student Name *</label>
            <input
              id="placement-name"
              type="text"
              required
              placeholder="e.g. Ms. Priya R"
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="placement-role">Placed Role / Designation *</label>
            <input
              id="placement-role"
              type="text"
              required
              placeholder="e.g. Fullstack Developer"
              value={form.role}
              onChange={(e) => update('role', e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          <div className="field">
            <label htmlFor="placement-track">Program Track</label>
            <select
              id="placement-track"
              value={form.tag}
              onChange={(e) => update('tag', e.target.value)}
            >
              {PLACEMENT_TRACK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="placement-company">Company / Institution (optional)</label>
            <input
              id="placement-company"
              type="text"
              placeholder="e.g. Zoho / Freshworks"
              value={form.company}
              onChange={(e) => update('company', e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          <div className="field">
            <label htmlFor="placement-style">Template Display Mode</label>
            <select
              id="placement-style"
              value={form.templateStyle}
              onChange={(e) => update('templateStyle', e.target.value)}
            >
              <option value="framed">QAROO Congratulations Frame (for student photos)</option>
              <option value="poster">Ready Poster Flyer (full poster image)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="placement-order">Display Order</label>
            <input
              id="placement-order"
              type="number"
              value={form.displayOrder}
              onChange={(e) => update('displayOrder', e.target.value)}
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="placement-quote">Congratulatory Message / Quote</label>
          <textarea
            id="placement-quote"
            rows={2}
            value={form.quote}
            onChange={(e) => update('quote', e.target.value)}
          />
        </div>

        <div className="field" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <input
            id="placement-publish"
            type="checkbox"
            checked={form.status === 'published'}
            onChange={(e) => update('status', e.target.checked ? 'published' : 'draft')}
            style={{ width: 'auto' }}
          />
          <label htmlFor="placement-publish" style={{ margin: 0, cursor: 'pointer' }}>
            Publish immediately on Learnings → Explore All Programs
          </label>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="submit" className="admin-btn" disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Save placement update' : 'Add Placement Photo'}
          </button>
          {onCancel && (
            <button type="button" className="admin-btn ghost" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <div>
        <div style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--admin-muted)', marginBottom: '10px' }}>
          Live Website Card Preview
        </div>
        <PlacementCard
          compact
          item={{
            title: form.name || 'Ms. Priya R',
            tag: form.tag,
            data: {
              name: form.name || 'Ms. Priya R',
              role: form.role || 'Fullstack Developer',
              company: form.company,
              tag: form.tag,
              quote: form.quote,
              image: form.image,
              templateStyle: form.templateStyle,
            },
          }}
        />
      </div>
    </div>
  );
}
