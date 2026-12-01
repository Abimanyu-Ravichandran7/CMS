import { useEffect, useMemo, useState } from 'react';
import { Award, Briefcase, ChevronLeft, ChevronRight, Sparkles, X, ZoomIn } from 'lucide-react';
import { PLACEMENT_TRACK_CATEGORIES } from '@ims/shared';

const DEFAULT_QUOTE =
  "Here's to the growth of you achieving all your dreams! Congratulations on your new job! Proud of your achievements!";

function getColumnsForViewport() {
  if (typeof window === 'undefined') return 4;
  if (window.innerWidth >= 1024) return 4;
  if (window.innerWidth >= 640) return 2;
  return 1;
}

/**
 * Unified QAROO placement card used across both the public Programs showcase
 * and the Admin live preview so every placement entry shares one clean template.
 *
 * `templateStyle === 'poster'` displays full pre-designed QAROO posters cleanly;
 * `templateStyle === 'framed'` renders uploaded headshots inside the matching
 * QAROO purple-and-gold "Congratulations!" poster template frame.
 */
export function PlacementCard({ item, onSelect, compact = false }) {
  const data = item?.data && typeof item.data === 'object' ? item.data : item || {};
  const name = data.name || item?.title || 'Placed Student';
  const role = data.role || data.designation || 'Placed Graduate';
  const company = data.company || '';
  const tag = data.tag || item?.tag || '';
  const quote = data.quote || DEFAULT_QUOTE;
  const image = data.image || '';
  const templateStyle = data.templateStyle === 'framed' ? 'framed' : 'poster';

  const content = (
    <>
      <div className={`placement-stage placement-stage--${templateStyle}`}>
        {templateStyle === 'framed' ? (
          <div className="placement-framed-canvas">
            <div className="placement-framed-sparkles" aria-hidden="true" />
            <div className="placement-framed-brand">
              <span className="placement-framed-brand-tag">QAROO INDIA PVT LTD</span>
              <span className="placement-framed-congrats">Congratulations!</span>
            </div>

            <div className="placement-framed-avatar-wrap">
              {image ? (
                <img src={image} alt={`${name} — ${role}`} className="placement-framed-avatar" loading="lazy" />
              ) : (
                <div className="placement-framed-avatar placement-framed-avatar--empty">
                  <Sparkles size={28} />
                </div>
              )}
            </div>

            <div className="placement-framed-pill">
              <strong>{name}</strong>
              <span>Placed - {role}{company ? ` · ${company}` : ''}</span>
            </div>

            {!compact && <p className="placement-framed-quote">{quote}</p>}
            <div className="placement-framed-foot">www.qaroo.in · Coimbatore</div>
          </div>
        ) : (
          image && (
            <img
              src={image}
              alt={`${name} — ${role}`}
              className="placement-poster-img"
              loading="lazy"
            />
          )
        )}

        {onSelect && (
          <span className="placement-zoom-pill" aria-hidden="true">
            <ZoomIn size={14} /> View
          </span>
        )}
      </div>

      <div className="placement-card-meta">
        <div className="placement-card-head">
          <h3 className="placement-card-name">{name}</h3>
          {tag && <span className="placement-card-track">{tag}</span>}
        </div>
        <p className="placement-card-role">
          <Briefcase size={13} aria-hidden="true" />
          <span>{role}{company ? ` · ${company}` : ''}</span>
        </p>
      </div>
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        className="placement-card placement-card--interactive"
        onClick={() => onSelect(item)}
        aria-label={`View placement poster for ${name}, ${role}`}
      >
        {content}
      </button>
    );
  }

  return <article className="placement-card">{content}</article>;
}

/**
 * Placement showcase with track filtering, strict 2-row carousel slides
 * for the remaining entries, and a click-to-zoom lightbox viewer.
 */
export default function PlacementShowcase({ placements = [], loading = false }) {
  const [activeTrack, setActiveTrack] = useState('All');
  const [cols, setCols] = useState(getColumnsForViewport);
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => setCols(getColumnsForViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const trackCounts = useMemo(() => {
    const counts = new Map();
    for (const item of placements) {
      const track = (item?.data?.tag || item?.tag || '').trim();
      if (!track) continue;
      counts.set(track, (counts.get(track) || 0) + 1);
    }
    const ordered = [];
    for (const preset of PLACEMENT_TRACK_CATEGORIES) {
      if (counts.has(preset)) ordered.push([preset, counts.get(preset)]);
    }
    for (const [track, count] of counts.entries()) {
      if (!PLACEMENT_TRACK_CATEGORIES.includes(track)) ordered.push([track, count]);
    }
    return ordered;
  }, [placements]);

  const filtered = useMemo(() => {
    if (activeTrack === 'All') return placements;
    return placements.filter((item) => (item?.data?.tag || item?.tag || '').trim() === activeTrack);
  }, [placements, activeTrack]);

  // Show 2 balanced rows per slide and place additional cards into carousel slides.
  const perSlide = cols * 2;
  const totalSlides = Math.max(1, Math.ceil(filtered.length / perSlide));
  const safeSlide = Math.min(slideIndex, totalSlides - 1);
  const startIdx = safeSlide * perSlide;
  const visibleItems = filtered.slice(startIdx, startIdx + perSlide);

  useEffect(() => {
    setSlideIndex((cur) => Math.min(cur, Math.max(0, totalSlides - 1)));
  }, [totalSlides]);

  useEffect(() => {
    if (selectedIndex < 0) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedIndex(-1);
      else if (e.key === 'ArrowRight') setSelectedIndex((i) => (filtered.length ? (i + 1) % filtered.length : -1));
      else if (e.key === 'ArrowLeft') setSelectedIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIndex, filtered.length]);

  const activeItem = selectedIndex >= 0 && selectedIndex < filtered.length ? filtered[selectedIndex] : null;

  if (!loading && placements.length === 0) return null;

  const prevSlide = () => setSlideIndex((i) => (i - 1 + totalSlides) % totalSlides);
  const nextSlide = () => setSlideIndex((i) => (i + 1) % totalSlides);

  return (
    <section className="placement-showcase-section" id="placements">
      <div className="placement-showcase-banner">
        <div>
          <p className="eyebrow" style={{ marginBottom: '6px' }}>
            <Award size={14} style={{ verticalAlign: '-2px', marginRight: '6px' }} />
            Career Outcomes & Placements
          </p>
          <h2 className="placement-showcase-title">Our Placed Students</h2>
          <p className="placement-showcase-sub">
            Meet QAROO learners who transformed classroom mentorship and hands-on capstone work into full-time careers across Design, Development, Data Analytics, Digital Marketing, and Operations.
          </p>
        </div>
        <div className="placement-stats-badge">
          <strong>{placements.length}+</strong>
          <span>Verified Placements</span>
        </div>
      </div>

      <div className="placement-toolbar">
        {trackCounts.length > 0 && (
          <div className="placement-filter-bar" role="tablist" aria-label="Filter placements by career track">
            <button
              type="button"
              role="tab"
              aria-selected={activeTrack === 'All'}
              className={`placement-filter-pill ${activeTrack === 'All' ? 'is-active' : ''}`}
              onClick={() => { setActiveTrack('All'); setSlideIndex(0); setSelectedIndex(-1); }}
            >
              All ({placements.length})
            </button>
            {trackCounts.map(([track, count]) => (
              <button
                key={track}
                type="button"
                role="tab"
                aria-selected={activeTrack === track}
                className={`placement-filter-pill ${activeTrack === track ? 'is-active' : ''}`}
                onClick={() => { setActiveTrack(track); setSlideIndex(0); setSelectedIndex(-1); }}
              >
                {track} ({count})
              </button>
            ))}
          </div>
        )}

        {!loading && totalSlides > 1 && (
          <div className="placement-carousel-controls" aria-label="Placement carousel controls">
            <span className="placement-carousel-range">
              {startIdx + 1}–{Math.min(startIdx + visibleItems.length, filtered.length)} of {filtered.length}
            </span>
            <button
              type="button"
              className="placement-carousel-btn"
              onClick={prevSlide}
              aria-label="Previous placement slide"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="placement-carousel-btn"
              onClick={nextSlide}
              aria-label="Next placement slide"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className={`placement-grid placement-grid--cols-${cols}`}>
          {Array.from({ length: perSlide }).map((_, i) => (
            <div key={i} className="placement-card placement-card--skeleton" aria-hidden="true" />
          ))}
        </div>
      ) : (
        <div key={`${activeTrack}-${safeSlide}-${cols}`} className={`placement-grid placement-grid--cols-${cols} placement-carousel-page`}>
          {visibleItems.map((item, idx) => (
            <PlacementCard
              key={item.id || `${item.title}-${startIdx + idx}`}
              item={item}
              onSelect={() => setSelectedIndex(startIdx + idx)}
            />
          ))}
        </div>
      )}

      {!loading && totalSlides > 1 && (
        <div className="placement-carousel-dots" role="navigation" aria-label="Placement slides">
          {Array.from({ length: totalSlides }).map((_, i) => (
            <button
              key={i}
              type="button"
              className={`placement-carousel-dot ${i === safeSlide ? 'is-active' : ''}`}
              onClick={() => setSlideIndex(i)}
              aria-label={`Go to placement slide ${i + 1}`}
              aria-current={i === safeSlide ? 'true' : undefined}
            />
          ))}
        </div>
      )}

      {activeItem && (
        <div
          className="placement-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Placement poster for ${activeItem?.data?.name || activeItem.title}`}
          onClick={() => setSelectedIndex(-1)}
        >
          <div className="placement-lightbox-dialog" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="placement-lightbox-close"
              onClick={() => setSelectedIndex(-1)}
              aria-label="Close placement preview"
            >
              <X size={20} />
            </button>

            <div className="placement-lightbox-body">
              <PlacementCard item={activeItem} />
            </div>

            {filtered.length > 1 && (
              <div className="placement-lightbox-nav">
                <button
                  type="button"
                  onClick={() => setSelectedIndex((selectedIndex - 1 + filtered.length) % filtered.length)}
                  aria-label="Previous placement"
                >
                  <ChevronLeft size={18} /> Previous
                </button>
                <span>{selectedIndex + 1} / {filtered.length}</span>
                <button
                  type="button"
                  onClick={() => setSelectedIndex((selectedIndex + 1) % filtered.length)}
                  aria-label="Next placement"
                >
                  Next <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
