/**
 * The database step of a Vercel build, run by scripts/build.mjs after
 * bundling when VERCEL is set: on PRODUCTION deployments, bring the hosted
 * database up to date -- apply pending migrations, then insert missing
 * reference data (seed). A failure fails the build, so broken code never
 * goes live.
 *
 * Preview deployments skip it, so a branch can never change the production
 * schema. Give previews their own database and set MIGRATE_ON_BUILD=true for
 * the Preview environment to migrate that one.
 *
 * It runs with NODE_ENV=production, so the production checks in
 * config/env.ts apply: the seed can never create the owner with the
 * published development password.
 */

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dist = (file) => fileURLToPath(new URL(`../dist/${file}`, import.meta.url));

const hasRemoteDb = Boolean(
  process.env.POSTGRES_URL ||
  (process.env.DATABASE_URL && /^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL))
);

const isPreview = process.env.VERCEL_ENV === 'preview';
const shouldMigrateOnPreview = process.env.MIGRATE_ON_BUILD === 'true';

if (isPreview && !shouldMigrateOnPreview) {
  console.log('Database migration skipped on Vercel Preview (set MIGRATE_ON_BUILD=true with a separate preview DB to enable).');
} else if (hasRemoteDb || shouldMigrateOnPreview) {
  console.log('Running database migrations and seed for PostgreSQL database...');
  // A failed migration or seed fails the build, so code that expects a newer
  // schema never goes live against an older database.
  const env = { ...process.env, NODE_ENV: 'production', JOBS_ENABLED: 'false' };
  for (const step of ['migrate.js', 'seed.js']) {
    execFileSync(process.execPath, [dist(step)], { stdio: 'inherit', env });
  }
} else {
  console.log('Database migration skipped during build: no PostgreSQL URL configured (POSTGRES_URL / DATABASE_URL).');
  console.log('Connect PostgreSQL (Neon, Supabase, RDS, or Vercel Postgres) and set DATABASE_URL in project settings to enable migrations.');
}
