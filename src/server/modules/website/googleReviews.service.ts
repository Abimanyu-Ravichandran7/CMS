/**
 * Live Google reviews of Qaroo India Private Limited's Google Business Profile,
 * fetched through Places API (New) Place Details.
 *
 * Configuration in server environment (.env / Vercel, never committed):
 *   GOOGLE_PLACES_API_KEY  a server key restricted to Places API (New)
 *   GOOGLE_PLACE_ID        optional if GOOGLE_PLACES_API_KEY is set (auto-looks
 *                          up "Qaroo India Private Limited Coimbatore" once).
 *
 * Without GOOGLE_PLACES_API_KEY, { enabled: false } is returned and the public
 * section stays hidden. Response is never cached (Cache-Control: no-store) so
 * newly posted Google reviews appear automatically on page visits.
 */

import { logger } from '../../config/logger';
import { ApiError } from '../../utils/ApiError';

const ENDPOINT = 'https://places.googleapis.com/v1/places/';
const SEARCH_ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';
const DEFAULT_BUSINESS_QUERY = 'Qaroo India Private Limited Coimbatore';
const FIELD_MASK = ['displayName', 'rating', 'userRatingCount', 'reviews', 'googleMapsUri', 'googleMapsLinks'].join(',');
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;

const resolvedPlaceCache = new Map<string, string>();

export interface GoogleReviewsConfig {
  apiKey?: string;
  placeId?: string;
  minRating?: number;
  newestFirst?: boolean;
  businessQuery?: string;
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
  id?: string;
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

async function resolvePlaceId(
  apiKey: string,
  query: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<string | null> {
  const cached = resolvedPlaceCache.get(query);
  if (cached) return cached;

  try {
    const response = await fetchImpl(SEARCH_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
      },
      body: JSON.stringify({ textQuery: query, maxResultCount: 3 }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { places?: PlacesPlace[] };
    const match = (data.places ?? []).find((p) => p.id && PLACE_ID.test(p.id));
    if (!match?.id) return null;
    resolvedPlaceCache.set(query, match.id);
    return match.id;
  } catch {
    return null;
  }
}

export async function googleReviews(config: GoogleReviewsConfig = {}): Promise<GoogleReviewsDto> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 5000;
  const apiKey = (config.apiKey ?? process.env.GOOGLE_PLACES_API_KEY ?? '').trim();
  if (!apiKey) return { enabled: false };

  const explicitPlaceId = config.placeId !== undefined ? config.placeId.trim() : (process.env.GOOGLE_PLACE_ID ?? '').trim();
  let placeId = explicitPlaceId;

  // Auto-resolve Place ID once when GOOGLE_PLACES_API_KEY is configured without GOOGLE_PLACE_ID.
  if (config.placeId === undefined && !placeId) {
    placeId = (await resolvePlaceId(apiKey, config.businessQuery ?? DEFAULT_BUSINESS_QUERY, fetchImpl, timeoutMs)) ?? '';
  }

  if (!placeId) return { enabled: false };
  if (!PLACE_ID.test(placeId)) {
    logger.warn('Google reviews: GOOGLE_PLACE_ID is not a place ID; the section stays hidden');
    return { enabled: false };
  }

  let response: Response;
  try {
    // The key travels in a header, never in the URL, so it cannot end up in logs.
    response = await fetchImpl(`${ENDPOINT}${placeId}?languageCode=en`, {
      headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': FIELD_MASK },
      signal: AbortSignal.timeout(timeoutMs),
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

  let mapped = (place.reviews ?? []).slice(0, 5).map((r) => {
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
  });

  if (typeof config.minRating === 'number' && Number.isFinite(config.minRating)) {
    const threshold = Math.max(1, Math.min(5, config.minRating));
    mapped = mapped.filter((r) => r.rating !== null && Math.round(r.rating) >= threshold);
  }

  if (config.newestFirst) {
    mapped = [...mapped].sort((a, b) => {
      const ta = a.publishTime ? Date.parse(a.publishTime) : 0;
      const tb = b.publishTime ? Date.parse(b.publishTime) : 0;
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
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
    reviews: mapped,
  };
}
