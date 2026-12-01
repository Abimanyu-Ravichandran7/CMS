/**
 * Recording sign-ins for the Super Admin's login history. A failure to
 * record never blocks a sign-in (or reveals anything to the person signing
 * in); entries older than a year are removed as new ones arrive.
 */

import { lt } from 'drizzle-orm';
import { logger } from '../config/logger';
import { db } from '../db';
import { loginEvents, type LoginOutcome } from '../db/schema';

const KEEP_DAYS = 365;

export interface LoginEventInput {
  userId?: string | null;
  email?: string | null;
  outcome: LoginOutcome;
  reason?: string | null;
  portal?: string | null;
  ip?: string;
  userAgent?: string;
}

export async function recordLoginEvent(e: LoginEventInput): Promise<void> {
  try {
    await db
      .insert(loginEvents)
      .values({
        userId: e.userId ?? null,
        email: e.email ? e.email.trim().toLowerCase().slice(0, 200) : null,
        outcome: e.outcome,
        reason: e.reason ?? null,
        portal: e.portal ?? null,
        ip: e.ip?.slice(0, 64) ?? null,
        userAgent: e.userAgent?.slice(0, 300) ?? null,
      })
      ;
    if (e.outcome === 'success') {
      await pruneOldLoginEvents();
    }
  } catch (error) {
    logger.warn({ err: error }, 'Could not record a login event (the sign-in itself is unaffected)');
  }
}

export async function pruneOldLoginEvents(): Promise<void> {
  try {
    await db.delete(loginEvents).where(lt(loginEvents.occurredAt, new Date(Date.now() - KEEP_DAYS * 86_400_000)));
  } catch (error) {
    logger.warn({ err: error }, 'Could not prune old login events');
  }
}
