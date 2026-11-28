/**
 * Express application factory.
 *
 * Builds the app without binding a port, so the integration tests can drive it
 * in-process with Supertest and server.ts alone decides how to listen.
 *
 * Middleware order matters and is deliberate:
 *   1. request id + logging   -- so every later failure is traceable
 *   2. security headers, CORS -- applied even to requests that fail early
 *   3. body/cookie parsing    -- with a size cap against oversized payloads
 *   4. rate limiting          -- before any route does real work
 *   5. institute settings     -- cached, re-read once a minute
 *   6. routes
 *   7. 404, then the error handler, which must be registered last
 */

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { env, onVercel } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { apiRateLimit, corsMiddleware, securityHeaders } from './middleware/security';
import { v1Router } from './routes/v1';
import { ensureSettings } from './services/settings';

export function createApp(): Express {
  const app = express();

  // Behind Vercel/Render/a load balancer, the client IP arrives in X-Forwarded-For.
  // The hop count must be exact -- see TRUST_PROXY in config/env.ts.
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(requestLogger);
  app.use(securityHeaders);
  app.use(corsMiddleware);

  // 1 MB for JSON, except the website admin's API, whose records carry newly
  // uploaded images (data URLs, stored on arrival): 4 MB, inside the 4.5 MB a
  // Vercel function accepts. Resumes arrive as multipart, parsed by their route.
  const json = express.json({ limit: '1mb' });
  const cmsJson = express.json({ limit: '4mb' });
  app.use((req, res, next) => (/^\/(?:api\/)?v1\/(?:cms\/|settings\/receipt-images\/)/.test(req.path) ? cmsJson : json)(req, res, next));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  app.get(['/api', '/api/v1'], (_req, res) => res.json({ name: 'CRM QAROO INDIA API', status: 'ok', version: '1.0.0' }));
  app.use(['/api/v1', '/v1'], apiRateLimit, ensureSettings, v1Router);
  app.get(['/api/health', '/health'], (_req, res) => res.redirect('/api/v1/health'));

  // Standalone production: if dist/ exists and not on Vercel, serve client static files
  const distDir = resolve(process.cwd(), 'dist');
  if (env.NODE_ENV === 'production' && !onVercel && existsSync(resolve(distDir, 'index.html'))) {
    // The same address rules as vercel.json: one address per page, without a
    // trailing slash, and /courses/x served from the prerendered courses/x.html.
    app.use((req, res, next) => {
      if ((req.method === 'GET' || req.method === 'HEAD') && req.path.length > 1 && req.path.endsWith('/') && !req.path.startsWith('/api')) {
        const query = req.originalUrl.slice(req.path.length);
        // Leading slashes collapsed too: '//evil.example/' must never become a
        // protocol-relative redirect to another site.
        const clean = `/${req.path.replace(/^\/+/, '').replace(/\/+$/, '')}`;
        return res.redirect(308, clean + query);
      }
      next();
    });
    app.use(express.static(distDir, { extensions: ['html'] }));
    // Express 5 (path-to-regexp 8) needs a named wildcard; a bare '*' throws
    // "Missing parameter name" and stopped standalone production servers at boot.
    // The application, the website admin and the public website are separate pages;
    // any other website address gets the app shell (no canonical of its own).
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      const page = /^\/app(?:\/|$)/.test(req.path) ? 'app.html' : /^\/admin(?:\/|$)/.test(req.path) ? 'admin.html' : existsSync(resolve(distDir, 'spa.html')) ? 'spa.html' : 'index.html';
      res.sendFile(resolve(distDir, page));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
