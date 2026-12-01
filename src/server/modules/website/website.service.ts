/**
 * Website content: the records behind the public pages, the copy of each
 * page, and the images placed on them.
 *
 * Visitors only ever read published records (the public router); editors work
 * through the back-office router, where every change is permission-checked
 * and audited. Publishing (and removing) a website record is its own
 * permission, so a writer's draft goes live only through someone trusted to
 * publish -- see `website:publish` in the permission catalogue.
 */

import { createHash } from 'node:crypto';
import {
  CMS_STATUSES,
  WEBSITE_IMAGE_MAX_BYTES,
  WEBSITE_PAGES,
  hasPermission,
  idSchema,
  type CmsCollection,
  type CmsStatus,
  type Permission,
  type WebsitePage,
} from '@ims/shared';
import { and, asc, count, desc, eq, ne, or, type SQL } from 'drizzle-orm';
import { db } from '../../db';
import { assessments, cmsEntries, cmsMedia, cmsPages, jobApplications, type CmsEntry } from '../../db/schema';
import type { DbLike } from '../../db/types';
import { recordAudit } from '../../services/audit';
import { newKey, readStoredFile, saveFile } from '../../services/storage';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText } from '../../utils/pagination';
import { CATEGORY_PRESETS, HAS_SLUG, NORMALISE, pageData, type Normalised } from './content';
import { first, one } from '../../db/query';

/* ------------------------------------------------------------------ *
 * Collections: how each kind of record is addressed and guarded
 * ------------------------------------------------------------------ */

interface CollectionInfo {
  /** Path segment under /public and /cms, as the old website used. */
  path: string;
  /** Response keys, as the old website's API answered. */
  many: string;
  one: string;
  /** What the record is called in messages and the audit trail. */
  noun: string;
  read: Permission;
  write: Permission;
  publish: Permission;
  orderBy: SQL[];
}

const WEBSITE = { read: 'website:read', write: 'website:write', publish: 'website:publish' } as const;
const JOBS = { read: 'jobPostings:read', write: 'jobPostings:write', publish: 'jobPostings:write' } as const;

export const COLLECTIONS: Record<CmsCollection, CollectionInfo> = {
  learning: { path: 'learning', many: 'programs', one: 'program', noun: 'learning program', ...WEBSITE, orderBy: [asc(cmsEntries.displayOrder), desc(cmsEntries.createdAt)] },
  business: { path: 'business-solutions', many: 'solutions', one: 'solution', noun: 'business solution', ...WEBSITE, orderBy: [asc(cmsEntries.displayOrder), desc(cmsEntries.createdAt)] },
  careers: { path: 'careers', many: 'jobs', one: 'job', noun: 'vacancy', ...JOBS, orderBy: [asc(cmsEntries.displayOrder), asc(cmsEntries.createdAt)] },
  mou: { path: 'mous', many: 'mous', one: 'mou', noun: 'MOU', ...WEBSITE, orderBy: [desc(cmsEntries.updatedAt)] },
  csr: { path: 'csr', many: 'projects', one: 'project', noun: 'CSR project', ...WEBSITE, orderBy: [desc(cmsEntries.year), asc(cmsEntries.createdAt)] },
  placement: {
    path: 'placements',
    many: 'placements',
    one: 'placement',
    noun: 'placement record',
    ...WEBSITE,
    orderBy: [asc(cmsEntries.displayOrder), desc(cmsEntries.createdAt)],
  },
  review: {
    path: 'reviews',
    many: 'reviews',
    one: 'review',
    noun: 'review',
    ...WEBSITE,
    orderBy: [asc(cmsEntries.displayOrder), desc(cmsEntries.createdAt)],
  },
};

/* ------------------------------------------------------------------ *
 * Media: images placed on website pages
 * ------------------------------------------------------------------ */

const IMAGE_TYPES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
  { mime: 'image/gif', ext: 'gif', test: (b) => ['GIF87a', 'GIF89a'].includes(b.subarray(0, 6).toString('latin1')) },
];

const DATA_URL = /^data:image\/[a-z0-9.+-]+;base64,([a-z0-9+/=\s]+)$/i;

export const mediaUrl = (id: string) => `/api/v1/public/media/${id}`;

/**
 * Store an image sent as a data URL and return its public address. The type
 * is decided by the file's content, never by what the data URL claims; SVG is
 * refused (it can carry script). The same image is stored once.
 */
export async function saveImage(ctx: RequestContext, dataUrl: string, database: DbLike = db, maxBytes = WEBSITE_IMAGE_MAX_BYTES): Promise<string> {
  const match = DATA_URL.exec(dataUrl);
  if (!match) throw ApiError.badRequest('That image could not be read. Please choose the file again.');
  const buffer = Buffer.from(match[1]!.replace(/\s+/g, ''), 'base64');
  if (buffer.length === 0) throw ApiError.badRequest('That image is empty.');
  if (buffer.length > maxBytes) {
    throw ApiError.badRequest(`Images must be under ${(maxBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB. Please use a smaller file.`);
  }
  const type = IMAGE_TYPES.find((t) => t.test(buffer));
  if (!type) throw ApiError.badRequest('Images must be PNG, JPEG, WebP or GIF files.');

  const sha256 = createHash('sha256').update(buffer).digest('hex');
  const existing = first(await database.select({ id: cmsMedia.id }).from(cmsMedia).where(eq(cmsMedia.sha256, sha256)));
  if (existing) return mediaUrl(existing.id);

  const key = newKey('website', type.ext);
  await saveFile(key, buffer);
  await database
    .insert(cmsMedia)
    .values({ storageKey: key, mimeType: type.mime, sizeBytes: buffer.length, sha256, createdById: ctx.actorId || null })
    .onConflictDoNothing({ target: cmsMedia.sha256 })
    ;
  const row = first(await database.select({ id: cmsMedia.id }).from(cmsMedia).where(eq(cmsMedia.sha256, sha256)));
  return mediaUrl(row!.id);
}

/** Replace every embedded data-URL image in a document with a stored image's address. */
export async function storeEmbeddedImages<T>(ctx: RequestContext, value: T, database: DbLike = db, maxBytes = WEBSITE_IMAGE_MAX_BYTES): Promise<T> {
  const walk = async (v: unknown): Promise<unknown> => {
    if (typeof v === 'string') return /^data:image\//i.test(v) ? await saveImage(ctx, v, database, maxBytes) : v;
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      for (const item of v) out.push(await walk(item));
      return out;
    }
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, item] of Object.entries(v)) out[k] = await walk(item);
      return out;
    }
    return v;
  };
  return (await walk(value)) as T;
}

export async function readMedia(id: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const row = first(await db.select().from(cmsMedia).where(eq(cmsMedia.id, id)));
  if (!row) return null;
  const buffer = await readStoredFile(row.storageKey);
  return buffer ? { buffer, mimeType: row.mimeType } : null;
}

/* ------------------------------------------------------------------ *
 * Records
 * ------------------------------------------------------------------ */

export type EntryDto = Record<string, unknown> & { _id: string; id: string; status: CmsStatus; createdAt: string; updatedAt: string };

export function entryDto(row: CmsEntry): EntryDto {
  return {
    ...row.data,
    _id: row.id,
    id: row.id,
    status: row.status,
    ...(row.slug ? { slug: row.slug } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface EntryQuery {
  status?: string;
  search?: string;
  tag?: string;
  year?: string;
}

/** Records of one kind, in the order the website shows them. Visitors see published ones only. */
export async function listEntries(collection: CmsCollection, query: EntryQuery, { drafts }: { drafts: boolean }): Promise<EntryDto[]> {
  const info = COLLECTIONS[collection];
  const where: (SQL | undefined)[] = [eq(cmsEntries.collection, collection)];
  if (!drafts) where.push(eq(cmsEntries.status, 'published'));
  else if (query.status && (CMS_STATUSES as readonly string[]).includes(query.status)) where.push(eq(cmsEntries.status, query.status as CmsStatus));
  if (query.tag && query.tag !== 'all') where.push(eq(cmsEntries.tag, query.tag));
  if (query.year && query.year !== 'all') where.push(eq(cmsEntries.year, query.year));
  const term = query.search?.trim().slice(0, 100);
  if (term) where.push(or(containsText(cmsEntries.title, term), containsText(cmsEntries.slug, term), containsText(cmsEntries.tag, term)));
  const rows = await db
    .select()
    .from(cmsEntries)
    .where(and(...where))
    .orderBy(...info.orderBy)
    .limit(1_000)
    ;
  return rows.map(entryDto);
}

async function entryRow(collection: CmsCollection, id: string): Promise<CmsEntry> {
  const row = first(await db
    .select()
    .from(cmsEntries)
    .where(and(eq(cmsEntries.collection, collection), eq(cmsEntries.id, id)))
    );
  if (!row) throw ApiError.notFound(capitalise(COLLECTIONS[collection].noun));
  return row;
}

export async function getEntry(collection: CmsCollection, id: string): Promise<EntryDto> {
  return entryDto(await entryRow(collection, id));
}

/** A published record by its URL name (the public detail pages). */
export async function publishedBySlug(collection: CmsCollection, slug: string): Promise<EntryDto> {
  const row = first(await db
    .select()
    .from(cmsEntries)
    .where(and(eq(cmsEntries.collection, collection), eq(cmsEntries.slug, slug.toLowerCase()), eq(cmsEntries.status, 'published')))
    );
  if (!row) throw ApiError.notFound(capitalise(COLLECTIONS[collection].noun));
  return entryDto(row);
}

/** "-2", "-3"... until the slug is free within its collection. */
export async function uniqueSlug(database: DbLike, collection: CmsCollection, slug: string, excludeId?: string): Promise<string> {
  const base = slug || 'item';
  for (let n = 1; n < 1_000; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const clash = first(await database
      .select({ id: cmsEntries.id })
      .from(cmsEntries)
      .where(and(eq(cmsEntries.collection, collection), eq(cmsEntries.slug, candidate), excludeId ? ne(cmsEntries.id, excludeId) : undefined))
      );
    if (!clash) return candidate;
  }
  throw ApiError.conflict('Could not find a free web address for this record. Please choose another slug.');
}

const can = (ctx: RequestContext, permission: Permission) => ctx.isOwner || hasPermission(ctx.permissions, permission);

/**
 * Validate and store a record. Without the publish permission the status
 * cannot change: a new record is saved as a draft, an edit keeps its status.
 */
async function prepare(ctx: RequestContext, collection: CmsCollection, body: unknown, existing?: CmsEntry): Promise<Normalised> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw ApiError.badRequest('Nothing to save');
  const normalised = NORMALISE[collection](body as Record<string, unknown>);
  // A vacancy may name the assessment its applicants take; it must exist.
  const assessmentId = normalised.data.assessmentId;
  if (collection === 'careers' && typeof assessmentId === 'string' && assessmentId) {
    // Not an id at all (PostgreSQL would refuse to compare it with one): it does not exist either.
    if (!idSchema.safeParse(assessmentId).success || !(first(await db.select({ id: assessments.id }).from(assessments).where(eq(assessments.id, assessmentId))))) {
      throw ApiError.badRequest('The chosen assessment does not exist.');
    }
  }
  if (!can(ctx, COLLECTIONS[collection].publish)) {
    normalised.status = existing?.status ?? 'draft';
  }
  normalised.data = { ...normalised.data, status: normalised.status };
  normalised.data = await storeEmbeddedImages(ctx, normalised.data);
  return normalised;
}

export async function createEntry(ctx: RequestContext, collection: CmsCollection, body: unknown): Promise<EntryDto> {
  const n = await prepare(ctx, collection, body);
  const info = COLLECTIONS[collection];
  const row = await db.transaction(async (tx) => {
    const slug = HAS_SLUG[collection] ? await uniqueSlug(tx, collection, n.slug ?? '') : null;
    const data = slug ? { ...n.data, slug } : n.data;
    const created = one(await tx
      .insert(cmsEntries)
      .values({ collection, slug, title: n.title, status: n.status, displayOrder: n.displayOrder, tag: n.tag, year: n.year, data, createdById: ctx.actorId || null, updatedById: ctx.actorId || null })
      .returning()
      );
    await recordAudit(tx, ctx, { action: 'create', entityType: `website_${collection}`, entityId: created.id, summary: `Added ${info.noun} "${created.title}"${created.status === 'published' ? ' (published)' : ' (draft)'}` });
    return created;
  });
  return entryDto(row);
}

export async function updateEntry(ctx: RequestContext, collection: CmsCollection, id: string, body: unknown): Promise<EntryDto> {
  const existing = await entryRow(collection, id);
  const n = await prepare(ctx, collection, body, existing);
  const info = COLLECTIONS[collection];
  const row = await db.transaction(async (tx) => {
    const slug = HAS_SLUG[collection] ? await uniqueSlug(tx, collection, n.slug ?? existing.slug ?? '', id) : null;
    const data = slug ? { ...n.data, slug } : n.data;
    const updated = one(await tx
      .update(cmsEntries)
      .set({ slug, title: n.title, status: n.status, displayOrder: n.displayOrder, tag: n.tag, year: n.year, data, updatedById: ctx.actorId || null })
      .where(eq(cmsEntries.id, id))
      .returning()
      );
    const statusNote = updated.status !== existing.status ? ` and ${updated.status === 'published' ? 'published' : 'unpublished'} it` : '';
    await recordAudit(tx, ctx, { action: 'update', entityType: `website_${collection}`, entityId: id, summary: `Edited ${info.noun} "${updated.title}"${statusNote}` });
    return updated;
  });
  return entryDto(row);
}

export async function togglePublish(ctx: RequestContext, collection: CmsCollection, id: string): Promise<EntryDto> {
  const existing = await entryRow(collection, id);
  const status: CmsStatus = existing.status === 'published' ? 'draft' : 'published';
  const row = await db.transaction(async (tx) => {
    const updated = one(await tx
      .update(cmsEntries)
      .set({ status, data: { ...existing.data, status }, updatedById: ctx.actorId || null })
      .where(eq(cmsEntries.id, id))
      .returning()
      );
    await recordAudit(tx, ctx, { action: 'status_change', entityType: `website_${collection}`, entityId: id, summary: `${status === 'published' ? 'Published' : 'Unpublished'} ${COLLECTIONS[collection].noun} "${existing.title}"` });
    return updated;
  });
  return entryDto(row);
}

export async function deleteEntry(ctx: RequestContext, collection: CmsCollection, id: string): Promise<void> {
  const existing = await entryRow(collection, id);
  await db.transaction(async (tx) => {
    // Applications keep the vacancy's title; only the link to the removed record goes.
    if (collection === 'careers') await tx.update(jobApplications).set({ jobEntryId: null }).where(eq(jobApplications.jobEntryId, id));
    await tx.delete(cmsEntries).where(eq(cmsEntries.id, id));
    await recordAudit(tx, ctx, { action: 'delete', entityType: `website_${collection}`, entityId: id, summary: `Removed ${COLLECTIONS[collection].noun} "${existing.title}"`, before: existing.data });
  });
}

/** Category presets merged with the categories already in use. */
export async function categories(collection: CmsCollection): Promise<string[]> {
  const used = await db.selectDistinct({ tag: cmsEntries.tag }).from(cmsEntries).where(eq(cmsEntries.collection, collection));
  return [...new Set([...(CATEGORY_PRESETS[collection] ?? []), ...used.map((u) => u.tag ?? '').filter((t) => t.trim() !== '')])];
}

/** Published MOU and CSR project counts, shown on the home and about pages. */
export async function stats(): Promise<{ mouCount: number; csrCount: number }> {
  const counted = async (collection: CmsCollection) =>
    (first(await db
      .select({ n: count() })
      .from(cmsEntries)
      .where(and(eq(cmsEntries.collection, collection), eq(cmsEntries.status, 'published')))
      ))?.n ?? 0;
  return { mouCount: await counted('mou'), csrCount: await counted('csr') };
}

/* ------------------------------------------------------------------ *
 * Page copy
 * ------------------------------------------------------------------ */

export function isWebsitePage(value: string): value is WebsitePage {
  return (WEBSITE_PAGES as readonly string[]).includes(value);
}

export async function getPage(page: WebsitePage) {
  const row = first(await db.select().from(cmsPages).where(eq(cmsPages.page, page)));
  return {
    content: {
      page,
      data: row?.data ?? {},
      updatedAt: row ? row.updatedAt.toISOString() : null,
    },
  };
}

export async function listPages() {
  const rows = await db.select({ page: cmsPages.page, updatedAt: cmsPages.updatedAt }).from(cmsPages);
  const updated = new Map(rows.map((r) => [r.page, r.updatedAt.toISOString()]));
  return { pages: WEBSITE_PAGES.map((page) => ({ page, updatedAt: updated.get(page) ?? null })) };
}

export async function updatePage(ctx: RequestContext, page: WebsitePage, body: unknown) {
  const raw = body && typeof body === 'object' ? (body as { data?: unknown }).data : undefined;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw ApiError.badRequest('Page content must be an object');
  const data = await storeEmbeddedImages(ctx, cleanPageData(raw));
  await db.transaction(async (tx) => {
    await tx
      .insert(cmsPages)
      .values({ page, data, updatedById: ctx.actorId || null })
      .onConflictDoUpdate({ target: cmsPages.page, set: { data, updatedById: ctx.actorId || null, updatedAt: new Date() } })
      ;
    await recordAudit(tx, ctx, { action: 'update', entityType: 'website_page', entityId: page, summary: `Edited the ${page} page copy` });
  });
  return await getPage(page);
}

/** Page copy as stored: plain values only, and no script links (see dropScriptLinks). */
export function cleanPageData(raw: unknown): Record<string, unknown> {
  const data = dropScriptLinks(pageData(raw));
  return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
}

/** Page copy holds button links and social URLs: a script URL never survives. */
function dropScriptLinks(value: unknown): unknown {
  if (typeof value === 'string') return /^\s*(javascript|vbscript):/i.test(value) || /^\s*data:(?!image\/)/i.test(value) ? '' : value;
  if (Array.isArray(value)) return value.map(dropScriptLinks);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, dropScriptLinks(v)]));
  return value;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
