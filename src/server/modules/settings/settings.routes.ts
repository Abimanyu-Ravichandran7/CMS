/**
 * Institute settings and the owner-curated lookup lists.
 *
 *   GET   /settings                       any signed-in user
 *   PATCH /settings                       settings:write
 *   GET   /settings/{lookup}              any signed-in user (?includeInactive=true)
 *   POST  /settings/{lookup}              settings:write
 *   PATCH /settings/{lookup}/:id          settings:write
 *   POST  /settings/{lookup}/reorder      settings:write
 *
 * {lookup} is lead-sources, expense-categories or job-categories. Items are
 * deactivated rather than deleted, because past records still reference them.
 */

import {
  PROFILE_TRACKS,
  lookupCreateSchema,
  lookupUpdateSchema,
  reorderSchema,
  updateSettingsSchema,
  type LookupItem,
} from '@ims/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { db } from '../../db';
import { expenseCategories, INSTITUTE_SETTINGS_ID, instituteSettings, jobCategories, leadSources } from '../../db/schema';
import {
  cleanupNonLeadWebhookAlerts,
  getLeadIntegrationsConfig,
  ingestWebhookLead,
  rotateLeadWebhookSecret,
} from '../webhooks/leadWebhook.service';
import { requireAnyPermission, requirePermission } from '../../middleware/auth';
import { diff, recordAudit } from '../../services/audit';
import { RECEIPT_IMAGE_KINDS, clearReceiptImage, readReceiptImage, saveReceiptImage, type ReceiptImageKind } from '../../services/receiptImages';
import { getSettings, loadSettings } from '../../services/settings';
import { ApiError } from '../../utils/ApiError';
import { contextFrom } from '../../utils/context';
import { created, ok } from '../../utils/respond';
import { paramId, parseBody } from '../../utils/validate';
import { toInstituteInfo } from '../users/serialize';
import { first, one } from '../../db/query';

export const settingsRouter = Router();

settingsRouter.get('/', (_req, res) => {
  ok(res, toInstituteInfo(getSettings()));
});

settingsRouter.patch('/', requirePermission('settings:write'), async (req, res) => {
  const input = parseBody(updateSettingsSchema, req);
  const ctx = contextFrom(req);
  const before = getSettings();

  const updated = await db.transaction(async (tx) => {
    const row = one(await tx
      .update(instituteSettings)
      .set({ ...input, updatedById: ctx.actorId })
      .where(eq(instituteSettings.id, INSTITUTE_SETTINGS_ID))
      .returning()
      );
    await recordAudit(tx, ctx, {
      action: 'update',
      entityType: 'settings',
      entityId: INSTITUTE_SETTINGS_ID,
      summary: 'Updated institute settings',
      ...diff(before as unknown as Record<string, unknown>, row as unknown as Record<string, unknown>),
    });
    return row;
  });

  // Other server instances pick the change up within a minute (ensureSettings).
  await loadSettings();
  ok(res, toInstituteInfo(updated));
});

/* ------------------------------------------------------------------ *
 * Images printed on bills and receipts (logo, signature)
 * ------------------------------------------------------------------ */

function imageKind(raw: unknown): ReceiptImageKind {
  if (!(RECEIPT_IMAGE_KINDS as readonly string[]).includes(String(raw))) throw ApiError.notFound('Image');
  return raw as ReceiptImageKind;
}

// Also for the people who make bills and receipts: their previews show the logo and signature.
settingsRouter.get('/receipt-images/:kind', requireAnyPermission('settings:read', 'bills:generate', 'payments:read'), async (req, res) => {
  const image = await readReceiptImage(imageKind(req.params.kind));
  if (!image) throw ApiError.notFound('Image');
  res.setHeader('Content-Type', image.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(image.buffer);
});

settingsRouter.put('/receipt-images/:kind', requirePermission('settings:write'), async (req, res) => {
  await saveReceiptImage(contextFrom(req), imageKind(req.params.kind), req.body?.dataUrl);
  ok(res, toInstituteInfo(getSettings()));
});

settingsRouter.delete('/receipt-images/:kind', requirePermission('settings:write'), async (req, res) => {
  await clearReceiptImage(contextFrom(req), imageKind(req.params.kind));
  ok(res, toInstituteInfo(getSettings()));
});

/* ------------------------------------------------------------------ *
 * Lookup lists
 * ------------------------------------------------------------------ */

type LookupTable = typeof leadSources | typeof expenseCategories | typeof jobCategories;

interface LookupConfig {
  path: string;
  label: string;
  table: LookupTable;
  /** Extra fields required on create (job categories need a track). */
  createExtras?: z.ZodObject;
}

const LOOKUPS: LookupConfig[] = [
  { path: 'lead-sources', label: 'lead source', table: leadSources },
  { path: 'expense-categories', label: 'expense category', table: expenseCategories },
  {
    path: 'job-categories',
    label: 'job category',
    table: jobCategories,
    createExtras: z.object({ track: z.enum(PROFILE_TRACKS) }),
  },
];

const includeInactiveQuery = z.object({ includeInactive: z.enum(['true', 'false']).optional() });

for (const lookup of LOOKUPS) {
  const t = lookup.table;
  const base = `/${lookup.path}`;

  settingsRouter.get(base, async (req, res) => {
    const { includeInactive } = includeInactiveQuery.parse(req.query);
    const rows = await db
      .select()
      .from(t)
      .where(includeInactive === 'true' ? undefined : eq(t.isActive, true))
      .orderBy(asc(t.sortOrder), asc(t.name))
      ;
    ok(res, rows as LookupItem[]);
  });

  settingsRouter.post(base, requirePermission('settings:write'), async (req, res) => {
    const schema = lookup.createExtras ? lookupCreateSchema.extend(lookup.createExtras.shape) : lookupCreateSchema;
    const input = schema.parse(req.body ?? {}) as z.infer<typeof lookupCreateSchema> & { track?: string };
    const ctx = contextFrom(req);

    const duplicate = first(await db
      .select({ id: t.id })
      .from(t)
      .where(sql`lower(${t.name}) = lower(${input.name})`)
      );
    if (duplicate) throw ApiError.conflict(`A ${lookup.label} named "${input.name}" already exists.`);

    const row = await db.transaction(async (tx) => {
      const maxOrder = (first(await tx.select({ max: sql<number>`coalesce(max(${t.sortOrder}), 0)` }).from(t)))?.max ?? 0;
      const inserted = one(await tx
        .insert(t)
        .values({ ...input, sortOrder: maxOrder + 1 } as never)
        .returning()
        );
      await recordAudit(tx, ctx, {
        action: 'create',
        entityType: lookup.path,
        entityId: inserted.id,
        summary: `Added ${lookup.label} "${inserted.name}"`,
        after: inserted,
      });
      return inserted;
    });
    created(res, row);
  });

  settingsRouter.patch(`${base}/:id`, requirePermission('settings:write'), async (req, res) => {
    const id = paramId(req);
    const input = parseBody(lookupUpdateSchema, req);
    const ctx = contextFrom(req);
    const existing = first(await db.select().from(t).where(eq(t.id, id)));
    if (!existing) throw ApiError.notFound(lookup.label);

    if (input.name) {
      const clash = first(await db
        .select({ id: t.id })
        .from(t)
        .where(and(sql`lower(${t.name}) = lower(${input.name})`, sql`${t.id} <> ${id}`))
        );
      if (clash) throw ApiError.conflict(`A ${lookup.label} named "${input.name}" already exists.`);
    }

    const row = await db.transaction(async (tx) => {
      const updated = one(await tx.update(t).set(input).where(eq(t.id, id)).returning());
      await recordAudit(tx, ctx, {
        action: 'update',
        entityType: lookup.path,
        entityId: id,
        summary: `Updated ${lookup.label} "${updated.name}"`,
        ...diff(existing as Record<string, unknown>, updated as Record<string, unknown>),
      });
      return updated;
    });
    ok(res, row);
  });

  settingsRouter.post(`${base}/reorder`, requirePermission('settings:write'), async (req, res) => {
    const { ids } = parseBody(reorderSchema, req);
    await db.transaction(async (tx) => {
      for (const [index, id] of ids.entries()) {
        await tx.update(t).set({ sortOrder: index + 1 }).where(eq(t.id, id));
      }
    });
    ok(res, { reordered: ids.length });
  });
}

/* ------------------------------------------------------------------ *
 * Automated Lead Capture Webhooks (Justdial, Indeed & Apps Script)
 * ------------------------------------------------------------------ */

function resolveOrigin(req: import('express').Request): string {
  const host = req.get('x-forwarded-host') || req.get('host');
  if (!host) return env.APP_URL;
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'https';
  return `${proto}://${host}`;
}

settingsRouter.get('/lead-integrations', requireAnyPermission('settings:read', 'settings:write', 'leads:write'), async (req, res) => {
  ok(res, await getLeadIntegrationsConfig(resolveOrigin(req)));
});

settingsRouter.post('/lead-integrations/rotate', requirePermission('settings:write'), async (req, res) => {
  await rotateLeadWebhookSecret(contextFrom(req));
  ok(res, await getLeadIntegrationsConfig(resolveOrigin(req)));
});

settingsRouter.post('/lead-integrations/test', requireAnyPermission('settings:write', 'leads:write'), async (req, res) => {
  const { provider } = parseBody(z.object({ provider: z.enum(['justdial', 'indeed']) }), req);
  const stamp = Date.now().toString().slice(-6);
  const sample =
    provider === 'justdial'
      ? {
          leadid: `JD-TEST-${stamp}`,
          name: `Test Justdial Lead ${stamp}`,
          mobile: `9876${stamp}`,
          email: `jd.test.${stamp}@example.com`,
          category: 'Data Analytics',
          area: 'RS Puram',
          city: 'Coimbatore',
        }
      : {
          externalId: `INDEED-TEST-${stamp}`,
          name: `Test Indeed Applicant ${stamp}`,
          email: `indeed.test.${stamp}@indeedemail.com`,
          phone: `9789${stamp}`,
          jobTitle: 'Data Analytics Trainee / Trainer',
          location: 'Coimbatore',
          qualification: 'B.E. / B.Tech',
          experience: '1 year',
        };
  const result = await ingestWebhookLead(provider, sample, { ip: req.ip, userAgent: req.get('user-agent') });
  created(res, result);
});

settingsRouter.post('/lead-integrations/cleanup', requireAnyPermission('settings:write', 'leads:write'), async (req, res) => {
  ok(res, await cleanupNonLeadWebhookAlerts(contextFrom(req)));
});
