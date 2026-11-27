/**
 * Requests and messages between any signed-in person and the Super Admin
 * (the owners): messages, permission requests, support and administrative
 * requests, each tied to a module, with a status the requester can follow.
 */

export const REQUEST_TYPES = ['message', 'permission', 'support', 'administrative'] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  message: 'Message',
  permission: 'Permission request',
  support: 'Technical support',
  administrative: 'Administrative request',
};

/** open -> in progress -> approved / rejected / resolved -> closed. */
export const REQUEST_STATUSES = ['open', 'in_progress', 'approved', 'rejected', 'resolved', 'closed'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  approved: 'Approved',
  rejected: 'Rejected',
  resolved: 'Resolved',
  closed: 'Closed',
};

/** The decision on a permission or administrative request (kept after it is closed). */
export const REQUEST_DECISIONS = ['approved', 'rejected'] as const;
export type RequestDecision = (typeof REQUEST_DECISIONS)[number];

/** Which statuses each type can end in: approve/reject for requests that ask for something. */
export const DECIDABLE_REQUEST_TYPES: readonly RequestType[] = ['permission', 'administrative'];
export const RESOLVABLE_REQUEST_TYPES: readonly RequestType[] = ['message', 'support', 'administrative'];

/** What students and candidates may send: support only (no back-office access to ask for). */
export const PORTAL_REQUEST_TYPES: readonly RequestType[] = ['support'];
