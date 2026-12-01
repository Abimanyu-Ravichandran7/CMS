import type { LeadDto } from '@ims/shared';
import { ClipboardList, Megaphone, Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { date } from '@/utils/format';
import { useLeads } from '../leads/api';

const CONVERTIBLE_STATUSES = 'new,contacted,counselling_scheduled,interested,follow_up';

interface EnquiryPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (lead: LeadDto) => void;
  onSkipManual?: () => void;
}

export function EnquiryPickerDialog({ open, onOpenChange, onSelect, onSkipManual }: EnquiryPickerDialogProps) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 250);
    return () => window.clearTimeout(id);
  }, [q]);

  const leads = useLeads(
    { q: debounced || undefined, status: CONVERTIBLE_STATUSES, limit: 25, sort: 'enquiryDate', order: 'desc' },
    open,
  );

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Select enquiry for admission"
        description="Choose an open enquiry to auto-fill student, course, year of passing, and counsellor details."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            {onSkipManual && (
              <Button variant="secondary" onClick={onSkipManual}>
                <UserPlus aria-hidden className="size-4" /> Register without enquiry
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <Input
            aria-label="Search enquiries"
            placeholder="Search student name, phone, email, year or enquiry code…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            leading={<Search aria-hidden className="size-4" />}
            autoFocus
          />

          {leads.isPending ? (
            <LoadingBlock label="Loading open enquiries…" />
          ) : leads.isError ? (
            <ErrorState error={leads.error} onRetry={() => void leads.refetch()} />
          ) : leads.data.items.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              compact
              title="No open enquiries found"
              description={q ? 'Try a different search term or register the admission without an enquiry.' : 'All active enquiries have already been converted or closed.'}
            />
          ) : (
            <ul className="max-h-96 divide-y overflow-y-auto rounded-control border">
              {leads.data.items.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(l)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-fg">{l.name}</span>
                        <span className="font-mono text-xs text-fg-subtle">{l.leadCode}</span>
                        <StatusBadge status={l.status} />
                      </div>
                      <p className="truncate text-xs text-fg-muted">
                        {l.phone}
                        {l.email ? ` · ${l.email}` : ''} · Source: {l.sourceName} · Enquired {date(l.enquiryDate)}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {l.courseName && <Badge tone="primary">{l.courseName}</Badge>}
                        {l.yearOfPassing && <Badge tone="neutral">Passout {l.yearOfPassing}</Badge>}
                        {l.batchTiming && <Badge tone="neutral">{l.batchTiming}</Badge>}
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                      <ClipboardList aria-hidden className="size-3.5" /> Admit →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
