/**
 * Every sign-in attempt and sign-out, for the Super Admin's login history:
 * who (when known), what was typed, the outcome and why, which sign-in page,
 * and from where. Kept for a year.
 */

import { check, enumStr, id, index, inList, instant, ref, str, table } from '../dialect';
import { users } from './users';

export const LOGIN_OUTCOMES = ['success', 'failure', 'logout'] as const;
export type LoginOutcome = (typeof LOGIN_OUTCOMES)[number];

export const loginEvents = table(
  'login_events',
  {
    id: id(),
    userId: ref('user_id').references(() => users.id, { onDelete: 'set null' }),
    /** As typed (lowercased): failed attempts for unknown addresses are recorded too. */
    email: str('email'),
    outcome: enumStr('outcome', LOGIN_OUTCOMES).$type<LoginOutcome>().notNull(),
    /** For failures: wrong_password, unknown_account, locked, deactivated, not_super_admin, portal_blocked. */
    reason: str('reason'),
    /** Which sign-in page: crm, interview, super-admin. */
    portal: str('portal'),
    ip: str('ip'),
    userAgent: str('user_agent'),
    occurredAt: instant('occurred_at')
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index('login_events_user_idx').on(t.userId, t.occurredAt),
    index('login_events_time_idx').on(t.occurredAt),
    check('login_events_outcome_check', inList(t.outcome, LOGIN_OUTCOMES)),
  ],
);

export type LoginEvent = typeof loginEvents.$inferSelect;
