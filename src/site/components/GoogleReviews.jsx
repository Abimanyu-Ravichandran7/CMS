import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Container, Row, Col } from 'react-bootstrap';
import { get } from '../api/api.js';

const AUTO_REFRESH_MS = 5 * 60_000;
const COLLAPSE_CHARS = 210;

function GoogleMark({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.38l4.01-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.62l4.01 3.09c.95-2.85 3.6-4.96 6.73-4.96Z" />
    </svg>
  );
}

function StarRow({ rating = 5, size = 15 }) {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="qreview-stars" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((idx) => (
        <svg
          key={idx}
          width={size}
          height={size}
          viewBox="0 0 20 20"
          fill={idx <= filled ? '#F4C430' : '#E5E7EB'}
          aria-hidden="true"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.955a1 1 0 0 0 .95.69h4.158c.969 0 1.371 1.24.588 1.81l-3.364 2.444a1 1 0 0 0-.364 1.118l1.286 3.955c.3.921-.755 1.688-1.539 1.118L10 15.573l-3.364 2.444c-.784.57-1.838-.197-1.539-1.118l1.286-3.955a1 1 0 0 0-.364-1.118L2.655 9.382c-.783-.57-.38-1.81.588-1.81h4.158a1 1 0 0 0 .95-.69l1.286-3.955Z" />
        </svg>
      ))}
    </span>
  );
}

function authorInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'G';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ReviewCard({ review }) {
  const [expanded, setExpanded] = useState(false);
  const text = (review.text || '').trim();
  const isLong = text.length > COLLAPSE_CHARS;
  const shownText = isLong && !expanded ? `${text.slice(0, COLLAPSE_CHARS).trimEnd()}…` : text;

  return (
    <figure className="qreview-card">
      <div className="qreview-card__top">
        <div className="qreview-author">
          {review.photoUri ? (
            <img
              src={review.photoUri}
              alt=""
              width="42"
              height="42"
              loading="lazy"
              referrerPolicy="no-referrer"
              className="qreview-avatar"
            />
          ) : (
            <span className="qreview-avatar qreview-avatar--fallback" aria-hidden="true">
              {authorInitials(review.author)}
            </span>
          )}
          <div className="qreview-author__meta">
            {review.authorUri ? (
              <a
                href={review.authorUri}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="qreview-author__name"
              >
                {review.author}
              </a>
            ) : (
              <span className="qreview-author__name">{review.author}</span>
            )}
            <span className="qreview-author__time">
              {[review.role, review.relativeTime || (review.reviewUri ? 'Verified on Google' : 'Verified Review')]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
        </div>
        <span className="qreview-gbadge" title="Google Review">
          <GoogleMark size={15} />
        </span>
      </div>

      <div className="qreview-card__rating">
        <StarRow rating={review.rating ?? 5} size={16} />
        <span className="qreview-pill-5">5.0</span>
      </div>

      <blockquote className="qreview-quote no-capitalize">
        {shownText || 'Rated 5 stars on Google Maps.'}
      </blockquote>

      {isLong && (
        <button
          type="button"
          className="qreview-more-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : 'Read full review'}
        </button>
      )}

      <figcaption className="qreview-card__foot">
        {review.translated && <span className="qreview-translated">Translated by Google</span>}
        {review.reviewUri && (
          <a
            href={review.reviewUri}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="qreview-maps-link"
          >
            View on Google Maps
          </a>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * Live 5-star Google Business Profile reviews for Qaroo India Private Limited,
 * fetched fresh from /api/v1/public/google-reviews?minRating=5&sort=newest.
 * Hidden automatically when unconfigured or Google is unavailable.
 */
export default function GoogleReviews({ heading = 'What people say about us on Google', minRating = 5 }) {
  const ref = useRef(null);
  const lastFetchedRef = useRef(0);
  const [near, setNear] = useState(false);
  const [data, setData] = useState(null);

  const loadReviews = useCallback(async () => {
    try {
      const qs = minRating ? `?minRating=${encodeURIComponent(minRating)}&sort=newest` : '';
      const res = await get(`/google-reviews${qs}`);
      lastFetchedRef.current = Date.now();
      setData(res?.data ?? null);
    } catch {
      setData(null);
    }
  }, [minRating]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return undefined;
    let active = true;
    loadReviews().catch(() => {
      if (active) setData(null);
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetchedRef.current >= AUTO_REFRESH_MS) {
        void loadReviews();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [near, loadReviews]);

  const fiveStarReviews = useMemo(() => {
    if (!data?.enabled || !Array.isArray(data.reviews)) return [];
    return data.reviews.filter((r) => typeof r.rating === 'number' && Math.round(r.rating) >= minRating);
  }, [data, minRating]);

  const show = Boolean(data?.enabled && (fiveStarReviews.length > 0 || data.total > 0));

  return (
    <section
      ref={ref}
      className={show ? 'page-section qreview-section' : undefined}
      aria-labelledby={show ? 'google-reviews' : undefined}
      data-testid="google-reviews"
    >
      {show && (() => {
        const isCms = data?.source === 'cms';
        return (
        <Container>
          <div className="qreview-header">
            <div>
              <p className="eyebrow">
                <GoogleMark size={15} />
                <span>{isCms ? 'Verified Student & Client Reviews' : 'Verified Google Reviews'}</span>
              </p>
              <h2 id="google-reviews" className="qreview-title">{heading}</h2>
              <p className="qreview-subtitle no-capitalize">
                {isCms
                  ? `Featuring verified 5-star reviews for ${data.name || 'Qaroo India Private Limited'}.`
                  : `Featuring live 5-star reviews from ${data.name || 'Qaroo India Private Limited'} on Google Maps.`}
              </p>
            </div>

            <div className="qreview-summary">
              <div className="qreview-summary__score">
                <span className="qreview-summary__num">
                  {data.rating != null ? data.rating.toFixed(1) : '5.0'}
                </span>
                <div>
                  <StarRow rating={data.rating ?? 5} size={17} />
                  <p className="qreview-summary__count no-capitalize">
                    {data.rating != null ? `${data.rating.toFixed(1)} out of 5 · ` : ''}
                    <strong>{data.total}</strong> {data.total === 1 ? 'review' : 'reviews'}
                    {isCms ? '' : ' on Google'}
                  </p>
                </div>
              </div>
              <span className="qreview-summary__tag">
                {isCms ? '5-Star Only · Verified Reviews' : '5-Star Only · Live Sync'}
              </span>
            </div>
          </div>

          {fiveStarReviews.length > 0 && (
            <Row className="g-4 qreview-grid">
              {fiveStarReviews.map((r, i) => (
                <Col md={6} lg={4} key={`${r.author}-${r.publishTime ?? i}`}>
                  <ReviewCard review={r} />
                </Col>
              ))}
            </Row>
          )}

          <div className="qreview-actions">
            <div className="qreview-actions__btns">
              {data.reviewsUri && (
                <a href={data.reviewsUri} target="_blank" rel="noopener noreferrer" className="btn-eduact">
                  See all reviews on Google
                </a>
              )}
              {data.writeReviewUri && (
                <a href={data.writeReviewUri} target="_blank" rel="noopener noreferrer" className="btn-eduact-outline">
                  Write a review
                </a>
              )}
            </div>
            <p className="qreview-attribution no-capitalize">
              {isCms
                ? 'Showing verified 5-star reviews published by Qaroo India Private Limited.'
                : 'Showing 5-star reviews live from Google Maps (automatically updated when new reviews are posted). Source: Google Maps.'}
            </p>
          </div>
        </Container>
        );
      })()}
    </section>
  );
}
