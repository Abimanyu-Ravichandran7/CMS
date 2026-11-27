import { MODULE_LABELS, REQUEST_TYPE_LABELS } from '@ims/shared';
import { cn } from '@/lib/cn';
import { dateTime, relative } from '@/utils/format';
import type { RequestSummaryDto } from './api';
import { RequestStatusBadge } from './RequestThread';

/** A list of requests; unread ones are bold with a dot. */
export function RequestList({ items, selected, onSelect, showRequester = false }: { items: RequestSummaryDto[]; selected: string | null; onSelect: (id: string) => void; showRequester?: boolean }) {
  return (
    <ul className="divide-y rounded-control border" aria-label="Requests">
      {items.map((r) => (
        <li key={r.id}>
          <button
            type="button"
            onClick={() => onSelect(r.id)}
            aria-current={selected === r.id ? 'true' : undefined}
            className={cn('w-full space-y-1 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-primary', selected === r.id && 'bg-primary/5')}
          >
            <span className="flex items-start justify-between gap-2">
              <span className={cn('flex min-w-0 items-center gap-2', r.unread ? 'font-semibold text-fg' : 'text-fg')}>
                {r.unread && <span aria-label="Unread" className="size-2 shrink-0 rounded-full bg-primary" />}
                <span className="truncate">{r.subject}</span>
              </span>
              <RequestStatusBadge status={r.status} />
            </span>
            <span className="block truncate text-xs text-fg-muted">
              {showRequester && <>{r.requester.name} · </>}
              {REQUEST_TYPE_LABELS[r.type]} · {MODULE_LABELS[r.module]} · <time dateTime={r.lastMessageAt} title={dateTime(r.lastMessageAt)}>{relative(r.lastMessageAt)}</time>
            </span>
            {r.lastMessage && (
              <span className="block truncate text-xs text-fg-subtle">
                {r.lastMessage.senderName}: {r.lastMessage.body}
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
