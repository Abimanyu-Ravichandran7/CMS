/**
 * Requests and messages to the Super Admin.
 *
 * Anyone signed in can write to the Super Admin team (the owners); students
 * and candidates can open support requests only. Office staff and faculty
 * can also send messages, ask for a permission or a module, or make an
 * administrative request. Each request has a module, a status and a
 * conversation; every message records its sender, recipient and time.
 *
 * Only the owners see the inbox, reply as the Super Admin, and change a
 * request's status. Approving a permission request grants the access
 * through access.service (which checks and audits it), so an approval is
 * never just a label.
 *
 * Read markers are per person: a request is unread for someone when a
 * message arrived after they last opened it.
 */

import {
  DECIDABLE_REQUEST_TYPES,
  MODULE_LABELS,
  MODULES,
  PERMISSIONS,
  PORTAL_REQUEST_TYPES,
  REQUEST_STATUSES,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPES,
  REQUEST_TYPE_LABELS,
  RESOLVABLE_REQUEST_TYPES,
  hasPermission,
  moduleOf,
  permissionLabel,
  type Module,
  type Permission,
  type RequestStatus,
  type RequestType,
} from '@ims/shared';
import { and, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { z } from 'zod';
import { db } from '../../db';
import { requestMessages, requestReads, requests, users, type RequestRow } from '../../db/schema';
import { recordAudit } from '../../services/audit';
import { ApiError } from '../../utils/ApiError';
import type { RequestContext } from '../../utils/context';
import { containsText, pageWindow, paginated } from '../../utils/pagination';
import { enableModule, getAccess, grantPermission } from '../access/access.service';
import { notifyUsers, ownerIds, safely } from '../notifications/notifications.service';

const SUBJECT_MAX = 200;
const BODY_MAX = 5000;

const isPortal = (ctx: RequestContext) => ctx.accountType === 'student' || ctx.accountType === 'candidate';

/* ------------------------------------------------------------------ *
 * Shapes
 * ------------------------------------------------------------------ */

const requester = alias(users, 'requester');
const assignee = alias(users, 'assignee');

const summaryColumns = {
  request: requests,
  requesterName: requester.name,
  requesterEmail: requester.email,
  requesterAccountType: requester.accountType,
  assigneeName: assignee.name,
};

type SummaryRow = { request: RequestRow; requesterName: string; requesterEmail: string; requesterAccountType: string; assigneeName: string | null };

function toSummary(r: SummaryRow, lastReadAt: Date | null | undefined, preview?: { body: string; senderName: string } | null) {
  const q = r.request;
  return {
    id: q.id,
    type: q.type,
    module: q.module,
    subject: q.subject,
    status: q.status,
    requester: { id: q.requesterId, name: r.requesterName, email: r.requesterEmail, accountType: r.requesterAccountType },
    assignee: q.assigneeId ? { id: q.assigneeId, name: r.assigneeName } : null,
    requestedPermission: q.requestedPermission,
    requestedModule: q.requestedModule,
    decision: q.decision,
    decisionNote: q.decisionNote,
    decidedAt: q.decidedAt?.toISOString() ?? null,
    lastMessageAt: q.lastMessageAt.toISOString(),
    createdAt: q.createdAt.toISOString(),
    unread: !lastReadAt || lastReadAt < q.lastMessageAt,
    lastMessage: preview ? { body: preview.body.slice(0, 160), senderName: preview.senderName } : null,
  };
}

export type RequestSummary = ReturnType<typeof toSummary>;

async function readMarkers(userId: string, ids: string[]): Promise<Map<string, Date>> {
  if (!ids.length) return new Map();
  const rows = await db.select().from(requestReads).where(and(eq(requestReads.userId, userId), inArray(requestReads.requestId, ids))).all();
  return new Map(rows.map((r) => [r.requestId, r.lastReadAt]));
}

/** The newest message of each request, for the list preview. */
async function previews(ids: string[]): Promise<Map<string, { body: string; senderName: string }>> {
  if (!ids.length) return new Map();
  const rows = await db
    .select({ requestId: requestMessages.requestId, body: requestMessages.body, senderName: users.name, createdAt: requestMessages.createdAt })
    .from(requestMessages)
    .innerJoin(users, eq(users.id, requestMessages.senderId))
    .where(inArray(requestMessages.requestId, ids))
    .orderBy(desc(requestMessages.createdAt))
    .all();
  const out = new Map<string, { body: string; senderName: string }>();
  for (const r of rows) if (!out.has(r.requestId)) out.set(r.requestId, { body: r.body, senderName: r.senderName });
  return out;
}

async function summarise(rows: SummaryRow[], viewerId: string) {
  const ids = rows.map((r) => r.request.id);
  const [marks, last] = await Promise.all([readMarkers(viewerId, ids), previews(ids)]);
  return rows.map((r) => toSummary(r, marks.get(r.request.id), last.get(r.request.id)));
}

async function markRead(userId: string, requestId: string, at: Date) {
  await db
    .insert(requestReads)
    .values({ requestId, userId, lastReadAt: at })
    .onConflictDoUpdate({ target: [requestReads.requestId, requestReads.userId], set: { lastReadAt: at } })
    .run();
}

async function loadRequest(id: string): Promise<RequestRow> {
  const row = await db.select().from(requests).where(eq(requests.id, id)).get();
  if (!row) throw ApiError.notFound('Request');
  return row;
}

/** The requester and the owners may see a request; anyone else gets a 404 (nothing is revealed). */
async function visibleRequest(ctx: RequestContext, id: string): Promise<RequestRow> {
  const row = await loadRequest(id);
  if (!ctx.isOwner && row.requesterId !== ctx.actorId) throw ApiError.notFound('Request');
  return row;
}

/* ------------------------------------------------------------------ *
 * Notifications
 * ------------------------------------------------------------------ */

const inboxLink = (id: string) => `/console?tab=inbox&request=${id}`;
const myLink = (id: string) => `/requests?request=${id}`;

async function tellSuperAdmins(row: RequestRow, title: string, body: string, dedupeKey: string) {
  // Once a Super Admin has taken a request, its follow-ups go to them; before that, to every owner.
  const assigned = row.assigneeId ? (await ownerIds()).filter((id) => id === row.assigneeId) : [];
  const to = assigned.length ? assigned : await ownerIds();
  await notifyUsers(to, { type: 'request_received', title, body: body.slice(0, 300), link: inboxLink(row.id), entityType: 'request', entityId: row.id, dedupeKey });
}

async function tellRequester(row: RequestRow, title: string, body: string, dedupeKey: string, severity: 'info' | 'success' | 'warning' = 'info') {
  await notifyUsers([row.requesterId], { type: 'request_update', severity, title, body: body.slice(0, 300), link: myLink(row.id), entityType: 'request', entityId: row.id, dedupeKey });
}

/* ------------------------------------------------------------------ *
 * Creating
 * ------------------------------------------------------------------ */

const createSchema = z
  .object({
    type: z.enum(REQUEST_TYPES),
    module: z.enum(MODULES).optional(),
    subject: z.string().trim().min(3, 'Give the request a short subject').max(SUBJECT_MAX),
    body: z.string().trim().min(1, 'Write a message').max(BODY_MAX),
    requestedPermission: z.enum(PERMISSIONS).optional(),
    requestedModule: z.enum(MODULES).optional(),
  })
  .superRefine((v, c) => {
    if (v.type === 'permission' && !v.requestedPermission && !v.requestedModule) {
      c.addIssue({ code: 'custom', path: ['requestedPermission'], message: 'Choose the permission (or the module) you need' });
    }
    if (v.type === 'permission' && v.requestedPermission && v.requestedModule) {
      c.addIssue({ code: 'custom', path: ['requestedModule'], message: 'Ask for one permission or one module per request' });
    }
    if (v.type !== 'permission' && (v.requestedPermission || v.requestedModule)) {
      c.addIssue({ code: 'custom', path: ['type'], message: 'Only a permission request asks for access' });
    }
  });

export type CreateRequestInput = z.input<typeof createSchema>;

export async function createRequest(ctx: RequestContext, raw: unknown) {
  const input = createSchema.parse(raw ?? {});
  if (ctx.isOwner) throw ApiError.unprocessable('You are the Super Admin: requests come to you in the console inbox.', 'SUPER_ADMIN_SENDER');
  if (isPortal(ctx) && !PORTAL_REQUEST_TYPES.includes(input.type)) {
    throw ApiError.forbidden('From this account you can open a support request. For anything else, please contact the institute.');
  }

  // Students belong to the CRM, candidates to the Interview Portal; office staff choose.
  let module: Module = ctx.accountType === 'student' ? 'crm' : ctx.accountType === 'candidate' ? 'interview' : (input.module ?? 'crm');
  let requestedPermission: Permission | null = null;
  let requestedModule: Module | null = null;

  if (input.type === 'permission') {
    const access = await getAccess(ctx.actorId);
    if (input.requestedPermission) {
      if (hasPermission(access.effectivePermissions, input.requestedPermission)) {
        throw ApiError.unprocessable(`You already have ${permissionLabel(input.requestedPermission)}.`, 'ALREADY_HELD');
      }
      requestedPermission = input.requestedPermission;
      module = moduleOf(requestedPermission);
    } else if (input.requestedModule) {
      if (!access.disabledModules.includes(input.requestedModule)) {
        throw ApiError.unprocessable(`${MODULE_LABELS[input.requestedModule]} is already switched on for you. Ask for the permission you need instead.`, 'ALREADY_HELD');
      }
      requestedModule = input.requestedModule;
      module = requestedModule;
    }
  }

  const now = new Date();
  const row = await db.transaction(async (tx) => {
    const created = await tx
      .insert(requests)
      .values({ type: input.type, module, subject: input.subject, status: 'open', requesterId: ctx.actorId, requestedPermission, requestedModule, lastMessageAt: now })
      .returning()
      .get();
    await tx.insert(requestMessages).values({ requestId: created.id, senderId: ctx.actorId, recipientId: null, body: input.body, kind: 'message', createdAt: now }).run();
    await tx.insert(requestReads).values({ requestId: created.id, userId: ctx.actorId, lastReadAt: now }).run();
    return created;
  });

  await safely('request created', () =>
    tellSuperAdmins(row, `${REQUEST_TYPE_LABELS[row.type]} from ${ctx.actorName}: ${row.subject}`, input.body, `request:${row.id}:created`),
  );
  return await getRequest(ctx, row.id);
}

/* ------------------------------------------------------------------ *
 * Reading
 * ------------------------------------------------------------------ */

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum([...REQUEST_STATUSES, 'active']).optional(),
  type: z.enum(REQUEST_TYPES).optional(),
  module: z.enum(MODULES).optional(),
  search: z.string().trim().max(100).optional(),
  unread: z.enum(['true', 'false']).optional(),
});

/** Open or in progress: what still needs the Super Admin. */
const ACTIVE: RequestStatus[] = ['open', 'in_progress'];

function filters(q: z.output<typeof listSchema>): SQL[] {
  const where: SQL[] = [];
  if (q.status === 'active') where.push(inArray(requests.status, ACTIVE));
  else if (q.status) where.push(eq(requests.status, q.status));
  if (q.type) where.push(eq(requests.type, q.type));
  if (q.module) where.push(eq(requests.module, q.module));
  if (q.search) where.push(sql`(${containsText(requests.subject, q.search)} or ${containsText(requester.name, q.search)} or ${containsText(requester.email, q.search)})`);
  return where;
}

async function list(viewerId: string, where: SQL[], q: z.output<typeof listSchema>) {
  const conditions = [...where];
  // Unread for this viewer: no marker, or a message after it.
  const unreadSql = sql`not exists (select 1 from ${requestReads} where ${requestReads.requestId} = ${requests.id} and ${requestReads.userId} = ${viewerId} and ${requestReads.lastReadAt} >= ${requests.lastMessageAt})`;
  if (q.unread === 'true') conditions.push(unreadSql);
  const base = and(...conditions);
  const total = (await db.select({ n: count() }).from(requests).innerJoin(requester, eq(requester.id, requests.requesterId)).where(base).get())?.n ?? 0;
  const { limit, offset } = pageWindow(q.page, q.limit);
  const rows = await db
    .select(summaryColumns)
    .from(requests)
    .innerJoin(requester, eq(requester.id, requests.requesterId))
    .leftJoin(assignee, eq(assignee.id, requests.assigneeId))
    .where(base)
    .orderBy(desc(requests.lastMessageAt))
    .limit(limit)
    .offset(offset)
    .all();
  const unreadTotal = (await db.select({ n: count() }).from(requests).innerJoin(requester, eq(requester.id, requests.requesterId)).where(and(...where, unreadSql)).get())?.n ?? 0;
  return { ...paginated(await summarise(rows, viewerId), total, q.page, q.limit), unread: unreadTotal };
}

/** The signed-in person's own requests. */
export async function listMine(ctx: RequestContext, raw: unknown) {
  const q = listSchema.parse(raw ?? {});
  return await list(ctx.actorId, [eq(requests.requesterId, ctx.actorId), ...filters(q)], q);
}

/** Every request (the Super Admin's inbox). */
export async function listInbox(ctx: RequestContext, raw: unknown) {
  const q = listSchema.parse(raw ?? {});
  return await list(ctx.actorId, filters(q), q);
}

/** One request with its whole conversation. Opening it does not mark it read (the page does that explicitly). */
export async function getRequest(ctx: RequestContext, id: string) {
  await visibleRequest(ctx, id);
  const row = await db
    .select(summaryColumns)
    .from(requests)
    .innerJoin(requester, eq(requester.id, requests.requesterId))
    .leftJoin(assignee, eq(assignee.id, requests.assigneeId))
    .where(eq(requests.id, id))
    .get();
  if (!row) throw ApiError.notFound('Request');
  const sender = alias(users, 'sender');
  const messages = await db
    .select({ message: requestMessages, senderName: sender.name, senderRole: sender.role })
    .from(requestMessages)
    .innerJoin(sender, eq(sender.id, requestMessages.senderId))
    .where(eq(requestMessages.requestId, id))
    .orderBy(requestMessages.createdAt)
    .all();
  const [summary] = await summarise([row], ctx.actorId);
  return {
    ...summary!,
    messages: messages.map((m) => ({
      id: m.message.id,
      kind: m.message.kind,
      body: m.message.body,
      senderId: m.message.senderId,
      senderName: m.senderName,
      /** Written by the Super Admin team (an owner). */
      fromSuperAdmin: m.senderRole === 'owner',
      recipientId: m.message.recipientId,
      createdAt: m.message.createdAt.toISOString(),
    })),
  };
}

export type RequestDetail = Awaited<ReturnType<typeof getRequest>>;

export async function setRead(ctx: RequestContext, id: string, read: boolean) {
  await visibleRequest(ctx, id);
  if (read) await markRead(ctx.actorId, id, new Date());
  else await db.delete(requestReads).where(and(eq(requestReads.requestId, id), eq(requestReads.userId, ctx.actorId))).run();
  return { id, unread: !read };
}

/** For the menu badge: requests with something new for this person. */
export async function unreadCount(ctx: RequestContext): Promise<number> {
  const scope = ctx.isOwner ? sql`1 = 1` : eq(requests.requesterId, ctx.actorId);
  const row = await db
    .select({ n: count() })
    .from(requests)
    .where(
      and(
        scope,
        sql`not exists (select 1 from ${requestReads} where ${requestReads.requestId} = ${requests.id} and ${requestReads.userId} = ${ctx.actorId} and ${requestReads.lastReadAt} >= ${requests.lastMessageAt})`,
      ),
    )
    .get();
  return row?.n ?? 0;
}

/* ------------------------------------------------------------------ *
 * Replying
 * ------------------------------------------------------------------ */

const replySchema = z.object({ body: z.string().trim().min(1, 'Write a message').max(BODY_MAX) });

export async function reply(ctx: RequestContext, id: string, raw: unknown) {
  const { body } = replySchema.parse(raw ?? {});
  const row = await visibleRequest(ctx, id);
  if (row.status === 'closed') throw ApiError.unprocessable('This request is closed. Open a new request if you need more help.', 'REQUEST_CLOSED');

  const asSuperAdmin = ctx.isOwner && row.requesterId !== ctx.actorId;
  const now = new Date();
  const message = await db.transaction(async (tx) => {
    const m = await tx
      .insert(requestMessages)
      .values({ requestId: id, senderId: ctx.actorId, recipientId: asSuperAdmin ? row.requesterId : row.assigneeId, body, kind: 'message', createdAt: now })
      .returning()
      .get();
    await tx
      .update(requests)
      .set({
        lastMessageAt: now,
        updatedAt: now,
        // The first Super Admin to answer takes the request; an open one is now in progress.
        ...(asSuperAdmin && !row.assigneeId ? { assigneeId: ctx.actorId } : {}),
        ...(asSuperAdmin && row.status === 'open' ? { status: 'in_progress' as const } : {}),
      })
      .where(eq(requests.id, id))
      .run();
    await tx
      .insert(requestReads)
      .values({ requestId: id, userId: ctx.actorId, lastReadAt: now })
      .onConflictDoUpdate({ target: [requestReads.requestId, requestReads.userId], set: { lastReadAt: now } })
      .run();
    return m;
  });

  const updated = await loadRequest(id);
  await safely('request reply', () =>
    asSuperAdmin
      ? tellRequester(updated, `Reply from the Super Admin: ${row.subject}`, body, `request-message:${message.id}`)
      : tellSuperAdmins(updated, `${ctx.actorName} replied: ${row.subject}`, body, `request-message:${message.id}`),
  );
  return await getRequest(ctx, id);
}

/* ------------------------------------------------------------------ *
 * Status: in progress, approved / rejected / resolved, closed, reopened
 * ------------------------------------------------------------------ */

const statusSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  note: z.string().trim().max(2000).optional(),
});

/** Which statuses a request can move to from each status (owners). */
const NEXT: Record<RequestStatus, RequestStatus[]> = {
  open: ['in_progress', 'approved', 'rejected', 'resolved', 'closed'],
  in_progress: ['open', 'approved', 'rejected', 'resolved', 'closed'],
  approved: ['closed'],
  rejected: ['closed'],
  resolved: ['open', 'closed'],
  closed: ['open'],
};

export async function changeStatus(ctx: RequestContext, id: string, raw: unknown) {
  const input = statusSchema.parse(raw ?? {});
  const row = await visibleRequest(ctx, id);
  const asRequester = row.requesterId === ctx.actorId && !ctx.isOwner;
  const note = input.note?.trim() || null;

  if (asRequester) {
    // The requester can withdraw (close) their own request; everything else is the Super Admin's.
    if (input.status !== 'closed') throw ApiError.forbidden('Only the Super Admin can change the status of a request. You can close your own request.');
    if (row.status === 'closed') throw ApiError.unprocessable('This request is already closed.', 'INVALID_STATUS');
  } else {
    if (!ctx.isOwner) throw ApiError.forbidden();
    if (input.status === row.status) throw ApiError.unprocessable(`The request is already ${REQUEST_STATUS_LABELS[row.status].toLowerCase()}.`, 'INVALID_STATUS');
    if (!NEXT[row.status].includes(input.status)) {
      throw ApiError.unprocessable(`A request that is ${REQUEST_STATUS_LABELS[row.status].toLowerCase()} cannot become ${REQUEST_STATUS_LABELS[input.status].toLowerCase()}.`, 'INVALID_STATUS');
    }
    if ((input.status === 'approved' || input.status === 'rejected') && !DECIDABLE_REQUEST_TYPES.includes(row.type)) {
      throw ApiError.unprocessable(`A ${REQUEST_TYPE_LABELS[row.type].toLowerCase()} is resolved, not approved or rejected.`, 'INVALID_STATUS');
    }
    if (input.status === 'resolved' && !RESOLVABLE_REQUEST_TYPES.includes(row.type)) {
      throw ApiError.unprocessable('A permission request is approved or rejected.', 'INVALID_STATUS');
    }
    if (input.status === 'open' && row.decision) throw ApiError.unprocessable('A decided request cannot be reopened. Ask the person to open a new request.', 'INVALID_STATUS');
    if (input.status === 'rejected' && (!note || note.length < 3)) {
      throw ApiError.validation([{ path: 'note', message: 'Give the reason for the rejection' }]);
    }
  }

  // An approved permission request grants the access first (checked and audited by access.service).
  let granted = '';
  if (input.status === 'approved' && row.type === 'permission') {
    if (row.requestedPermission) {
      await grantPermission(ctx, row.requesterId, row.requestedPermission as Permission);
      granted = permissionLabel(row.requestedPermission);
    } else if (row.requestedModule) {
      await enableModule(ctx, row.requesterId, row.requestedModule);
      granted = `the ${MODULE_LABELS[row.requestedModule]} module`;
    }
  }

  const now = new Date();
  const decided = input.status === 'approved' || input.status === 'rejected';
  const text =
    input.status === 'approved'
      ? `Approved${granted ? `: ${granted} is now part of your access` : ''}.${note ? ` ${note}` : ''}`
      : input.status === 'rejected'
        ? `Rejected: ${note}`
        : `${asRequester ? 'Closed by the requester' : `Marked ${REQUEST_STATUS_LABELS[input.status].toLowerCase()}`}.${note ? ` ${note}` : ''}`;

  await db.transaction(async (tx) => {
    await tx
      .update(requests)
      .set({
        status: input.status,
        updatedAt: now,
        lastMessageAt: now,
        ...(!asRequester && !row.assigneeId ? { assigneeId: ctx.actorId } : {}),
        ...(decided ? { decision: input.status as 'approved' | 'rejected', decisionNote: note, decidedById: ctx.actorId, decidedAt: now } : {}),
      })
      .where(eq(requests.id, id))
      .run();
    await tx
      .insert(requestMessages)
      .values({ requestId: id, senderId: ctx.actorId, recipientId: asRequester ? row.assigneeId : row.requesterId, body: text, kind: 'status', createdAt: now })
      .run();
    await tx
      .insert(requestReads)
      .values({ requestId: id, userId: ctx.actorId, lastReadAt: now })
      .onConflictDoUpdate({ target: [requestReads.requestId, requestReads.userId], set: { lastReadAt: now } })
      .run();
    if (decided || input.status === 'resolved' || input.status === 'closed' || input.status === 'open') {
      await recordAudit(tx, ctx, {
        action: input.status === 'approved' ? 'approve' : input.status === 'rejected' ? 'reject' : 'status_change',
        entityType: 'request',
        entityId: id,
        summary: `${REQUEST_TYPE_LABELS[row.type]} "${row.subject}": ${REQUEST_STATUS_LABELS[row.status]} -> ${REQUEST_STATUS_LABELS[input.status]}`,
        before: { status: row.status },
        after: { status: input.status, note, granted: granted || undefined },
      });
    }
  });

  const updated = await loadRequest(id);
  await safely('request status', () =>
    asRequester
      ? row.assigneeId
        ? tellSuperAdmins(updated, `${ctx.actorName} closed: ${row.subject}`, text, `request:${id}:status:${now.getTime()}`)
        : Promise.resolve()
      : tellRequester(
          updated,
          `Your request was ${REQUEST_STATUS_LABELS[input.status].toLowerCase()}: ${row.subject}`,
          text,
          `request:${id}:status:${now.getTime()}`,
          input.status === 'approved' || input.status === 'resolved' ? 'success' : input.status === 'rejected' ? 'warning' : 'info',
        ),
  );
  return await getRequest(ctx, id);
}

/** Open requests and unread ones, for the console overview. */
export async function inboxCounts(ctx: RequestContext) {
  const active = (await db.select({ n: count() }).from(requests).where(inArray(requests.status, ACTIVE)).get())?.n ?? 0;
  return { active, unread: await unreadCount(ctx) };
}

export type { RequestType };
