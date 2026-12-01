import { env } from '../config/env';
import { logger } from '../config/logger';
import { closeDatabase, openDatabase } from './index';
import { getMigrationStatus, runMigrations } from './migrator';

// Schema migrations prefer the direct (non-pooled) Neon endpoint when configured.
const handle = openDatabase(env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL);

try {
  const before = await getMigrationStatus(handle.pool);
  logger.info(
    { database: handle.location, pending: before.pending },
    `Applying ${before.pending.length} pending migration(s)`,
  );

  await runMigrations(handle.db);

  const after = await getMigrationStatus(handle.pool);
  if (after.pending.length > 0) {
    throw new Error(`Migrations still pending after apply: ${after.pending.join(', ')}`);
  }
  logger.info({ applied: after.applied }, 'Database schema is up to date');
} catch (error) {
  logger.error({ err: error }, 'Migration failed');
  process.exitCode = 1;
} finally {
  await handle.pool.end();
  await closeDatabase();
}
