import { useEffect, useRef, useState } from 'react';
import { Container, Row, Col } from 'react-bootstrap';
import { get } from '../api/api.js';

/**
 * The institute's live Google rating and reviews (Places API, through
 * /api/v1/public/google-reviews). Shown only when the server is configured
 * and Google answers; otherwise nothing at all.
 *
 * As Google's terms require: reviews in Google's own order (no picking),
 * each with its author's name, photo and profile link and a link to it on
 * Google Maps, "Translated by Google" when Google translated it, and the
 * Google Maps attribution. Display only: never in structured data.
 *
 * Loaded when the section scrolls near the screen, because every load is a
 * paid request to Google.
 */
export default function GoogleReviews({ heading = 'What people say about us on Google' }) {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return undefined;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setNear(true);
        io.disconnect();
      }
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return undefined;
    let active = true;
    get('/google-reviews')
      .then((res) => { if (active) setData(res?.data ?? null); })
      .catch(() => { if (active) setData(null); });
    return () => { active = false; };
  }, [near]);

  const show = data?.enabled && (data.total > 0 || data.reviews?.length > 0);

  return (
    <section ref={ref} className={show ? 'page-section' : undefined} aria-labelledby={show ? 'google-reviews' : undefined} data-testid="google-reviews">
      {show && (
        <Container>
          <div className="section-head reveal">
            <div>
              <p className="eyebrow">Google reviews</p>
              <h2 id="google-reviews">{heading}</h2>
            </div>
            <p className="desc">
              {data.rating != null && <><strong>{data.rating.toFixed(1)} out of 5</strong> · </>}
              {data.total} {data.total === 1 ? 'review' : 'reviews'} on Google
            </p>
          </div>

          <Row className="g-3">
            {data.reviews.map((r, i) => (
              <Col md={6} lg={4} key={`${r.author}-${i}`}>
                <figure className="eduact-card" style={{ height: '100%', margin: 0 }}>
                  <figcaption style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                    {r.photoUri && <img src={r.photoUri} alt="" width="36" height="36" loading="lazy" referrerPolicy="no-referrer" style={{ borderRadius: '50%' }} />}
                    <span>
                      {r.authorUri ? (
                        <a href={r.authorUri} target="_blank" rel="noopener noreferrer nofollow"><strong>{r.author}</strong></a>
                      ) : (
                        <strong>{r.author}</strong>
                      )}
                      {r.relativeTime && <span style={{ display: 'block', fontSize: '12px', color: 'var(--eduact-text)' }}>{r.relativeTime}</span>}
                    </span>
                  </figcaption>
                  {r.rating != null && (
                    <p aria-label={`${r.rating} out of 5`} style={{ color: '#F4C430', margin: '0 0 6px' }}>
                      {'★'.repeat(Math.round(r.rating))}
                      <span style={{ color: '#d1d5db' }}>{'★'.repeat(5 - Math.round(r.rating))}</span>
                    </p>
                  )}
                  <blockquote style={{ margin: 0, fontSize: '14px', whiteSpace: 'pre-line' }}>{r.text}</blockquote>
                  <p style={{ fontSize: '12px', marginTop: '8px', marginBottom: 0 }}>
                    {r.translated && <span>Translated by Google · </span>}
                    {r.reviewUri && <a href={r.reviewUri} target="_blank" rel="noopener noreferrer nofollow">View on Google Maps</a>}
                  </p>
                </figure>
              </Col>
            ))}
          </Row>

          <p style={{ marginTop: '20px', display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
            {data.reviewsUri && <a href={data.reviewsUri} target="_blank" rel="noopener noreferrer" className="btn-eduact">See all reviews on Google</a>}
            {data.writeReviewUri && <a href={data.writeReviewUri} target="_blank" rel="noopener noreferrer" className="btn-eduact-outline">Write a review</a>}
          </p>
          <p style={{ fontSize: '12px', color: 'var(--eduact-text)', marginBottom: 0 }}>
            Reviews from Google Maps, in the order Google shows them (at most five). Qaroo India does not choose, edit or store them. Source: Google Maps.
          </p>
        </Container>
      )}
    </section>
  );
}
