/**
 * The public website's API: /api/v1/public.
 *
 * Mounted before the CSRF check and the session check: visitors have no
 * session, and these routes never read one. Reads return published content
 * only. The three forms (contact/brochure, job application, error report)
 * are rate limited per address and accept nothing that can change an
 * existing record.
 */

import { CMS_COLLECTIONS, RESUME_MAX_BYTES, idSchema } from '@ims/shared';
import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { env } from '../../config/env';
import { ApiError } from '../../utils/ApiError';
import { created, ok } from '../../utils/respond';
import { CATEGORY_PRESETS, HAS_SLUG } from './content';
import { googleReviews } from './googleReviews.service';
import { recordClientError, submitApplication, submitMessage } from './intake.service';
import { COLLECTIONS, categories, getPage, isWebsitePage, listEntries, publishedBySlug, readMedia, stats } from './website.service';

export const publicRouter = Router();

const limiter = (limit: number, message: string) =>
  rateLimit({
    windowMs: 15 * 60_000,
    // Tests submit many forms from one address.
    limit: env.NODE_ENV === 'test' ? 10_000 : limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'RATE_LIMITED', message)),
  });

const formLimiter = limiter(10, 'Too many submissions from this connection. Please try again in a few minutes.');
const errorReportLimiter = limiter(30, 'Too many reports.');
// Each call is a paid Google request: a modest limit per address.
const googleReviewsLimiter = limiter(60, 'Too many requests.');

/** Short shared caching: a published change shows within about a minute. */
function cacheBriefly(res: import('express').Response) {
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
}

const queryText = (req: Request, name: string): string | undefined => {
  const v = req.query[name];
  return typeof v === 'string' ? v : undefined;
};

for (const collection of CMS_COLLECTIONS) {
  const info = COLLECTIONS[collection];

  publicRouter.get(`/${info.path}`, async (req, res) => {
    cacheBriefly(res);
    ok(res, { [info.many]: await listEntries(collection, { search: queryText(req, 'search'), tag: queryText(req, 'tag'), year: queryText(req, 'year') }, { drafts: false }) });
  });

  if (CATEGORY_PRESETS[collection]) {
    publicRouter.get(`/${info.path}/categories`, async (_req, res) => {
      cacheBriefly(res);
      ok(res, { categories: await categories(collection) });
    });
  }

  if (HAS_SLUG[collection]) {
    publicRouter.get(`/${info.path}/by-slug/:slug`, async (req, res) => {
      const slug = String(req.params.slug ?? '');
      if (!/^[a-z0-9-]{1,120}$/i.test(slug)) throw ApiError.notFound(info.noun);
      cacheBriefly(res);
      ok(res, { [info.one]: await publishedBySlug(collection, slug) });
    });
  }
}

publicRouter.get('/content/:page', async (req, res) => {
  const page = String(req.params.page ?? '');
  if (!isWebsitePage(page)) throw ApiError.badRequest('Invalid page key');
  cacheBriefly(res);
  ok(res, await getPage(page));
});

/**
 * Live Google rating and reviews (Places API). Never cached or stored, as
 * Google's terms require; { enabled: false } until the key and place ID are set.
 */
publicRouter.get('/google-reviews', googleReviewsLimiter, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rawMin = typeof req.query.minRating === 'string' ? Number(req.query.minRating) : undefined;
  const minRating = rawMin && Number.isFinite(rawMin) ? Math.max(1, Math.min(5, Math.floor(rawMin))) : undefined;
  const newestFirst = req.query.sort === 'newest';
  const live = await googleReviews({ minRating, newestFirst });
  if (live.enabled) {
    ok(res, { ...live, source: 'google' });
    return;
  }

  // Free CMS fallback when Google Places API key is not configured:
  // serves published Website Admin reviews + optional Google Maps profile links.
  const entries = await listEntries('review', {}, { drafts: false });
  const aboutPage = await getPage('about').catch(() => null);
  const aboutData = (aboutPage?.content?.data ?? {}) as Record<string, unknown>;
  const safeHttps = (v: unknown): string | null =>
    typeof v === 'string' && v.trim().startsWith('https://') ? v.trim() : null;
  const mapsUri = safeHttps(aboutData.reviewsMapsUri);
  const writeReviewUri = safeHttps(aboutData.reviewsWriteUri);

  const allMapped = entries.map((e) => ({
    author: typeof e.author === 'string' && e.author.trim() ? e.author.trim() : e.title,
    role: typeof e.role === 'string' && e.role.trim() ? e.role.trim() : null,
    authorUri: safeHttps(e.authorUri),
    photoUri: typeof e.photoUri === 'string' && e.photoUri.trim() ? e.photoUri.trim() : null,
    rating: typeof e.rating === 'number' ? Math.max(1, Math.min(5, Math.round(e.rating))) : 5,
    text: typeof e.text === 'string' ? e.text : '',
    translated: false,
    originalLanguage: null,
    relativeTime:
      typeof e.relativeTime === 'string' && e.relativeTime.trim()
        ? e.relativeTime.trim()
        : typeof e.role === 'string' && e.role.trim()
          ? e.role.trim()
          : 'Verified Review',
    publishTime: e.updatedAt ?? e.createdAt ?? null,
    reviewUri: safeHttps(e.reviewUri) ?? mapsUri,
    flagUri: null,
  }));

  const threshold = minRating ?? 1;
  const filtered = allMapped.filter((r) => r.rating >= threshold);
  if (filtered.length === 0 && !mapsUri && !writeReviewUri) {
    ok(res, { enabled: false });
    return;
  }

  const overrideRating = Number(aboutData.reviewsRating);
  const overrideTotal = Number(aboutData.reviewsTotal);
  const computedAvg = allMapped.length
    ? Number((allMapped.reduce((sum, r) => sum + r.rating, 0) / allMapped.length).toFixed(1))
    : 5.0;

  ok(res, {
    enabled: true,
    source: 'cms',
    name: 'Qaroo India Private Limited',
    rating: Number.isFinite(overrideRating) && overrideRating >= 1 && overrideRating <= 5 ? overrideRating : computedAvg,
    total: Number.isFinite(overrideTotal) && overrideTotal > 0 ? Math.trunc(overrideTotal) : allMapped.length,
    mapsUri,
    reviewsUri: mapsUri,
    writeReviewUri,
    reviews: filtered,
  });
});

publicRouter.get('/stats', async (_req, res) => {
  cacheBriefly(res);
  ok(res, await stats());
});

/** Images on website pages. Content-addressed, so cached for a year. */
publicRouter.get('/media/:id', async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const media = id.success ? await readMedia(id.data) : null;
  if (!media) throw ApiError.notFound('Image');
  res.setHeader('Content-Type', media.mimeType);
  res.setHeader('Content-Length', String(media.buffer.length));
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.end(media.buffer);
});

publicRouter.post('/contact', formLimiter, async (req, res) => {
  const result = await submitMessage(req.body, { ip: req.ip, userAgent: req.get('user-agent') ?? undefined });
  created(res, {
    message: result.source === 'brochure' ? 'Thank you. Your brochure is on its way.' : 'Message received. We will get back to you soon.',
  });
});

/** The resume arrives as a multipart file; only this route takes one, held in memory to be checked. */
const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: RESUME_MAX_BYTES, files: 1, fields: 20, fieldSize: 10_000 },
}).single('resume');

publicRouter.post('/applications', formLimiter, resumeUpload, async (req, res) => {
  const result = await submitApplication(req.body, req.file);
  created(res, { message: 'Application received. Our team will review it and get back to you.', application: { _id: result.id } });
});

publicRouter.post('/client-errors', errorReportLimiter, async (req, res) => {
  await recordClientError(req.body);
  created(res, { received: true });
});
