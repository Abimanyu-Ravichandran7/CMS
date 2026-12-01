/**
 * Live Google reviews (Places API): the key never in a URL, Google's fields
 * mapped with their attributions, at most five reviews, only https links,
 * and a Google failure turned into a clean "unavailable". Google is
 * simulated: nothing here calls it, and no database is needed.
 */

import { describe, expect, it, vi } from 'vitest';
import { googleReviews } from '../src/server/modules/website/googleReviews.service';

const PLACE = 'ChIJexamplePlaceId_0123';

function google(body: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
}

describe('the Places API call', () => {
  it('is off without a key or place ID, and never calls Google then', async () => {
    const fetchImpl = google({});
    expect(await googleReviews({ apiKey: '', placeId: PLACE, fetchImpl })).toEqual({ enabled: false });
    expect(await googleReviews({ apiKey: 'k', placeId: '', fetchImpl })).toEqual({ enabled: false });
    expect(await googleReviews({ apiKey: 'k', placeId: '../../evil', fetchImpl })).toEqual({ enabled: false });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('maps the rating, count and up to five reviews with their attributions', async () => {
    const reviews = Array.from({ length: 6 }, (_, i) => ({
      rating: 5 - (i % 2),
      text: { text: `Review ${i}`, languageCode: 'en' },
      originalText: { text: i === 1 ? 'Tamil text' : `Review ${i}`, languageCode: i === 1 ? 'ta' : 'en' },
      relativePublishTimeDescription: 'a week ago',
      publishTime: '2026-11-20T10:00:00Z',
      googleMapsUri: `https://maps.google.com/review/${i}`,
      authorAttribution: { displayName: `Student ${i}`, uri: `https://maps.google.com/contrib/${i}`, photoUri: i === 2 ? 'http://insecure.example/photo.jpg' : `https://lh3.googleusercontent.com/${i}` },
    }));
    const fetchImpl = google({
      displayName: { text: 'Qaroo India Private Limited' },
      rating: 4.7,
      userRatingCount: 128,
      googleMapsUri: 'https://maps.google.com/?cid=1',
      googleMapsLinks: { writeAReviewUri: 'https://search.google.com/local/writereview?placeid=x' },
      reviews,
    });
    const out = await googleReviews({ apiKey: 'secret-key', placeId: PLACE, fetchImpl });
    if (!out.enabled) throw new Error('expected enabled');
    expect(out).toMatchObject({ name: 'Qaroo India Private Limited', rating: 4.7, total: 128, writeReviewUri: 'https://search.google.com/local/writereview?placeid=x' });
    // No reviews link from Google: the place's own Maps link instead.
    expect(out.reviewsUri).toBe('https://maps.google.com/?cid=1');
    expect(out.reviews).toHaveLength(5);
    expect(out.reviews[0]).toMatchObject({ author: 'Student 0', authorUri: 'https://maps.google.com/contrib/0', translated: false, reviewUri: 'https://maps.google.com/review/0' });
    expect(out.reviews[1]).toMatchObject({ translated: true, originalLanguage: 'ta' });
    expect(out.reviews[2]?.photoUri).toBeNull();

    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://places.googleapis.com/v1/places/${PLACE}?languageCode=en`);
    expect(url).not.toContain('secret-key');
    expect((init.headers as Record<string, string>)['X-Goog-Api-Key']).toBe('secret-key');
    expect((init.headers as Record<string, string>)['X-Goog-FieldMask']).toContain('reviews');
  });

  it('turns a refusal or no answer from Google into "unavailable"', async () => {
    await expect(googleReviews({ apiKey: 'k', placeId: PLACE, fetchImpl: google({ error: { message: 'API key not valid' } }, 403) })).rejects.toMatchObject({ status: 502, code: 'GOOGLE_UNAVAILABLE' });
    const silent = vi.fn(async () => {
      throw new DOMException('The operation timed out.', 'TimeoutError');
    }) as unknown as typeof fetch;
    await expect(googleReviews({ apiKey: 'k', placeId: PLACE, fetchImpl: silent })).rejects.toMatchObject({ code: 'GOOGLE_UNAVAILABLE' });
  });

  it('filters to 5-star reviews only and sorts newest first when requested', async () => {
    const fetchImpl = google({
      displayName: { text: 'Qaroo India Private Limited' },
      rating: 4.8,
      userRatingCount: 50,
      reviews: [
        { rating: 4, text: { text: 'Four star' }, publishTime: '2026-11-29T10:00:00Z', authorAttribution: { displayName: 'A' } },
        { rating: 5, text: { text: 'Older 5 star' }, publishTime: '2026-11-20T10:00:00Z', authorAttribution: { displayName: 'B' } },
        { rating: 5, text: { text: 'Newest 5 star' }, publishTime: '2026-11-30T10:00:00Z', authorAttribution: { displayName: 'C' } },
      ],
    });
    const out = await googleReviews({ apiKey: 'secret-key', placeId: PLACE, minRating: 5, newestFirst: true, fetchImpl });
    if (!out.enabled) throw new Error('expected enabled');
    expect(out.reviews.map((r) => r.author)).toEqual(['C', 'B']);
    expect(out.reviews.every((r) => r.rating === 5)).toBe(true);
  });

  it('resolves Place ID automatically when only GOOGLE_PLACES_API_KEY is supplied', async () => {
    const fetchImpl = vi.fn(async (url: string) => {
      if (url.includes('places:searchText')) {
        return new Response(JSON.stringify({ places: [{ id: PLACE, displayName: { text: 'Qaroo India Private Limited' } }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          displayName: { text: 'Qaroo India Private Limited' },
          rating: 4.9,
          userRatingCount: 80,
          reviews: [{ rating: 5, text: { text: 'Awesome' }, authorAttribution: { displayName: 'Student' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const prevPlaceId = process.env.GOOGLE_PLACE_ID;
    delete process.env.GOOGLE_PLACE_ID;
    try {
      const out = await googleReviews({
        apiKey: 'secret-key',
        businessQuery: 'Qaroo India Private Limited AutoTest',
        minRating: 5,
        fetchImpl,
      });
      if (!out.enabled) throw new Error('expected enabled');
      expect(out.name).toBe('Qaroo India Private Limited');
      expect(out.reviews).toHaveLength(1);
    } finally {
      if (prevPlaceId !== undefined) process.env.GOOGLE_PLACE_ID = prevPlaceId;
    }
  });

  it('fetches live Google Business Profile reviews via Featurable widget ID or URL without billing', async () => {
    const fetchImpl = google({
      success: true,
      widget: {
        uuid: 'c0570680-914a-4149-96e4-2d717a442928',
        averageRating: 4.9,
        totalReviewCount: 84,
        profileUrl: 'https://www.google.com/maps/place/Qaroo',
        reviews: [
          {
            id: '1',
            platform: 'gbp',
            rating: 4,
            comment: 'Good experience.',
            publishedAt: '2026-11-10T10:00:00Z',
            author: { name: 'Reviewer A' },
          },
          {
            id: '2',
            platform: 'gbp',
            rating: 5,
            comment: 'Great real-time project mentoring.',
            relativeTime: '2 days ago',
            publishedAt: '2026-11-28T10:00:00Z',
            reviewUrl: 'https://maps.google.com/review/2',
            author: {
              name: 'Reviewer B',
              photoUrl: 'https://lh3.googleusercontent.com/avatar2',
            },
          },
        ],
      },
    });

    const out = await googleReviews({
      apiKey: '',
      featurableWidgetId: 'https://featurable.com/api/v2/widgets/c0570680-914a-4149-96e4-2d717a442928',
      writeReviewUri: 'https://g.page/r/qaroo/review',
      minRating: 5,
      newestFirst: true,
      fetchImpl,
    });

    if (!out.enabled) throw new Error('expected enabled');
    expect(out.rating).toBe(4.9);
    expect(out.total).toBe(84);
    expect(out.reviewsUri).toBe('https://www.google.com/maps/place/Qaroo');
    expect(out.writeReviewUri).toBe('https://g.page/r/qaroo/review');
    expect(out.reviews).toHaveLength(1);
    expect(out.reviews[0]).toMatchObject({
      author: 'Reviewer B',
      rating: 5,
      text: 'Great real-time project mentoring.',
      relativeTime: '2 days ago',
      reviewUri: 'https://maps.google.com/review/2',
    });

    const [url] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string];
    expect(url).toBe('https://featurable.com/api/v2/widgets/c0570680-914a-4149-96e4-2d717a442928');
  });

  it('reads Featurable v2 gbpLocationSummary (reviewsCount, rating, writeAReviewUri) and object rating.value', async () => {
    const fetchImpl = google({
      success: true,
      widget: {
        uuid: 'c0570680-914a-4149-96e4-2d717a442928',
        gbpLocationSummary: {
          reviewsCount: 679,
          rating: 4.7,
          writeAReviewUri: 'https://www.google.com/maps/place//data=!4m3!3m2!1s0x1:0x2!12e1',
        },
        reviews: [
          {
            id: '1',
            platform: 'gbp',
            rating: { value: 4, max: 5 },
            text: 'Helpful sessions.',
            publishedAt: '2026-11-26T06:09:57.000Z',
            author: { name: 'Learner One', avatarUrl: 'https://lh3.googleusercontent.com/a1' },
          },
        ],
      },
    });

    const out = await googleReviews({
      apiKey: '',
      featurableWidgetId: 'c0570680-914a-4149-96e4-2d717a442928',
      fetchImpl,
    });

    if (!out.enabled) throw new Error('expected enabled');
    expect(out.rating).toBe(4.7);
    expect(out.total).toBe(679);
    expect(out.writeReviewUri).toBe('https://www.google.com/maps/place//data=!4m3!3m2!1s0x1:0x2!12e1');
    expect(out.reviews[0]?.rating).toBe(4);
    expect(out.reviews[0]?.photoUri).toBe('https://lh3.googleusercontent.com/a1');
  });
});
