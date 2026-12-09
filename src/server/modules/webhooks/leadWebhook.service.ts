/**
 * Inbound Justdial, Indeed, and generic CRM lead capture service.
 *
 * Security model:
 *   - Public endpoints authenticate via the institute's DB-stored webhook
 *     secret (Header `X-Webhook-Secret`, `Authorization: Bearer ...`, or query
 *     param `?secret=...` / `?token=...`).
 *   - Secret comparison uses SHA-256 + timingSafeEqual.
 *   - Webhook retries with the same provider + externalId are idempotent.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type {
  LeadIntegrationsConfigDto,
  LeadWebhookActivityDto,
  LeadWebhookIngestResultDto,
  LeadWebhookProvider,
} from '@ims/shared';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db';
import { first } from '../../db/query';
import { auditLogs, INSTITUTE_SETTINGS_ID, instituteSettings, leads } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { getSettings, loadSettings } from '../../services/settings';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { recordWebsiteLead } from '../leads/leads.service';
import { notifyPermission, safely } from '../notifications/notifications.service';
import {
  buildGoogleAppsScriptCode,
  buildIndeedAppsScriptCode,
  buildJustdialAppsScriptCode,
  parseGenericLeadPayload,
  parseIndeedPayload,
  parseJustdialPayload,
} from './leadWebhookParsers';

function sameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

function webhookContext(provider: LeadWebhookProvider, meta: { ip?: string; userAgent?: string } = {}): RequestContext {
  const label = provider === 'justdial' ? 'Justdial Webhook' : provider === 'indeed' ? 'Indeed Webhook' : 'Lead Webhook';
  return { actorId: '', actorName: label, permissions: [], isOwner: false, ip: meta.ip, userAgent: meta.userAgent };
}

/** Ensures a webhook secret exists in `institute_settings` and returns it. */
export async function ensureLeadWebhookSecret(): Promise<string> {
  const settings = await loadSettings();
  if (settings.leadWebhookSecret?.trim()) return settings.leadWebhookSecret.trim();

  const generated = randomBytes(24).toString('base64url');
  await db
    .update(instituteSettings)
    .set({ leadWebhookSecret: generated })
    .where(eq(instituteSettings.id, INSTITUTE_SETTINGS_ID));
  await loadSettings();
  return generated;
}

export async function rotateLeadWebhookSecret(ctx: RequestContext): Promise<string> {
  const next = randomBytes(24).toString('base64url');
  await db.transaction(async (tx) => {
    await tx
      .update(instituteSettings)
      .set({ leadWebhookSecret: next, updatedById: ctx.actorId || null })
      .where(eq(instituteSettings.id, INSTITUTE_SETTINGS_ID));
    await recordAudit(tx, ctx, {
      action: 'update',
      entityType: 'settings',
      entityId: INSTITUTE_SETTINGS_ID,
      summary: 'Rotated Justdial & Indeed lead webhook secret',
    });
  });
  await loadSettings();
  return next;
}

export async function verifyLeadWebhookSecret(candidate: string | undefined): Promise<void> {
  const token = candidate?.trim();
  if (!token) throw ApiError.unauthorized('Missing webhook secret');

  let expected = getSettings().leadWebhookSecret?.trim() ?? '';
  if (!expected || !sameSecret(token, expected)) {
    // Re-read once in case another serverless instance generated or rotated the secret.
    const fresh = await loadSettings();
    expected = fresh.leadWebhookSecret?.trim() ?? '';
  }
  if (!expected || !sameSecret(token, expected)) {
    throw ApiError.unauthorized('Invalid webhook secret');
  }
}

export async function getLeadIntegrationsConfig(baseOrigin: string): Promise<LeadIntegrationsConfigDto> {
  const secret = await ensureLeadWebhookSecret();
  const origin = baseOrigin.replace(/\/+$/, '');
  const justdialWebhookUrl = `${origin}/api/v1/webhooks/justdial?secret=${encodeURIComponent(secret)}`;
  const indeedWebhookUrl = `${origin}/api/v1/webhooks/indeed`;
  const genericWebhookUrl = `${origin}/api/v1/webhooks/leads`;

  const logs = await db
    .select({
      id: auditLogs.id,
      entityId: auditLogs.entityId,
      summary: auditLogs.summary,
      after: auditLogs.after,
      occurredAt: auditLogs.occurredAt,
    })
    .from(auditLogs)
    .where(eq(auditLogs.entityType, 'lead_webhook'))
    .orderBy(desc(auditLogs.occurredAt))
    .limit(20);

  const recentActivity: LeadWebhookActivityDto[] = logs.map((row) => {
    const providerRaw = (row.after as Record<string, unknown> | null)?.provider;
    const provider: LeadWebhookProvider =
      providerRaw === 'justdial' || providerRaw === 'indeed' ? providerRaw : 'generic';
    return {
      id: row.id,
      provider,
      summary: row.summary,
      leadId: row.entityId,
      occurredAt: row.occurredAt.toISOString(),
    };
  });

  return {
    secret,
    justdialWebhookUrl,
    indeedWebhookUrl,
    genericWebhookUrl,
    appsScriptCode: buildGoogleAppsScriptCode({
      secret,
      justdialWebhookUrl: `${origin}/api/v1/webhooks/justdial`,
      indeedWebhookUrl,
    }),
    indeedAppsScriptCode: buildIndeedAppsScriptCode({
      secret,
      indeedWebhookUrl,
    }),
    justdialAppsScriptCode: buildJustdialAppsScriptCode({
      secret,
      justdialWebhookUrl: `${origin}/api/v1/webhooks/justdial`,
    }),
    recentActivity,
  };
}

export async function ingestWebhookLead(
  provider: LeadWebhookProvider,
  rawPayload: Record<string, unknown>,
  meta: { ip?: string; userAgent?: string } = {},
): Promise<LeadWebhookIngestResultDto> {
  try {
    getSettings();
  } catch {
    await loadSettings();
  }
  const parsed =
    provider === 'justdial'
      ? parseJustdialPayload(rawPayload)
      : provider === 'indeed'
        ? parseIndeedPayload(rawPayload)
        : parseGenericLeadPayload(rawPayload);

  if (!parsed.phoneNormalized && !parsed.email && !Object.keys(rawPayload).length) {
    throw ApiError.validation([{ path: 'payload', message: 'Empty webhook payload — send lead details or email content' }]);
  }

  if (parsed.skippedReason) {
    return {
      ok: true,
      provider,
      leadId: '',
      created: false,
      skipped: true,
      reason: parsed.skippedReason,
      sourceName: parsed.sourceName,
      name: parsed.name,
    };
  }

  const adReference = parsed.externalId ? `${provider}:${parsed.externalId}` : null;
  if (adReference) {
    const existingByRef = first(
      await db
        .select({ id: leads.id, name: leads.name })
        .from(leads)
        .where(eq(leads.adReference, adReference))
        .limit(1),
    );
    if (existingByRef) {
      return {
        ok: true,
        provider,
        leadId: existingByRef.id,
        created: false,
        sourceName: parsed.sourceName,
        name: existingByRef.name,
      };
    }
  }

  const ctx = webhookContext(provider, meta);
  const outcome = await db.transaction(async (tx) => {
    const res = await recordWebsiteLead(tx, ctx, {
      sourceName: parsed.sourceName,
      name: parsed.name,
      phone: parsed.phone,
      email: parsed.email,
      interest: parsed.interest,
      campaignName: parsed.campaignName,
      adReference,
      note: parsed.note,
      auditSummary: `Auto-captured ${parsed.sourceName} lead from ${parsed.name}`,
    });

    await recordAudit(tx, ctx, {
      action: 'create',
      entityType: 'lead_webhook',
      entityId: res.leadId,
      summary: `${res.created ? 'Captured' : 'Updated'} ${parsed.sourceName} lead: ${parsed.name}${parsed.interest ? ` (${parsed.interest})` : ''}`,
      after: { provider, sourceName: parsed.sourceName, externalId: parsed.externalId, created: res.created },
    });

    return res;
  });

  await safely(`${provider} lead notification`, () =>
    notifyPermission('leads:read', {
      type: 'website_enquiry',
      title: outcome.created ? `New ${parsed.sourceName} lead: ${parsed.name}` : `Updated ${parsed.sourceName} lead: ${parsed.name}`,
      body: parsed.interest ? `Interest / role: ${parsed.interest}` : `Captured via ${parsed.sourceName}`,
      link: `/leads?lead=${outcome.leadId}`,
      entityType: 'lead',
      entityId: outcome.leadId,
      dedupeKey: `webhook:${provider}:${outcome.leadId}:${outcome.created ? 'new' : 'upd'}`,
    }),
  );

  return {
    ok: true,
    provider,
    leadId: outcome.leadId,
    created: outcome.created,
    sourceName: parsed.sourceName,
    name: parsed.name,
  };
}
