/**
 * Enquiries: capture, pipeline movement, follow-ups, assignment, timeline.
 *
 * Rules enforced here:
 *   - 'converted' is reached only by registering an admission (admissions
 *     service), never by dragging a card, and it is terminal.
 *   - Once converted, a lead's source is frozen: past admissions must never
 *     be silently re-attributed to a different campaign.
 *   - Every status, assignment and follow-up change writes a timeline entry.
 */

import {
  LEAD_STATUSES,
  normalisePhone,
  type LeadActivityDto,
  type LeadBoardColumn,
  type LeadDetail,
  type LeadDto,
  bulkAssignSchema,
  leadActivitySchema,
  leadListQuerySchema,
  leadSchema,
  leadStatusChangeSchema,
} from '@ims/shared';
import { and, asc, count, desc, eq, gt, inArray, isNull, lt, notInArray, or, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import { alias } from '../../db/dialect';
import type { z } from 'zod';
import { db } from '../../db';
import { admissions, courses, leadActivities, leadSources, leads, users, type Lead } from '../../db/schema';
import type { DbLike } from '../../db/types';
import { diff, recordAudit } from '../../services/audit';
import { instituteToday } from '../../services/clock';
import { nextCode } from '../../services/sequences';
import { getSettings } from '../../services/settings';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText, pageWindow, paginated } from '../../utils/pagination';
import { first, one } from '../../db/query';

const counsellor = alias(users, 'counsellor');
const actor = alias(users, 'actor');

const CLOSED_STATUSES = ['converted', 'not_interested', 'lost', 'unreachable'] as const;

const leadSelect = {
  lead: leads,
  sourceName: leadSources.name,
  courseName: courses.name,
  counsellorName: counsellor.name,
};

type LeadRow = { lead: Lead; sourceName: string | null; courseName: string | null; counsellorName: string | null };

function toDto(row: LeadRow): LeadDto {
  const l = row.lead;
  return {
    id: l.id,
    leadCode: l.leadCode,
    name: l.name,
    phone: l.phone,
    email: l.email,
    enquiryDate: l.enquiryDate,
    leadSourceId: l.leadSourceId,
    sourceName: row.sourceName ?? '—',
    campaignName: l.campaignName,
    adReference: l.adReference,
    utmSource: l.utmSource,
    utmMedium: l.utmMedium,
    utmCampaign: l.utmCampaign,
    utmTerm: l.utmTerm,
    utmContent: l.utmContent,
    interestedCourseId: l.interestedCourseId,
    courseName: row.courseName,
    counsellorId: l.counsellorId,
    counsellorName: row.counsellorName,
    followUpDate: l.followUpDate,
    yearOfPassing: l.yearOfPassing,
    batchTiming: l.batchTiming,
    priority: l.priority,
    status: l.status,
    lostReason: l.lostReason,
    notes: l.notes,
    convertedOn: l.convertedOn,
    studentId: l.studentId,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

function baseQuery(database: DbLike = db) {
  return database
    .select(leadSelect)
    .from(leads)
    .leftJoin(leadSources, eq(leadSources.id, leads.leadSourceId))
    .leftJoin(courses, eq(courses.id, leads.interestedCourseId))
    .leftJoin(counsellor, eq(counsellor.id, leads.counsellorId));
}

export async function getLeadRow(id: string, database: DbLike = db): Promise<Lead> {
  const lead = first(await database.select().from(leads).where(eq(leads.id, id)));
  if (!lead) throw ApiError.notFound('Lead');
  return lead;
}

async function assertReferences(input: { leadSourceId?: string; interestedCourseId?: string; counsellorId?: string }): Promise<void> {
  if (input.leadSourceId && !first(await db.select({ id: leadSources.id }).from(leadSources).where(eq(leadSources.id, input.leadSourceId)))) {
    throw ApiError.validation([{ path: 'leadSourceId', message: 'Choose a valid lead source' }]);
  }
  if (input.interestedCourseId && !first(await db.select({ id: courses.id }).from(courses).where(eq(courses.id, input.interestedCourseId)))) {
    throw ApiError.validation([{ path: 'interestedCourseId', message: 'Choose a valid course' }]);
  }
  if (input.counsellorId && !first(await db.select({ id: users.id }).from(users).where(and(eq(users.id, input.counsellorId), eq(users.isActive, true))))) {
    throw ApiError.validation([{ path: 'counsellorId', message: 'Choose an active staff member' }]);
  }
}

async function logActivity(
  database: DbLike,
  ctx: RequestContext,
  leadId: string,
  entry: { type: LeadActivityDto['type']; note?: string | null; fromStatus?: string; toStatus?: string; metadata?: Record<string, unknown> },
): Promise<void> {
  await database
    .insert(leadActivities)
    .values({
      leadId,
      type: entry.type as typeof leadActivities.$inferInsert.type,
      note: entry.note ?? null,
      fromStatus: entry.fromStatus ?? null,
      toStatus: entry.toStatus ?? null,
      metadata: entry.metadata ?? null,
      actorId: ctx.actorId || null,
    })
    ;
}

/* ------------------------------------------------------------------ *
 * Queries
 * ------------------------------------------------------------------ */

type ListQuery = z.output<typeof leadListQuerySchema>;

function filters(query: ListQuery, includeStatus = true): SQL[] {
  const conditions: SQL[] = [];
  if (query.q) {
    const digits = query.q.replace(/\D/g, '');
    const text = [
      containsText(leads.name, query.q),
      containsText(leads.email, query.q),
      containsText(leads.leadCode, query.q),
      containsText(leads.batchTiming, query.q),
    ];
    if (digits.length >= 4) {
      text.push(containsText(leads.phoneNormalized, digits));
      text.push(containsText(sql`cast(${leads.yearOfPassing} as text)`, digits));
    }
    conditions.push(or(...text)!);
  }
  if (includeStatus && query.status?.length) conditions.push(inArray(leads.status, query.status));
  if (query.sourceId) conditions.push(eq(leads.leadSourceId, query.sourceId));
  if (query.sourceGroup === 'justdial_indeed') {
    conditions.push(
      inArray(
        leads.leadSourceId,
        db
          .select({ id: leadSources.id })
          .from(leadSources)
          .where(inArray(sql`lower(${leadSources.name})`, ['justdial', 'indeed'])),
      ),
    );
  }
  if (query.courseId) conditions.push(eq(leads.interestedCourseId, query.courseId));
  if (query.counsellorId === 'unassigned') conditions.push(isNull(leads.counsellorId));
  else if (query.counsellorId) conditions.push(eq(leads.counsellorId, query.counsellorId));
  if (query.priority) conditions.push(eq(leads.priority, query.priority));
  if (query.yearOfPassing) conditions.push(eq(leads.yearOfPassing, query.yearOfPassing));
  if (query.batchTiming) conditions.push(eq(leads.batchTiming, query.batchTiming));
  if (query.from) conditions.push(sql`${leads.enquiryDate} >= ${query.from}`);
  if (query.to) conditions.push(sql`${leads.enquiryDate} <= ${query.to}`);
  if (query.followUpFrom) conditions.push(sql`${leads.followUpDate} >= ${query.followUpFrom}`);
  if (query.followUpTo) conditions.push(sql`${leads.followUpDate} <= ${query.followUpTo}`);
  if (query.followUp) {
    const today = instituteToday();
    const open = notInArray(leads.status, [...CLOSED_STATUSES]);
    if (query.followUp === 'overdue') conditions.push(and(lt(leads.followUpDate, today), open)!);
    if (query.followUp === 'today') conditions.push(and(eq(leads.followUpDate, today), open)!);
    if (query.followUp === 'upcoming') conditions.push(and(gt(leads.followUpDate, today), open)!);
    if (query.followUp === 'none') conditions.push(and(isNull(leads.followUpDate), open)!);
  }
  return conditions;
}

const SORTS: Record<string, SQLWrapper> = {
  enquiryDate: leads.enquiryDate,
  name: leads.name,
  followUpDate: leads.followUpDate,
  createdAt: leads.createdAt,
  updatedAt: leads.updatedAt,
  status: leads.status,
  priority: sql`case ${leads.priority} when 'high' then 3 when 'medium' then 2 else 1 end`,
};

export async function listLeads(query: ListQuery) {
  const where = and(...filters(query));
  const total = (first(await db.select({ n: count() }).from(leads).where(where)))?.n ?? 0;
  const sortColumn = SORTS[query.sort ?? 'enquiryDate'] ?? leads.enquiryDate;
  const { limit, offset } = pageWindow(query.page, query.limit);
  const rows = await baseQuery()
    .where(where)
    .orderBy(query.order === 'asc' ? asc(sortColumn) : desc(sortColumn), desc(leads.id))
    .limit(limit)
    .offset(offset)
    ;
  return paginated(rows.map(toDto), total, query.page, query.limit);
}

/** Every lead matching the list filters, for export. Capped so one request cannot stall the server. */
export async function leadsForExport(query: ListQuery, cap = 10_000): Promise<{ rows: LeadDto[]; total: number }> {
  const where = and(...filters(query));
  const total = (first(await db.select({ n: count() }).from(leads).where(where)))?.n ?? 0;
  const sortColumn = SORTS[query.sort ?? 'enquiryDate'] ?? leads.enquiryDate;
  const rows = await baseQuery()
    .where(where)
    .orderBy(query.order === 'asc' ? asc(sortColumn) : desc(sortColumn), desc(leads.id))
    .limit(cap)
    ;
  return { rows: rows.map(toDto), total };
}

/** Kanban: every status with its total and the most recently touched cards. */
export async function leadBoard(query: ListQuery, perColumn = 50): Promise<LeadBoardColumn[]> {
  const base = filters(query, false);
  return (await Promise.all(LEAD_STATUSES.map(async (status) => {
    const where = and(...base, eq(leads.status, status));
    const total = (first(await db.select({ n: count() }).from(leads).where(where)))?.n ?? 0;
    const rows = await baseQuery().where(where).orderBy(desc(leads.updatedAt)).limit(perColumn);
    return { status, total, leads: rows.map(toDto) };
  })));
}

/** Leads by id (e.g. those linked to one student), newest enquiry first. */
export async function leadsByIds(ids: string[]): Promise<LeadDto[]> {
  if (ids.length === 0) return [];
  return (await baseQuery().where(inArray(leads.id, ids)).orderBy(desc(leads.enquiryDate))).map(toDto);
}

export async function getLead(id: string): Promise<LeadDetail> {
  const row = first(await baseQuery().where(eq(leads.id, id)));
  if (!row) throw ApiError.notFound('Lead');
  const activities = await db
    .select({ activity: leadActivities, actorName: actor.name })
    .from(leadActivities)
    .leftJoin(actor, eq(actor.id, leadActivities.actorId))
    .where(eq(leadActivities.leadId, id))
    .orderBy(desc(leadActivities.occurredAt), desc(leadActivities.id))
    ;
  const admission = first(await db.select({ id: admissions.id }).from(admissions).where(eq(admissions.leadId, id)));
  return {
    ...toDto(row),
    admissionId: admission?.id ?? null,
    activities: activities.map(({ activity, actorName }) => ({
      id: activity.id,
      type: activity.type,
      fromStatus: activity.fromStatus,
      toStatus: activity.toStatus,
      note: activity.note,
      actorName,
      occurredAt: activity.occurredAt.toISOString(),
    })),
  };
}

/* ------------------------------------------------------------------ *
 * Commands
 * ------------------------------------------------------------------ */

type LeadInput = z.output<typeof leadSchema>;

function columnsFrom(input: LeadInput) {
  return {
    name: input.name,
    phone: input.phone,
    phoneNormalized: normalisePhone(input.phone),
    email: input.email ?? null,
    enquiryDate: input.enquiryDate,
    leadSourceId: input.leadSourceId,
    campaignName: input.campaignName ?? null,
    adReference: input.adReference ?? null,
    utmSource: input.utmSource ?? null,
    utmMedium: input.utmMedium ?? null,
    utmCampaign: input.utmCampaign ?? null,
    utmTerm: input.utmTerm ?? null,
    utmContent: input.utmContent ?? null,
    interestedCourseId: input.interestedCourseId ?? null,
    counsellorId: input.counsellorId ?? null,
    followUpDate: input.followUpDate ?? null,
    yearOfPassing: input.yearOfPassing ?? null,
    batchTiming: input.batchTiming ?? null,
    priority: input.priority,
    notes: input.notes ?? null,
  };
}

export async function createLead(ctx: RequestContext, raw: unknown): Promise<LeadDetail> {
  const input = leadSchema.parse(raw);
  await assertReferences(input);
  const id = await db.transaction(async (tx) => {
    const lead = one(await tx
      .insert(leads)
      .values({ ...columnsFrom(input), leadCode: await nextCode(tx, getSettings().leadCodePrefix, input.enquiryDate), createdById: ctx.actorId })
      .returning()
      );
    if (lead.counsellorId) await logActivity(tx, ctx, lead.id, { type: 'assignment', metadata: { counsellorId: lead.counsellorId } });
    if (lead.followUpDate) await logActivity(tx, ctx, lead.id, { type: 'follow_up_set', note: `Follow-up on ${lead.followUpDate}` });
    await recordAudit(tx, ctx, { action: 'create', entityType: 'lead', entityId: lead.id, summary: `Recorded enquiry ${lead.leadCode} from ${lead.name}`, after: lead });
    return lead.id;
  });
  return await getLead(id);
}

export async function updateLead(ctx: RequestContext, id: string, raw: unknown): Promise<LeadDetail> {
  const input = leadSchema.parse(raw);
  const existing = await getLeadRow(id);
  if (existing.status === 'converted' && input.leadSourceId !== existing.leadSourceId) {
    throw ApiError.conflict('The source of a converted lead cannot change: its admission is attributed to it.');
  }
  await assertReferences(input);

  await db.transaction(async (tx) => {
    const updated = one(await tx.update(leads).set(columnsFrom(input)).where(eq(leads.id, id)).returning());
    if (updated.counsellorId !== existing.counsellorId) {
      await logActivity(tx, ctx, id, { type: 'assignment', metadata: { from: existing.counsellorId, to: updated.counsellorId } });
    }
    if (updated.followUpDate !== existing.followUpDate && updated.followUpDate) {
      await logActivity(tx, ctx, id, { type: 'follow_up_set', note: `Follow-up on ${updated.followUpDate}` });
    }
    await recordAudit(tx, ctx, {
      action: 'update',
      entityType: 'lead',
      entityId: id,
      summary: `Updated enquiry ${existing.leadCode}`,
      ...diff(existing as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>),
    });
  });
  return await getLead(id);
}

export async function changeLeadStatus(ctx: RequestContext, id: string, raw: unknown): Promise<LeadDetail> {
  const input = leadStatusChangeSchema.parse(raw);
  const existing = await getLeadRow(id);
  if (existing.status === 'converted') {
    throw ApiError.conflict('This lead has been converted to an admission; its status is final.');
  }
  if (existing.status === input.status && !input.followUpDate) return await getLead(id);

  await db.transaction(async (tx) => {
    await tx.update(leads)
      .set({
        status: input.status as Lead['status'],
        lostReason: ['lost', 'not_interested'].includes(input.status) ? (input.lostReason ?? null) : null,
        ...(input.followUpDate !== undefined && { followUpDate: input.followUpDate }),
      })
      .where(eq(leads.id, id))
      ;
    if (existing.status !== input.status) {
      await logActivity(tx, ctx, id, { type: 'status_change', fromStatus: existing.status, toStatus: input.status, note: input.note ?? input.lostReason ?? null });
    }
    if (input.followUpDate) await logActivity(tx, ctx, id, { type: 'follow_up_set', note: `Follow-up on ${input.followUpDate}` });
    await recordAudit(tx, ctx, {
      action: 'status_change',
      entityType: 'lead',
      entityId: id,
      summary: `Moved ${existing.leadCode} from ${existing.status} to ${input.status}`,
      before: { status: existing.status },
      after: { status: input.status, lostReason: input.lostReason ?? null },
    });
  });
  return await getLead(id);
}

export async function addLeadActivity(ctx: RequestContext, id: string, raw: unknown): Promise<LeadDetail> {
  const input = leadActivitySchema.parse(raw);
  const existing = await getLeadRow(id);

  await db.transaction(async (tx) => {
    await logActivity(tx, ctx, id, { type: input.type, note: input.note });
    // Logging real contact moves a brand-new lead forward automatically.
    if (existing.status === 'new' && input.type !== 'note') {
      await tx.update(leads).set({ status: 'contacted' }).where(eq(leads.id, id));
      await logActivity(tx, ctx, id, { type: 'status_change', fromStatus: 'new', toStatus: 'contacted' });
    }
    if (input.followUpDate) {
      await tx.update(leads).set({ followUpDate: input.followUpDate }).where(eq(leads.id, id));
      await logActivity(tx, ctx, id, { type: 'follow_up_set', note: `Follow-up on ${input.followUpDate}` });
    } else {
      // Touching the lead counts as activity for "recently updated" ordering.
      await tx.update(leads).set({ updatedAt: new Date() }).where(eq(leads.id, id));
    }
  });
  return await getLead(id);
}

export async function assignLeads(ctx: RequestContext, raw: unknown): Promise<{ updated: number }> {
  const input = bulkAssignSchema.parse(raw);
  await assertReferences({ counsellorId: input.counsellorId });
  const targets = await db.select().from(leads).where(inArray(leads.id, input.leadIds));
  if (targets.length !== input.leadIds.length) throw ApiError.notFound('One or more leads');

  await db.transaction(async (tx) => {
    for (const lead of targets) {
      if (lead.counsellorId === input.counsellorId) continue;
      await tx.update(leads).set({ counsellorId: input.counsellorId }).where(eq(leads.id, lead.id));
      await logActivity(tx, ctx, lead.id, { type: 'assignment', metadata: { from: lead.counsellorId, to: input.counsellorId } });
    }
    await recordAudit(tx, ctx, {
      action: 'update',
      entityType: 'lead',
      summary: `Assigned ${targets.length} lead(s) to a counsellor`,
      after: { leadIds: input.leadIds, counsellorId: input.counsellorId },
    });
  });
  return { updated: targets.length };
}

/** Called by the admissions service inside its transaction. */
export async function markLeadConverted(tx: DbLike, ctx: RequestContext, lead: Lead, studentId: string, admissionDate: string, admissionNumber: string): Promise<void> {
  await tx.update(leads)
    .set({ status: 'converted', convertedOn: admissionDate, studentId, lostReason: null })
    .where(eq(leads.id, lead.id))
    ;
  await logActivity(tx, ctx, lead.id, {
    type: 'conversion',
    fromStatus: lead.status,
    toStatus: 'converted',
    note: `Admission ${admissionNumber} registered`,
  });
}

/* ------------------------------------------------------------------ *
 * Website intake
 * ------------------------------------------------------------------ */

export interface WebsiteLeadInput {
  /** The lead source to record it under (created if the institute has none by that name). */
  sourceName: string;
  name: string;
  /** Validated phone string or descriptive fallback for email-only webhooks. */
  phone: string;
  email: string | null;
  /** The course or service the visitor/applicant picked, matched to a course by name. */
  interest: string | null;
  /** Optional campaign / role tag stored on new leads. */
  campaignName?: string | null;
  /** Optional external reference (e.g. Justdial leadid or Indeed message id). */
  adReference?: string | null;
  /** What the visitor wrote, kept on the lead. */
  note: string;
  /** Optional custom audit summary override. */
  auditSummary?: string;
}

async function resolveCourseIdByInterest(tx: DbLike, rawInterest: string | null): Promise<string | null> {
  const interest = rawInterest?.trim().toLowerCase();
  if (!interest) return null;
  const activeCourses = await tx.select({ id: courses.id, name: courses.name, code: courses.code }).from(courses).where(eq(courses.isActive, true));
  const exact = activeCourses.find((c) => c.name.toLowerCase() === interest || c.code.toLowerCase() === interest);
  if (exact) return exact.id;
  const contained = activeCourses.find((c) => {
    const cname = c.name.toLowerCase();
    return cname.length >= 4 && (interest.includes(cname) || cname.includes(interest));
  });
  return contained?.id ?? null;
}

/**
 * A website or webhook enquiry becomes a lead. If an open lead already exists
 * for the same phone (7+ digits) or email, the enquiry is appended to its
 * timeline instead so a duplicate never splits ownership. Runs in the caller's
 * transaction.
 */
export async function recordWebsiteLead(tx: DbLike, ctx: RequestContext, input: WebsiteLeadInput): Promise<{ leadId: string; created: boolean }> {
  const rawNorm = normalisePhone(input.phone);
  const phoneNormalized = rawNorm.length >= 7 ? rawNorm : '';
  const normalizedEmail = input.email?.trim().toLowerCase() || null;

  const matchClauses: SQL[] = [];
  if (phoneNormalized) matchClauses.push(eq(leads.phoneNormalized, phoneNormalized));
  if (normalizedEmail) matchClauses.push(sql`lower(${leads.email}) = ${normalizedEmail}`);

  const open = matchClauses.length
    ? first(
        await tx
          .select({ id: leads.id })
          .from(leads)
          .where(and(matchClauses.length === 1 ? matchClauses[0] : or(...matchClauses), notInArray(leads.status, [...CLOSED_STATUSES])))
          .orderBy(desc(leads.createdAt))
          .limit(1),
      )
    : undefined;

  if (open) {
    await logActivity(tx, ctx, open.id, { type: 'note', note: input.note });
    await tx.update(leads).set({ updatedAt: new Date() }).where(eq(leads.id, open.id));
    return { leadId: open.id, created: false };
  }

  const sourceId = await leadSourceNamed(tx, input.sourceName);
  const interestedCourseId = await resolveCourseIdByInterest(tx, input.interest);
  const enquiryDate = instituteToday();
  const lead = one(
    await tx
      .insert(leads)
      .values({
        leadCode: await nextCode(tx, getSettings().leadCodePrefix, enquiryDate),
        name: input.name,
        phone: input.phone,
        phoneNormalized,
        email: normalizedEmail,
        enquiryDate,
        leadSourceId: sourceId,
        interestedCourseId,
        campaignName: input.campaignName ?? null,
        adReference: input.adReference ?? null,
        priority: 'medium',
        notes: input.note,
        createdById: ctx.actorId || null,
      })
      .returning(),
  );
  await recordAudit(tx, ctx, {
    action: 'create',
    entityType: 'lead',
    entityId: lead.id,
    summary: input.auditSummary ?? `Recorded website enquiry ${lead.leadCode} from ${lead.name}`,
    after: lead,
  });
  return { leadId: lead.id, created: true };
}

async function leadSourceNamed(tx: DbLike, name: string): Promise<string> {
  const existing = first(await tx.select({ id: leadSources.id }).from(leadSources).where(sql`lower(${leadSources.name}) = ${name.toLowerCase()}`));
  if (existing) return existing.id;
  const last = first(await tx.select({ max: sql<number>`coalesce(max(${leadSources.sortOrder}), 0)` }).from(leadSources));
  const created = one(await tx
    .insert(leadSources)
    .values({ name, sortOrder: (last?.max ?? 0) + 1 })
    .returning({ id: leadSources.id })
    );
  return created.id;
}
