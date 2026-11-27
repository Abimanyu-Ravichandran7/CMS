/**
 * Requests and messages to the Super Admin: types and queries shared by the
 * requester's page (/requests) and the Super Admin's inbox (console).
 */

import type { Module, Paginated, RequestDecision, RequestStatus, RequestType } from '@ims/shared';
import { useQuery } from '@tanstack/react-query';
import type { BadgeTone } from '@/components/ui/Badge';
import { api } from '@/lib/api';

export interface RequestSummaryDto {
  id: string;
  type: RequestType;
  module: Module;
  subject: string;
  status: RequestStatus;
  requester: { id: string; name: string; email: string; accountType: string };
  assignee: { id: string; name: string | null } | null;
  requestedPermission: string | null;
  requestedModule: Module | null;
  decision: RequestDecision | null;
  decisionNote: string | null;
  decidedAt: string | null;
  lastMessageAt: string;
  createdAt: string;
  unread: boolean;
  lastMessage: { body: string; senderName: string } | null;
}

export interface RequestMessageDto {
  id: string;
  kind: 'message' | 'status' | string;
  body: string;
  senderId: string;
  senderName: string;
  fromSuperAdmin: boolean;
  recipientId: string | null;
  createdAt: string;
}

export interface RequestDetailDto extends RequestSummaryDto {
  messages: RequestMessageDto[];
}

export type RequestList = Paginated<RequestSummaryDto> & { unread: number };

/** Status colours: what still needs someone stands out; settled requests are calm. */
export const REQUEST_STATUS_TONES: Record<RequestStatus, BadgeTone> = {
  open: 'warning',
  in_progress: 'primary',
  approved: 'success',
  rejected: 'danger',
  resolved: 'success',
  closed: 'neutral',
};

export const requestKeys = {
  all: ['requests'] as const,
  mine: (filters: Record<string, string>) => ['requests', 'mine', filters] as const,
  inbox: (filters: Record<string, string>) => ['requests', 'inbox', filters] as const,
  one: (id: string) => ['requests', 'one', id] as const,
};

const query = (filters: Record<string, string>) => {
  const qs = new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== '')).toString();
  return qs ? `?${qs}` : '';
};

export function useMyRequests(filters: Record<string, string>) {
  return useQuery({ queryKey: requestKeys.mine(filters), queryFn: () => api.get<RequestList>(`/requests${query(filters)}`) });
}

export function useInbox(filters: Record<string, string>) {
  return useQuery({ queryKey: requestKeys.inbox(filters), queryFn: () => api.get<RequestList>(`/requests/inbox${query(filters)}`) });
}

export function useRequest(id: string | null) {
  return useQuery({ queryKey: requestKeys.one(id ?? ''), queryFn: () => api.get<RequestDetailDto>(`/requests/${id}`), enabled: Boolean(id) });
}
