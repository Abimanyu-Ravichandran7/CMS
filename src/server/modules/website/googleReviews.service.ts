/**
 * Live Google reviews of the institute's Google Business Profile, through
 * Places API (New) Place Details: the overall rating, the total number of
 * reviews and the (at most five) reviews Google chooses, in Google's order.
 *
 * Display only, as Google's terms require:
 *   - nothing is stored or cached (each request asks Google; the response is
 *     sent with Cache-Control: no-store);
 *   - nothing goes into structured data (Google does not allow reviews taken
 *     from another site there; course stars come from the institute's own
 *     student reviews, src/site/data/reviews.js);
 *   - every review keeps its author's name, photo and profile link, its link
 *     on Google Maps, and Google's "translated" marker.
 *
 * Configuration, in the Vercel environment (never committed):
 *   GOOGLE_PLACES_API_KEY  a server key restricted to Places API (New)
 *   GOOGLE_PLACE_ID        the Business Profile's place ID (scripts/google/find-place-id.mjs)
 * Without both the public website hides the section. Setup: docs/GOOGLE_REVIEWS.md.
 */

import { logger } from '../../config/logger';
import { ApiError } from '../../utils/ApiError';

const ENDPOINT = 'https://places.googleapis.com/v1/places/';
const FIELD_MASK = ['displayName', 'rating', 'userRatingCount', 'reviews', 'googleMapsUri', 'googleMapsLinks'].join(',');
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;

export interface GoogleReviewsConfig {
  apiKey?: string;
  placeId?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface GoogleReview {
  author: string;
  authorUri: string | null;
  photoUri: string | null;
  rating: number | null;
  text: string;
  /** Google translated the text; the page says so, as Google requires. */
  translated: boolean;
  originalLanguage: string | null;
  relativeTime: string | null;
  publishTime: string | null;
  /** The review on Google Maps. */
  reviewUri: string | null;
  /** Google's "report this review" link. */
  flagUri: string | null;
}

export type GoogleReviewsDto =
  | { enabled: false }
  | {
      enabled: true;
      name: string | null;
      rating: number | null;
      total: number;
      mapsUri: string | null;
      reviewsUri: string | null;
      writeReviewUri: string | null;
      reviews: GoogleReview[];
    };

interface PlacesReview {
  rating?: number;
  text?: { text?: string; languageCode?: string };
  originalText?: { text?: string; languageCode?: string };
  relativePublishTimeDescription?: string;
  publishTime?: string;
  googleMapsUri?: string;
  flagContentUri?: string;
  authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
}

interface PlacesPlace {
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  googleMapsLinks?: { reviewsUri?: string; writeAReviewUri?: string };
  reviews?: PlacesReview[];
}

/** Only https links from Google are passed on to the page. */
const https = (v: unknown): string | null => (typeof v === 'string' && v.startsWith('https://') ? v : null);

const unavailable = () => new ApiError(502, 'GOOGLE_UNAVAILABLE', 'Google reviews are not available right now.');

export async function googleReviews(config: GoogleReviewsConfig = {}): Promise<GoogleReviewsDto> {
  const apiKey = (config.apiKey ?? process.env.GOOGLE_PLACES_API_KEY ?? '').trim();
  const placeId = (config.placeId ?? process.env.GOOGLE_PLACE_ID ?? '').trim();
  if (!apiKey || !placeId) return { enabled: false };
  if (!PLACE_ID.test(placeId)) {
    logger.warn('Google reviews: GOOGLE_PLACE_ID is not a place ID; the section stays hidden');
    return { enabled: false };
  }

  let response: Response;
  try {
    // The key travels in a header, never in the URL, so it cannot end up in logs.
    response = await (config.fetchImpl ?? fetch)(`${ENDPOINT}${placeId}?languageCode=en`, {
      headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': FIELD_MASK },
      signal: AbortSignal.timeout(config.timeoutMs ?? 5000),
    });
  } catch (error) {
    logger.warn({ reason: (error as Error).name }, 'Google reviews: Places API did not answer');
    throw unavailable();
  }
  if (!response.ok) {
    logger.warn({ status: response.status }, 'Google reviews: Places API refused the request');
    throw unavailable();
  }

  let place: PlacesPlace;
  try {
    place = (await response.json()) as PlacesPlace;
  } catch {
    throw unavailable();
  }
  const mapsUri = https(place.googleMapsUri);
  return {
    enabled: true,
    name: place.displayName?.text ?? null,
    rating: typeof place.rating === 'number' ? place.rating : null,
    total: typeof place.userRatingCount === 'number' ? place.userRatingCount : 0,
    mapsUri,
    reviewsUri: https(place.googleMapsLinks?.reviewsUri) ?? mapsUri,
    writeReviewUri: https(place.googleMapsLinks?.writeAReviewUri),
    reviews: (place.reviews ?? []).slice(0, 5).map((r) => {
      const shown = r.text?.languageCode;
      const original = r.originalText?.languageCode;
      return {
        author: r.authorAttribution?.displayName?.trim() || 'Google user',
        authorUri: https(r.authorAttribution?.uri),
        photoUri: https(r.authorAttribution?.photoUri),
        rating: typeof r.rating === 'number' ? r.rating : null,
        text: r.text?.text ?? r.originalText?.text ?? '',
        translated: Boolean(shown && original && shown !== original),
        originalLanguage: original ?? null,
        relativeTime: r.relativePublishTimeDescription ?? null,
        publishTime: r.publishTime ?? null,
        reviewUri: https(r.googleMapsUri),
        flagUri: https(r.flagContentUri),
      };
    }),
  };
}
