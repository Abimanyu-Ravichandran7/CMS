import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Container, Row, Col } from 'react-bootstrap';
import { get } from '../api/api.js';

const AUTO_REFRESH_MS = 5 * 60_000;
const COLLAPSE_CHARS = 210;
const DEFAULT_GOOGLE_MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Qaroo+India+Private+Limited+Coimbatore';

function openExternalUrl(url) {
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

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

function ReviewCard({ review, fallbackUri }) {
  const [expanded, setExpanded] = useState(false);
  const text = (review.text || '').trim();
  const isLong = text.length > COLLAPSE_CHARS;
  const shownText = isLong && !expanded ? `${text.slice(0, COLLAPSE_CHARS).trimEnd()}…` : text;
  const ratingValue = typeof review.rating === 'number' ? review.rating : 5;
  const cardHref = review.reviewUri || fallbackUri || DEFAULT_GOOGLE_MAPS_URL;

  const handleCardKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
      e.preventDefault();
      openExternalUrl(cardHref);
    }
  };

  return (
    <figure
      className="qreview-card qreview-card--clickable"
      role="link"
      tabIndex={0}
      aria-label={`Read review by ${review.author} on Google Maps`}
      onClick={() => openExternalUrl(cardHref)}
      onKeyDown={handleCardKeyDown}
    >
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
                onClick={(e) => e.stopPropagation()}
              >
                {review.author}
              </a>
            ) : (
              <span className="qreview-author__name">{review.author}</span>
            )}
            <span className="qreview-author__time">
              {review.relativeTime || 'Verified on Google'}
            </span>
          </div>
        </div>
        <span className="qreview-gbadge" title="Google Review">
          <GoogleMark size={15} />
        </span>
      </div>

      <div className="qreview-card__rating">
        <StarRow rating={ratingValue} size={16} />
        <span className="qreview-pill-5">{ratingValue.toFixed(1)}</span>
      </div>

      <blockquote className="qreview-quote no-capitalize">
        {shownText || `Rated ${ratingValue} stars on Google Maps.`}
      </blockquote>

      {isLong && (
        <button
          type="button"
          className="qreview-more-btn"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {expanded ? 'Show less' : 'Read full review'}
        </button>
      )}

      <figcaption className="qreview-card__foot">
        {review.translated && <span className="qreview-translated">Translated by Google</span>}
        <a
          href={cardHref}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="qreview-maps-link"
          onClick={(e) => e.stopPropagation()}
        >
          View on Google Maps
        </a>
      </figcaption>
    </figure>
  );
}

/**
 * Live Google Business Profile reviews for Qaroo India Private Limited,
 * fetched fresh from /api/v1/public/google-reviews?sort=newest.
 * Hidden automatically when unconfigured or Google is unavailable.
 */
export default function GoogleReviews({ heading = 'What people say about us on Google', minRating = null }) {
  const ref = useRef(null);
  const lastFetchedRef = useRef(0);
  const [near, setNear] = useState(false);
  const [data, setData] = useState(null);

  const loadReviews = useCallback(async () => {
    try {
      const qs = minRating ? `?minRating=${encodeURIComponent(minRating)}&sort=newest` : '?sort=newest';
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

  const reviews = useMemo(() => {
    if (!data?.enabled || !Array.isArray(data.reviews)) return [];
    if (typeof minRating === 'number' && Number.isFinite(minRating)) {
      return data.reviews.filter((r) => typeof r.rating === 'number' && Math.round(r.rating) >= minRating);
    }
    return data.reviews;
  }, [data, minRating]);

  const show = Boolean(data?.enabled && (reviews.length > 0 || data.total > 0));
  const profileHref = data?.reviewsUri || data?.mapsUri || DEFAULT_GOOGLE_MAPS_URL;

  return (
    <section
      ref={ref}
      className={show ? 'page-section qreview-section' : undefined}
      aria-labelledby={show ? 'google-reviews' : undefined}
      data-testid="google-reviews"
    >
      {show && (
        <Container>
          <div className="qreview-header">
            <div>
              <p className="eyebrow">
                <GoogleMark size={15} />
                <span>Verified Google Reviews</span>
              </p>
              <h2 id="google-reviews" className="qreview-title">{heading}</h2>
              <p className="qreview-subtitle no-capitalize">
                Featuring live reviews from {data.name || 'Qaroo India Private Limited'} on Google Maps.
              </p>
            </div>

            <a
              href={profileHref}
              target="_blank"
              rel="noopener noreferrer"
              className="qreview-summary qreview-summary--link"
              aria-label="Open Qaroo India Google reviews page"
            >
              <div className="qreview-summary__score">
                <span className="qreview-summary__num">
                  {data.rating != null ? data.rating.toFixed(1) : '5.0'}
                </span>
                <div>
                  <StarRow rating={data.rating ?? 5} size={17} />
                  <p className="qreview-summary__count no-capitalize">
                    {data.rating != null ? `${data.rating.toFixed(1)} out of 5 · ` : ''}
                    <strong>{data.total}</strong> {data.total === 1 ? 'review' : 'reviews'} on Google
                  </p>
                </div>
              </div>
              <span className="qreview-summary__tag">Live Sync · Google Maps</span>
            </a>
          </div>

          {reviews.length > 0 && (
            <Row className="g-4 qreview-grid">
              {reviews.map((r, i) => (
                <Col md={6} lg={4} key={`${r.author}-${r.publishTime ?? i}`}>
                  <ReviewCard review={r} fallbackUri={profileHref} />
                </Col>
              ))}
            </Row>
          )}

          <div className="qreview-actions">
            <div className="qreview-actions__btns">
              <a href={profileHref} target="_blank" rel="noopener noreferrer" className="btn-eduact">
                See all reviews on Google
              </a>
              {data.writeReviewUri && (
                <a href={data.writeReviewUri} target="_blank" rel="noopener noreferrer" className="btn-eduact-outline">
                  Write a review
                </a>
              )}
            </div>
            <p className="qreview-attribution no-capitalize">
              Showing live reviews from Google Maps (click any review to open on Google). Source: Google Maps.
            </p>
          </div>
        </Container>
      )}
    </section>
  );
}
