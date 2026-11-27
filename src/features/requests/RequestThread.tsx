/**
 * One request and its conversation: who wrote what and when, status
 * changes, a reply box, and the actions the viewer may take. The requester
 * can reply, mark unread and close; the Super Admin can also move the
 * status on, approve (which grants the access asked for) or reject.
 * The server checks every one of these again.
 */

import {
  DECIDABLE_REQUEST_TYPES,
  MODULE_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  RESOLVABLE_REQUEST_TYPES,
  permissionLabel,
  type RequestStatus,
} from '@ims/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, CircleDot, Lock, MailWarning, RotateCcw, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/auth/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { api } from '@/lib/api';
import { toastError } from '@/lib/forms';
import { cn } from '@/lib/cn';
import { dateTime, relative } from '@/utils/format';
import { REQUEST_STATUS_TONES, requestKeys, useRequest, type RequestDetailDto } from './api';

type Pending = { status: RequestStatus; title: string; description: string; confirmLabel: string; requireReason?: boolean; danger?: boolean } | null;

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return (
    <Badge tone={REQUEST_STATUS_TONES[status]} dot>
      {REQUEST_STATUS_LABELS[status]}
    </Badge>
  );
}

/** What was asked for, in words. */
export function askedFor(r: Pick<RequestDetailDto, 'requestedPermission' | 'requestedModule'>): string | null {
  if (r.requestedPermission) return permissionLabel(r.requestedPermission);
  if (r.requestedModule) return `The ${MODULE_LABELS[r.requestedModule]} module switched back on`;
  return null;
}

export function RequestThread({ id, asSuperAdmin = false }: { id: string; asSuperAdmin?: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const request = useRequest(id);
  const [body, setBody] = useState('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Pending>(null);
  const markedFor = useRef<string | null>(null);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: requestKeys.all });

  const read = useMutation({
    mutationFn: (value: boolean) => (value ? api.post(`/requests/${id}/read`) : api.delete(`/requests/${id}/read`)),
    onSuccess: (_r, value) => {
      refresh();
      if (!value) toast.success('Marked as unread');
    },
    onError: (e) => toastError(e),
  });

  // Opening an unread request marks it read (once per opening).
  useEffect(() => {
    if (request.data?.unread && markedFor.current !== id) {
      markedFor.current = id;
      read.mutate(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, request.data?.unread]);

  const send = useMutation({
    mutationFn: () => api.post(`/requests/${id}/messages`, { body }),
    onSuccess: () => {
      setBody('');
      refresh();
    },
    onError: (e) => toastError(e),
  });

  const status = useMutation({
    mutationFn: (input: { status: RequestStatus; note?: string }) => api.post(`/requests/${id}/status`, input),
    onSuccess: (_r, input) => {
      setPending(null);
      setNote('');
      refresh();
      void queryClient.invalidateQueries({ queryKey: ['console'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success(`Request ${REQUEST_STATUS_LABELS[input.status].toLowerCase()}`);
    },
    onError: (e) => toastError(e),
  });

  if (request.isPending) return <LoadingBlock />;
  if (request.isError) return <ErrorState error={request.error} onRetry={() => void request.refetch()} />;
  const r = request.data;
  const closed = r.status === 'closed';
  const undecided = r.status === 'open' || r.status === 'in_progress';
  const asked = askedFor(r);

  const actions: { key: string; label: string; icon: typeof Check; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; onClick: () => void }[] = [];
  if (asSuperAdmin) {
    if (r.status === 'open') actions.push({ key: 'progress', label: 'Mark in progress', icon: CircleDot, variant: 'secondary', onClick: () => status.mutate({ status: 'in_progress' }) });
    if (undecided && DECIDABLE_REQUEST_TYPES.includes(r.type)) {
      actions.push({
        key: 'approve',
        label: 'Approve',
        icon: Check,
        variant: 'primary',
        onClick: () =>
          setPending({
            status: 'approved',
            title: 'Approve this request?',
            description: asked ? `${r.requester.name} gets ${asked} straight away. This is recorded in the audit history.` : `${r.requester.name} is told it was approved.`,
            confirmLabel: 'Approve',
          }),
      });
      actions.push({
        key: 'reject',
        label: 'Reject',
        icon: X,
        variant: 'secondary',
        onClick: () => setPending({ status: 'rejected', title: 'Reject this request?', description: `${r.requester.name} sees your reason.`, confirmLabel: 'Reject', requireReason: true, danger: true }),
      });
    }
    if (undecided && RESOLVABLE_REQUEST_TYPES.includes(r.type)) {
      actions.push({ key: 'resolve', label: 'Mark resolved', icon: Check, variant: r.type === 'administrative' ? 'ghost' : 'primary', onClick: () => setPending({ status: 'resolved', title: 'Mark this request resolved?', description: `${r.requester.name} is told; they can still reply until it is closed.`, confirmLabel: 'Mark resolved' }) });
    }
    if ((r.status === 'resolved' || closed) && !r.decision) actions.push({ key: 'reopen', label: 'Reopen', icon: RotateCcw, variant: 'ghost', onClick: () => status.mutate({ status: 'open' }) });
  }
  if (!closed) {
    actions.push({
      key: 'close',
      label: asSuperAdmin ? 'Close' : 'Close request',
      icon: Lock,
      variant: 'ghost',
      onClick: () => setPending({ status: 'closed', title: 'Close this request?', description: asSuperAdmin ? 'No more replies can be added once it is closed.' : 'Close it if you no longer need help. You can open a new request at any time.', confirmLabel: 'Close request' }),
    });
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold text-fg">{r.subject}</h2>
          <RequestStatusBadge status={r.status} />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="violet">{REQUEST_TYPE_LABELS[r.type]}</Badge>
          <Badge>{MODULE_LABELS[r.module]}</Badge>
        </div>
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          {asSuperAdmin && (
            <>
              <dt className="text-fg-muted">From</dt>
              <dd>
                {r.requester.name} <span className="text-fg-muted">({r.requester.email})</span>
              </dd>
            </>
          )}
          {asked && (
            <>
              <dt className="text-fg-muted">Asking for</dt>
              <dd className="font-medium">{asked}</dd>
            </>
          )}
          <dt className="text-fg-muted">Opened</dt>
          <dd title={dateTime(r.createdAt)}>{dateTime(r.createdAt)}</dd>
          {r.assignee && (
            <>
              <dt className="text-fg-muted">Handled by</dt>
              <dd>{r.assignee.name ?? 'Super Admin'}</dd>
            </>
          )}
        </dl>
      </div>

      <ol className="flex-1 space-y-3" aria-label="Conversation">
        {r.messages.map((m) => {
          const mine = m.senderId === user?.id;
          if (m.kind === 'status') {
            return (
              <li key={m.id} className="rounded-control bg-surface-raised px-3 py-2 text-center text-xs text-fg-muted">
                <span className="font-medium text-fg">{m.senderName}</span>: {m.body} <span className="whitespace-nowrap">· {relative(m.createdAt)}</span>
              </li>
            );
          }
          return (
            <li key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[85%] rounded-card border px-3 py-2 text-sm', mine ? 'border-primary/30 bg-primary/5' : 'bg-surface')}>
                <p className="mb-1 text-xs text-fg-muted">
                  <span className="font-medium text-fg">{mine ? 'You' : m.senderName}</span>
                  {m.fromSuperAdmin && !mine && ' (Super Admin)'} · <time dateTime={m.createdAt} title={dateTime(m.createdAt)}>{relative(m.createdAt)}</time>
                </p>
                <p className="break-words whitespace-pre-wrap">{m.body}</p>
              </div>
            </li>
          );
        })}
      </ol>

      {closed ? (
        <p className="rounded-control border border-dashed px-3 py-2 text-sm text-fg-muted">This request is closed. {asSuperAdmin ? '' : 'Open a new request if you need more help.'}</p>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) send.mutate();
          }}
        >
          <Field label="Reply" hideLabel>
            <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={asSuperAdmin ? `Reply to ${r.requester.name}…` : 'Write to the Super Admin…'} maxLength={5000} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" loading={send.isPending} disabled={!body.trim()}>
              <Send aria-hidden className="size-4" /> Send
            </Button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2 border-t pt-3">
        {actions.map((a) => (
          <Button key={a.key} size="sm" variant={a.variant ?? 'secondary'} onClick={a.onClick} disabled={status.isPending}>
            <a.icon aria-hidden className="size-4" /> {a.label}
          </Button>
        ))}
        {!r.unread && (
          <Button size="sm" variant="ghost" onClick={() => read.mutate(false)} disabled={read.isPending}>
            <MailWarning aria-hidden className="size-4" /> Mark unread
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => {
          if (!o) {
            setPending(null);
            setNote('');
          }
        }}
        title={pending?.title ?? ''}
        description={pending?.description}
        confirmLabel={pending?.confirmLabel}
        tone={pending?.danger ? 'danger' : 'default'}
        requireReason={pending?.requireReason}
        reasonLabel="Reason (the requester sees it)"
        loading={status.isPending}
        onConfirm={(reason) => pending && status.mutate({ status: pending.status, note: pending.requireReason ? reason : note.trim() || undefined })}
      >
        {pending && !pending.requireReason && asSuperAdmin && (
          <Field label="Note (optional)" hint="Added to the conversation.">
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </Field>
        )}
      </ConfirmDialog>
    </div>
  );
}
