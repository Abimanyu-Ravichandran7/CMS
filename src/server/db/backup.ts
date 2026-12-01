/**
 * CLI: consistent PostgreSQL backup using pg_dump.   npm run db:backup
 *                                                   (production: node dist/backup.js)
 *
 * Writes ./data/backups/institute-YYYYMMDD-HHMMSS.dump in pg_dump custom format
 * and keeps the newest --keep=N copies (default 30).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { env } from '../config/env';
import { logger } from '../config/logger';

function main(): void {
  const keepArg = process.argv.find((a) => a.startsWith('--keep='));
  const keep = keepArg ? Math.max(1, Number(keepArg.split('=')[1]) || 30) : 30;
  const folder = resolve(process.cwd(), 'data', 'backups');
  mkdirSync(folder, { recursive: true });

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const target = join(folder, `institute-${stamp}.dump`);
  if (existsSync(target)) throw new Error(`Backup ${target} already exists; wait a second and retry.`);

  const result = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', '--file', target, env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL], {
    encoding: 'utf8',
  });
  if (result.error) {
    throw new Error(`Could not run pg_dump (${result.error.message}). Install PostgreSQL client tools and ensure pg_dump is on PATH.`);
  }
  if (result.status !== 0) {
    throw new Error(`pg_dump failed (${result.status}): ${(result.stderr || result.stdout || '').trim()}`);
  }

  const backups = readdirSync(folder)
    .filter((f) => /^institute-\d{8}-\d{6}\.dump$/.test(f))
    .sort()
    .reverse();
  for (const old of backups.slice(keep)) rmSync(join(folder, old));

  logger.info(
    { file: target, bytes: statSync(target).size, kept: Math.min(backups.length, keep), removed: Math.max(0, backups.length - keep) },
    'PostgreSQL backup complete',
  );
}

try {
  main();
} catch (error) {
  logger.error({ err: error }, 'Backup failed');
  process.exitCode = 1;
}
