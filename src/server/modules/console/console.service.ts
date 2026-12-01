/**
 * The Super Admin console's read side: an overview of the whole platform,
 * the login history, and each person's recent activity. Changing access
 * lives in access.service; accounts in users.service.
 */

import { and, count, desc, eq, gte, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../db';
import { auditLogs, loginEvents, roles, users } from '../../db/schema';
import { containsText } from '../../utils/pagination';
import { first } from '../../db/query';

function dayBounds(day: string | undefined, end: boolean): Date | null {
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T${end ? '23:59:59.999' : '00:00:00.000'}Z`) : null;
}

export async function overview() {
  const byType = await db
    .select({ accountType: users.accountType, active: users.isActive, n: count() })
    .from(users)
    .groupBy(users.accountType, users.isActive)
    ;
  const since = new Date(Date.now() - 86_400_000);
  const signIns = await db
    .select({ outcome: loginEvents.outcome, n: count() })
    .from(loginEvents)
    .where(gte(loginEvents.occurredAt, since))
    .groupBy(loginEvents.outcome)
    ;
  const roleCount = (first(await db.select({ n: count() }).from(roles)))?.n ?? 0;
  const recent = await db
    .select({ id: auditLogs.id, action: auditLogs.action, summary: auditLogs.summary, actorName: users.name, occurredAt: auditLogs.occurredAt })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .orderBy(desc(auditLogs.occurredAt))
    .limit(10)
    ;
  const accounts: Record<string, { active: number; inactive: number }> = {};
  for (const r of byType) {
    const slot = (accounts[r.accountType] ??= { active: 0, inactive: 0 });
    if (r.active) slot.active += r.n;
    else slot.inactive += r.n;
  }
  return {
    accounts,
    roles: roleCount,
    last24h: {
      successfulSignIns: signIns.find((s) => s.outcome === 'success')?.n ?? 0,
      failedSignIns: signIns.find((s) => s.outcome === 'failure')?.n ?? 0,
    },
    recentActivity: recent.map((r) => ({ ...r, occurredAt: r.occurredAt.toISOString() })),
  };
}

export interface LoginHistoryQuery {
  userId?: string;
  outcome?: string;
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export async function loginHistory(q: LoginHistoryQuery) {
  const where: (SQL | undefined)[] = [];
  if (q.userId) where.push(eq(loginEvents.userId, q.userId));
  if (q.outcome && ['success', 'failure', 'logout'].includes(q.outcome)) where.push(eq(loginEvents.outcome, q.outcome as 'success' | 'failure' | 'logout'));
  const term = q.search?.trim().slice(0, 100);
  // Sign-outs carry no typed email: match the account's own name and email too.
  if (term) where.push(sql`(${containsText(loginEvents.email, term)} or ${containsText(users.name, term)} or ${containsText(users.email, term)})`);
  const from = dayBounds(q.from, false);
  const to = dayBounds(q.to, true);
  if (from) where.push(gte(loginEvents.occurredAt, from));
  if (to) where.push(lte(loginEvents.occurredAt, to));
  const rows = await db
    .select({ event: loginEvents, userName: users.name, accountType: users.accountType })
    .from(loginEvents)
    .leftJoin(users, eq(users.id, loginEvents.userId))
    .where(and(...where))
    .orderBy(desc(loginEvents.occurredAt))
    .limit(Math.min(Math.max(q.limit ?? 200, 1), 1000))
    ;
  return rows.map((r) => ({
    id: r.event.id,
    userId: r.event.userId,
    userName: r.userName,
    accountType: r.accountType,
    email: r.event.email,
    outcome: r.event.outcome,
    reason: r.event.reason,
    portal: r.event.portal,
    ip: r.event.ip,
    userAgent: r.event.userAgent,
    occurredAt: r.event.occurredAt.toISOString(),
  }));
}

/** One person: their recent sign-ins and their recent actions (audit log). */
export async function userActivity(userId: string) {
  const person = first(await db.select({ id: users.id, name: users.name, lastLoginAt: users.lastLoginAt, isActive: users.isActive }).from(users).where(eq(users.id, userId)));
  if (!person) return null;
  const actions = await db
    .select({ id: auditLogs.id, action: auditLogs.action, entityType: auditLogs.entityType, summary: auditLogs.summary, occurredAt: auditLogs.occurredAt })
    .from(auditLogs)
    .where(eq(auditLogs.actorId, userId))
    .orderBy(desc(auditLogs.occurredAt))
    .limit(50)
    ;
  return {
    user: { ...person, lastLoginAt: person.lastLoginAt?.toISOString() ?? null },
    signIns: await loginHistory({ userId, limit: 50 }),
    actions: actions.map((a) => ({ ...a, occurredAt: a.occurredAt.toISOString() })),
  };
}
