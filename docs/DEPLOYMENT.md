# Deployment

The production setup runs **everything on Vercel as a unified single-project application**:

```
 Browser ──HTTPS──▶ Vercel (one domain)
                      ├─ /api/*  ──▶ Serverless API Function (api/index.ts -> Express)
                      │                ├─ PostgreSQL database (DATABASE_URL / POSTGRES_URL)
                      │                └─ Vercel Blob    PRIVATE store: documents, photos, report files
                      ├─ /*      ──▶ React Client SPA   Static assets (dist/, served via Edge CDN)
                      └─ Cron    ──▶ GET /api/v1/cron/tick (reminders + scheduled reports)
```

| Path | Destination | What runs |
|---|---|---|
| `/` (and non-API paths) | `dist/` | Vite build output, served as static files with client-side SPA fallback to `index.html` |
| `/api/*` | `api/index.ts` | Express 5 API running as a serverless function |

The browser calls `/api/v1` on the same domain, so `HttpOnly; Secure; SameSite=Strict` auth cookies are first-party and no CORS is involved.

---

## 1. Before you start

- [ ] Push the repository to GitHub.
- [ ] **Vercel plan.**
  - On **Hobby**, a cron job may run at most once a day (`30 1 * * *`).
  - On **Pro**, change the schedule to every 15 minutes (`"*/15 * * * *"`) if desired.
- [ ] **SMTP credentials** if you want real email, for example Amazon SES, Brevo, Mailgun or Postmark. Without SMTP, set `EMAIL_TRANSPORT=disabled`.
- [ ] A strong **owner initial password** of 10 or more characters. You change it at first sign-in.

## 2. Create the project and connect storage

1. In Vercel, choose **Add New → Project** and import the GitHub repository:
   - **Framework Preset: Vite** (automatically detected).
   - **Root Directory:** `./` (repository root, default).
   - **Build Command:** `npm run build`.
   - **Output Directory:** `dist`.
   No custom service configurations or workarounds needed! Vercel automatically deploys the frontend and the `api/` serverless functions.

2. **Database (PostgreSQL):**
   1. Provision a managed PostgreSQL database (Neon, Supabase, Vercel Postgres, or AWS RDS).
   2. Set `DATABASE_URL` (or `POSTGRES_URL`) in the **Production** environment (`postgresql://user:password@host:5432/dbname?sslmode=require`).
   3. For Preview, connect a **separate** PostgreSQL database or none. See [Preview deployments](#preview-deployments).
3. **Files:**
   1. Open **Storage → Blob**, create a store with **Private** access and connect it to the project.
   2. The server stores files only when it can find the store: `BLOB_STORE_ID` (Vercel connects with OIDC) or `BLOB_READ_WRITE_TOKEN`.
   3. Private blobs have no public URL. Every download still goes through the API's permission checks.
4. **Environment variables** (Project → Settings → Environment Variables, Production):

| Variable | Value |
|---|---|
| `JWT_ACCESS_SECRET` | a random secret: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `CRON_SECRET` | another random secret of 16 or more characters. Vercel Cron sends it; without it the jobs never run |
| `OWNER_EMAIL`, `OWNER_NAME`, `OWNER_INITIAL_PASSWORD` | the first owner account, created by the first production build |
| `INSTITUTE_NAME` | shown on receipts and reports (editable later in Settings) |
| `EMAIL_TRANSPORT` | `smtp` or `disabled`; production refuses `log` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | your mail provider, when `EMAIL_TRANSPORT=smtp` |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | optional: the token from Google Search Console / Bing Webmaster Tools ("HTML tag" method). Added to every website page at build time. A DNS TXT record is an alternative that needs no setting. See [SEO.md](SEO.md) |

These need nothing on Vercel; the server picks the right value itself:

- `NODE_ENV`: `production` on Vercel.
- `TRUST_PROXY`: `1`, because Vercel's edge is one hop.
- `APP_URL`: your production domain, from `VERCEL_PROJECT_PRODUCTION_URL`. Set it if you use a custom domain, because it is used in email links and certificate verification links.
- `MAX_UPLOAD_MB`: `4`, the most a Vercel Function accepts.
- `STORAGE_DRIVER`: `blob`, once a store is connected.

5. **Deploy.** For a production deployment the server's build:
   1. bundles the API;
   2. applies pending migrations to PostgreSQL (`drizzle-orm/node-postgres`);
   3. inserts missing reference data and the owner account.

   All of it is safe to repeat on every deploy, and a failed migration fails the build, so broken code never goes live.
6. Open `https://<your-domain>/api/v1/health`. It should report `"status":"ok"`.
7. Open the site and sign in with `OWNER_EMAIL` and `OWNER_INITIAL_PASSWORD`. You are asked to choose a new password.

**The server refuses to start in production if any of these is true** (the log names the variable):

- the JWT secret or owner password is a development default;
- `EMAIL_TRANSPORT=log`;
- `DATABASE_URL` is missing or not a `postgresql://` / `postgres://` URL;
- on Vercel, no Blob store is connected;
- a `CLIENT_URL` is plain `http://`.

`vercel.json` also sets security headers:

- **Content-Security-Policy:** only one inline script is allowed, by its hash. `src/test/csp.test.ts` fails if `app.html` changes without updating the hash in both `vercel.json` and `src/server/middleware/security.ts`.
- HSTS, `X-Frame-Options: DENY`, nosniff, a referrer policy and a permissions policy.
- Long-term caching for hashed assets.

### Preview deployments

Preview builds **never** migrate the database. That way a branch can't change the production schema. To use previews with data:

1. Connect a second PostgreSQL database (`DATABASE_URL`) to the Preview environment.
2. Set `MIGRATE_ON_BUILD=true` for Preview, so preview builds migrate and seed that database.

Preview builds also need the same secrets as production, set for Preview. Cron jobs run on production only.

## 3. After the first deploy

- [ ] Sign in as the owner at `/app/super-admin/login` (the Super Admin page; the website links only CRM Login and Interview Portal Login) and change the password (required). Keep that address with the owners.
- [ ] **Super Admin console → Roles:** check the nine system roles; give each staff member a role, or keep their individual permissions.
- [ ] **Settings:** institute name, address, GSTIN, code prefixes, lead sources, expense categories, report recipients.
- [ ] **Staff & permissions:** create staff accounts. Grant `reports:financial`, `payments:refund`, `documents:restricted` and the other permissions deliberately.
- [ ] **Reports → Email:** send yourself a report. History shows `sent`, and the email arrives with the attachment.
- [ ] **Reports → Schedules:** add the daily, weekly or monthly reports the owners want.
- [ ] Check **Vercel → Settings → Cron Jobs** lists `/api/v1/cron/tick`, and run it once from there.
- [ ] Set up backups (below) and do one restore drill.

## 4. Scheduled jobs

A long-running server runs two jobs on timers:

- report schedules, every minute;
- fee reminders, every 15 minutes.

On Vercel nothing runs between requests. Instead, Vercel Cron calls `GET /api/v1/cron/tick` with `Authorization: Bearer <CRON_SECRET>`, and the server runs both jobs once.

| Plan | Schedule in `vercel.json` | Effect |
|---|---|---|
| Hobby | `30 1 * * *` (once a day, 07:00 IST) | reminders daily; a scheduled report goes out at the next daily run after it is due |
| Pro | `*/15 * * * *` | reminders and scheduled reports within 15 minutes |

The endpoint answers `500` when a job failed, so failures show in the cron logs.

## 5. Limits on Vercel

- **4.5 MB per request and per response.**
  - Uploads are capped at 4 MB (`MAX_UPLOAD_MB`).
  - A very large export can exceed the response limit. Narrow its filters, or use the emailed report instead.
- **Vercel's per-request time limit** (the project's default function duration). Report generation for a year of data fits easily, but keep it in mind for bulk imports.
- **No files on the function's disk are needed.** The bundle carries the PDF fonts and the migration list (`scripts/build.mjs`).
- **Rate limits are kept per function instance.** Under load Vercel runs several instances, so the sign-in limit is per instance. For a hard limit, add a rate-limit rule in the Vercel Firewall for `/api/v1/auth/login`.
- **Settings** (time zone, prefixes) are cached per instance for up to a minute. After an owner edits Settings, other instances pick the change up within a minute.

## 6. Backups

- **Database:**
  - Use your PostgreSQL provider's automated snapshots / point-in-time recovery (Neon/Supabase/RDS).
  - Also keep your own off-site copy via `npm run db:backup` (uses `pg_dump --format=custom` into `data/backups/institute-*.dump`) or `pg_dump "$DATABASE_URL" -Fc -f institute-YYYYMMDD.dump`.
- **Files:** private blobs are not included in a database backup. Copy the store on a schedule with the Vercel Blob SDK or CLI if documents must survive deleting the store.

**Restore drill** (do it once before relying on a backup):

1. Restore into a **new** PostgreSQL database (`pg_restore --no-owner -d "$NEW_DATABASE_URL" institute-YYYYMMDD.dump`).
2. Point a Preview deployment at it.
3. Check `/api/v1/health` and a known receipt.

**Before every upgrade that adds migrations:** take a database backup first (`npm run db:backup` or provider snapshot), then migrate (`npm run db:migrate`) and seed (`npm run db:seed`).

## 7. Self-hosted / VPS deployment with PostgreSQL

1. Provision PostgreSQL 15+ (local or managed) and create the target database.
2. Set `DATABASE_URL=postgresql://user:password@127.0.0.1:5432/qaroo_india`, `JWT_ACCESS_SECRET`, `CRON_SECRET`, `OWNER_EMAIL`, `OWNER_NAME`, `OWNER_INITIAL_PASSWORD`, and `STORAGE_DIR=./storage` in `.env`.
3. Run `npm ci && npm run build`, then `npm run start:prod` (`dist/migrate.js` → `dist/seed.js` → `dist/server.js`) with `JOBS_ENABLED=true`.
4. Set `TRUST_PROXY` to the number of reverse proxies (Nginx/Caddy) in front of the server, and schedule `npm run db:backup:prod` daily with off-server sync of `data/backups/` and `storage/`.

## 8. Troubleshooting production

| Symptom | Cause and fix |
|---|---|
| The log shows `Installing dependencies...` and `npm run build` for `@ims/server` only, and no client build | Set Framework Preset to **Vite** and Root Directory to `./` (§2). |
| Build fails with `Invalid server environment configuration` | The message names the variable. On Vercel this is usually a missing `DATABASE_URL` (PostgreSQL) or Blob connection, a missing secret, or `EMAIL_TRANSPORT=log`. |
| Build fails while migrating | The build log shows the SQL error. Nothing went live; fix the problem and redeploy. |
| Health shows `database: down` | `DATABASE_URL` / `POSTGRES_URL` is missing, unreachable, or SSL settings (`?sslmode=require`) do not match your Postgres host. |
| Health shows `migrations: degraded` | This deployment's build did not migrate: a Preview without `MIGRATE_ON_BUILD=true`. |
| Uploads fail with `413` | The file is over 4 MB. This is a Vercel Function limit. |
| Reminders or scheduled reports never happen | Check that `CRON_SECRET` is set and that **Settings → Cron Jobs** shows the job. A `401` in its log means the secret differs. |
| Everyone gets "Too many requests" together | `TRUST_PROXY` is too low, so all users share the proxy's IP. Leave it unset on Vercel (it defaults to 1). |
| Report emails show `failed` | Open Reports → History: the provider's error is shown, for example authentication or a sender domain that isn't verified. Fix `SMTP_*`, then use **Retry**. |
