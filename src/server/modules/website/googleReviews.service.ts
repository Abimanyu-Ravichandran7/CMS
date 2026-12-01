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
const FEATURABLE_V2 = 'https://featurable.com/api/v2/widgets/';
const FEATURABLE_V1 = 'https://featurable.com/api/v1/widgets/';
const DEFAULT_BUSINESS_QUERY = 'Qaroo India Private Limited Coimbatore';
const DEFAULT_MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=Qaroo+India+Private+Limited+Coimbatore';
const FIELD_MASK = ['displayName', 'rating', 'userRatingCount', 'reviews', 'googleMapsUri', 'googleMapsLinks'].join(',');
const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
const WIDGET_ID = /^[A-Za-z0-9_-]{8,100}$/;

const resolvedPlaceCache = new Map<string, string>();

export interface GoogleReviewsConfig {
  apiKey?: string;
  placeId?: string;
  featurableWidgetId?: string;
  mapsUri?: string;
  writeReviewUri?: string;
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

interface FeaturableReview {
  id?: string;
  platform?: string;
  rating?: number | { value?: number; max?: number };
  starRating?: number;
  comment?: string;
  text?: string;
  relativeTime?: string;
  relativePublishTimeDescription?: string;
  publishedAt?: string;
  createTime?: string;
  publishTime?: string;
  reviewUrl?: string;
  url?: string;
  author?: {
    name?: string;
    profileUrl?: string;
    url?: string;
    photoUrl?: string;
    profile_photo_url?: string;
    avatarUrl?: string;
  };
  reviewer?: {
    displayName?: string;
    profilePhotoUrl?: string;
  };
}

interface FeaturableSummary {
  reviewsCount?: number;
  rating?: number;
  writeAReviewUri?: string;
  profileUrl?: string;
}

interface FeaturableResponse {
  success?: boolean;
  averageRating?: number;
  totalReviewCount?: number;
  profileUrl?: string;
  reviews?: FeaturableReview[];
  widget?: {
    uuid?: string;
    name?: string;
    averageRating?: number;
    totalReviewCount?: number;
    profileUrl?: string;
    gbpLocationSummary?: FeaturableSummary;
    reviews?: FeaturableReview[];
  };
}

function parseFeaturableId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const fromUrl = trimmed.match(/featurable\.com\/(?:api\/v[12]\/)?widgets\/([A-Za-z0-9_-]{8,100})/i);
  const candidate = fromUrl ? fromUrl[1]! : trimmed;
  return WIDGET_ID.test(candidate) ? candidate : null;
}

function filterAndSortReviews(reviews: GoogleReview[], config: GoogleReviewsConfig): GoogleReview[] {
  let result = reviews;
  if (typeof config.minRating === 'number' && Number.isFinite(config.minRating)) {
    const threshold = Math.max(1, Math.min(5, config.minRating));
    result = result.filter((r) => r.rating !== null && Math.round(r.rating) >= threshold);
  }
  if (config.newestFirst) {
    result = [...result].sort((a, b) => {
      const ta = a.publishTime ? Date.parse(a.publishTime) : 0;
      const tb = b.publishTime ? Date.parse(b.publishTime) : 0;
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
  }
  return result;
}

async function fetchFeaturableReviews(
  rawWidgetId: string,
  config: GoogleReviewsConfig,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<GoogleReviewsDto> {
  const widgetId = parseFeaturableId(rawWidgetId);
  if (!widgetId) {
    logger.warn('Google reviews: featurableWidgetId is invalid; the section stays hidden');
    return { enabled: false };
  }

  let response: Response;
  try {
    response = await fetchImpl(`${FEATURABLE_V2}${widgetId}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 404) {
      response = await fetchImpl(`${FEATURABLE_V1}${widgetId}`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    }
  } catch (error) {
    logger.warn({ reason: (error as Error).name }, 'Google reviews: Featurable did not answer');
    throw unavailable();
  }

  if (!response.ok) {
    logger.warn({ status: response.status }, 'Google reviews: Featurable refused the request');
    throw unavailable();
  }

  let payload: FeaturableResponse;
  try {
    payload = (await response.json()) as FeaturableResponse;
  } catch {
    throw unavailable();
  }

  const widget = payload.widget;
  const summary = widget?.gbpLocationSummary;
  const rawReviews = widget?.reviews ?? payload.reviews ?? [];
  const mapsUri =
    https(config.mapsUri) ??
    https(summary?.profileUrl) ??
    https(widget?.profileUrl) ??
    https(payload.profileUrl) ??
    DEFAULT_MAPS_URL;
  const writeReviewUri = https(config.writeReviewUri) ?? https(summary?.writeAReviewUri);

  const mappedAll: GoogleReview[] = rawReviews
    .filter((r) => !r.platform || r.platform.toLowerCase() === 'gbp' || r.platform.toLowerCase() === 'google')
    .map((r) => {
      const ratingRaw =
        typeof r.rating === 'number'
          ? r.rating
          : typeof r.rating?.value === 'number'
            ? r.rating.value
            : r.starRating;
      const publishTime = r.publishedAt ?? r.publishTime ?? r.createTime ?? null;
      return {
        author: r.author?.name?.trim() || r.reviewer?.displayName?.trim() || 'Google user',
        authorUri: https(r.author?.profileUrl ?? r.author?.url),
        photoUri: https(r.author?.photoUrl ?? r.author?.profile_photo_url ?? r.author?.avatarUrl ?? r.reviewer?.profilePhotoUrl),
        rating: typeof ratingRaw === 'number' ? ratingRaw : null,
        text: (r.comment ?? r.text ?? '').trim(),
        translated: false,
        originalLanguage: null,
        relativeTime: r.relativeTime ?? r.relativePublishTimeDescription ?? (publishTime ? publishTime.slice(0, 10) : null),
        publishTime,
        reviewUri: https(r.reviewUrl ?? r.url) ?? mapsUri,
        flagUri: null,
      };
    });

  const filtered = filterAndSortReviews(mappedAll, config);
  const avgRaw = summary?.rating ?? widget?.averageRating ?? payload.averageRating;
  const totalRaw = summary?.reviewsCount ?? widget?.totalReviewCount ?? payload.totalReviewCount;
  const rated = mappedAll.filter((r): r is GoogleReview & { rating: number } => typeof r.rating === 'number');
  const computedAvg = rated.length
    ? Number((rated.reduce((sum, r) => sum + r.rating, 0) / rated.length).toFixed(1))
    : null;

  return {
    enabled: true,
    name: 'Qaroo India Private Limited',
    rating: typeof avgRaw === 'number' ? avgRaw : computedAvg,
    total: typeof totalRaw === 'number' ? totalRaw : mappedAll.length,
    mapsUri,
    reviewsUri: mapsUri,
    writeReviewUri,
    reviews: filtered,
  };
}

export async function googleReviews(config: GoogleReviewsConfig = {}): Promise<GoogleReviewsDto> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 5000;
  const apiKey = (config.apiKey ?? process.env.GOOGLE_PLACES_API_KEY ?? '').trim();
  const featurableWidgetId = (config.featurableWidgetId ?? process.env.FEATURABLE_WIDGET_ID ?? '').trim();

  if (!apiKey) {
    if (!featurableWidgetId) return { enabled: false };
    return fetchFeaturableReviews(featurableWidgetId, config, fetchImpl, timeoutMs);
  }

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

  const filtered = filterAndSortReviews(mapped, config);

  const mapsUri = https(place.googleMapsUri);
  return {
    enabled: true,
    name: place.displayName?.text ?? null,
    rating: typeof place.rating === 'number' ? place.rating : null,
    total: typeof place.userRatingCount === 'number' ? place.userRatingCount : 0,
    mapsUri,
    reviewsUri: https(place.googleMapsLinks?.reviewsUri) ?? mapsUri,
    writeReviewUri: https(place.googleMapsLinks?.writeAReviewUri),
    reviews: filtered,
  };
}
