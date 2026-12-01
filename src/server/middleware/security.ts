/**
 * HTTP hardening: security headers, CORS, and baseline rate limiting.
 *
 * CORS here is about which BROWSER origins may read responses while sending
 * cookies. It is not access control -- a script outside a browser ignores CORS
 * entirely. Authentication and per-route authorization (Milestone 2) remain the
 * actual security boundary; CORS only stops other websites from riding along
 * on a logged-in staff member's cookies.
 */

import cors from 'cors';
import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { API_CSP } from './csp';

export { API_CSP, PAGE_CSP, PERMISSIONS_POLICY, legacyRedirectTarget, pageSurfaceForPath } from './csp';

export const securityHeaders = helmet({
  // Per-surface CSP is attached separately: API routes receive API_CSP while
  // standalone static HTML pages receive PAGE_CSP (mirroring vercel.json).
  contentSecurityPolicy: false,
  frameguard: { action: 'deny' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  // HSTS only makes sense once the API is served over HTTPS.
  strictTransportSecurity: env.NODE_ENV === 'production',
});

export const apiSecurityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader('Content-Security-Policy', API_CSP);
  next();
};

const allowedOrigins = new Set(env.CLIENT_URL);

export const corsMiddleware = cors({
  origin(origin, callback) {
    // No Origin header: same-origin requests, curl, server-to-server, health
    // probes. CORS does not apply to them, so there is nothing to allow or deny.
    if (!origin) return callback(null, true);
    if (allowedOrigins.has(origin)) return callback(null, true);
    // Only the configured origins (CLIENT_URL). The site and the API share one
    // origin on Vercel, so no wildcard such as "*.vercel.app" is needed -- and
    // one would let any site on that domain read responses with credentials.
    // Unknown origins get no CORS headers, so the browser refuses to expose the
    // response. Not an error -- throwing here would turn it into a 500.
    return callback(null, false);
  },
  // Required for the HttpOnly session cookies introduced in Milestone 2.
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id', 'Idempotency-Key'],
  // Content-Disposition lets the client read the filename of PDF/Excel downloads.
  exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'RateLimit', 'RateLimit-Policy'],
  maxAge: 600,
});

/**
 * Flood guard for the whole API, per IP (600 a minute by default). It must stay
 * well above normal use: an office behind one address shares it, and each page
 * makes several requests. Sign-in and password links have their own, much
 * tighter limits plus account lockout.
 */
export const apiRateLimit = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  // Liveness probes must never be throttled into a false "service down".
  skip: (req) => req.path === '/health/live',
  handler: (_req, _res, next) => {
    next(ApiError.tooManyRequests());
  },
});
