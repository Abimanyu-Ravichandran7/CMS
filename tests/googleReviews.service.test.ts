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
});
