/**
 * READ-ONLY export of the corporate website database (MongoDB Atlas) for the
 * one-time migration into the unified QAROO INDIA database.
 *
 *   1. Put the connection string in a local, git-ignored file at the repository
 *      root (never paste it into chat or commit it):
 *
 *          .env.migration
 *          LEGACY_MONGODB_URI=mongodb+srv://<read-only-user>:<password>@<cluster>/
 *          LEGACY_MONGODB_DB=qaroo_cms            # optional, this is the default
 *          LEGACY_DNS_SERVERS=8.8.8.8,1.1.1.1     # optional, if SRV lookups fail
 *
 *      A dedicated Atlas user with only the "read" role on the database is
 *      strongly recommended, and this computer's IP must be allowed in Atlas
 *      Network Access.
 *
 *   2. Run:   node --env-file=.env.migration scripts/etl/corporate-mongo/export.mjs
 *
 * What it does: lists the collections and reads every document. It never
 * writes, updates or deletes anything in Atlas. Each collection is saved as
 * canonical Extended JSON (ObjectIds, dates and binary data keep their exact
 * types) under .migration-data/mongo/<timestamp>/, which is git-ignored because
 * it contains personal data (enquiries, job applications, resumes) and admin
 * password hashes. A manifest records the document count and SHA-256 of every
 * file so later import runs can prove they used exactly this export.
 *
 * The console shows collection names and counts only -- never document
 * contents and never the connection string.
 */

import { createHash } from 'node:crypto';
import dns from 'node:dns';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BSON, MongoClient } from 'mongodb';

// The driver exposes Extended JSON through its BSON namespace (not as a named export).
const { EJSON } = BSON;

const uri = process.env.LEGACY_MONGODB_URI;
const dbName = process.env.LEGACY_MONGODB_DB || 'qaroo_cms';

if (!uri) {
  console.error('LEGACY_MONGODB_URI is not set. Create .env.migration (see the header of this file) and run with --env-file=.env.migration');
  process.exit(1);
}
if (process.env.LEGACY_DNS_SERVERS) {
  dns.setServers(process.env.LEGACY_DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
}

/** Error messages from the driver can echo the host; never print the URI itself. */
const safe = (message) => String(message).split(uri).join('<connection string>');

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = resolve('.migration-data', 'mongo', stamp);
mkdirSync(outDir, { recursive: true });

const client = new MongoClient(uri, {
  serverSelectionTimeoutMS: 15_000,
  connectTimeoutMS: 15_000,
  appName: 'qaroo-india-migration-export',
});

try {
  await client.connect();
  const db = client.db(dbName);
  const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((name) => !name.startsWith('system.'))
    .sort();

  const manifest = { exportedAt: new Date().toISOString(), database: dbName, collections: [] };
  console.log(`Exporting ${collections.length} collections from "${dbName}" (read-only)…`);

  for (const name of collections) {
    const docs = await db.collection(name).find({}).toArray();
    const json = EJSON.stringify(docs, { relaxed: false }, 0);
    const file = `${name}.json`;
    writeFileSync(join(outDir, file), json, 'utf8');
    const sha256 = createHash('sha256').update(json).digest('hex');
    manifest.collections.push({ name, file, count: docs.length, bytes: Buffer.byteLength(json), sha256 });
    console.log(`  ${name.padEnd(24)} ${String(docs.length).padStart(6)} documents`);
  }

  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Done. Saved under ${outDir} (git-ignored).`);
} catch (error) {
  console.error(`Export failed: ${safe(error?.message ?? error)}`);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}
