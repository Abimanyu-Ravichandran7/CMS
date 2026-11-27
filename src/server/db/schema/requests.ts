/**
 * Requests to the Super Admin and their conversations. Every message
 * records its sender, its recipient (null = the Super Admin team, i.e. every
 * owner), its request (and so its module) and its time; read markers give
 * each participant their unread state.
 */

import { MODULES, REQUEST_DECISIONS, REQUEST_STATUSES, REQUEST_TYPES, type Module, type RequestDecision, type RequestStatus, type RequestType } from '@ims/shared';
import { check, enumStr, id, index, inList, instant, ref, str, table, timestamps, uniqueIndex } from '../dialect';
import { users } from './users';

export const requests = table(
  'requests',
  {
    id: id(),
    type: enumStr('type', REQUEST_TYPES).$type<RequestType>().notNull(),
    module: enumStr('module', MODULES).$type<Module>().notNull(),
    subject: str('subject').notNull(),
    status: enumStr('status', REQUEST_STATUSES).$type<RequestStatus>().notNull().default('open'),
    requesterId: ref('requester_id')
      .notNull()
      .references(() => users.id),
    /** The Super Admin handling it (set when one replies or decides). */
    assigneeId: ref('assignee_id').references(() => users.id),
    /** For a permission request: the permission asked for, or the module to switch on. */
    requestedPermission: str('requested_permission'),
    requestedModule: enumStr('requested_module', MODULES).$type<Module>(),
    /** Approved or rejected (permission and administrative requests), with the reason given. */
    decision: enumStr('decision', REQUEST_DECISIONS).$type<RequestDecision>(),
    decisionNote: str('decision_note'),
    decidedById: ref('decided_by_id').references(() => users.id),
    decidedAt: instant('decided_at'),
    lastMessageAt: instant('last_message_at')
      .notNull()
      .$defaultFn(() => new Date()),
    ...timestamps(),
  },
  (t) => [
    index('requests_requester_idx').on(t.requesterId, t.lastMessageAt),
    index('requests_status_idx').on(t.status, t.lastMessageAt),
    check('requests_type_check', inList(t.type, REQUEST_TYPES)),
    check('requests_status_check', inList(t.status, REQUEST_STATUSES)),
    check('requests_module_check', inList(t.module, MODULES)),
    check('requests_decision_check', inList(t.decision, REQUEST_DECISIONS)),
  ],
);

export const requestMessages = table(
  'request_messages',
  {
    id: id(),
    requestId: ref('request_id')
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    senderId: ref('sender_id')
      .notNull()
      .references(() => users.id),
    /** Null: addressed to the Super Admin team (every owner). */
    recipientId: ref('recipient_id').references(() => users.id),
    body: str('body').notNull(),
    /** A system note (e.g. "Approved: leads:read granted") rather than typed text. */
    kind: str('kind').notNull().default('message'),
    createdAt: instant('created_at')
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index('request_messages_request_idx').on(t.requestId, t.createdAt)],
);

export const requestReads = table(
  'request_reads',
  {
    id: id(),
    requestId: ref('request_id')
      .notNull()
      .references(() => requests.id, { onDelete: 'cascade' }),
    userId: ref('user_id')
      .notNull()
      .references(() => users.id),
    lastReadAt: instant('last_read_at').notNull(),
  },
  (t) => [uniqueIndex('request_reads_unique').on(t.requestId, t.userId)],
);

export type RequestRow = typeof requests.$inferSelect;
export type RequestMessageRow = typeof requestMessages.$inferSelect;
