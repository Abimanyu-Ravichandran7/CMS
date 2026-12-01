import type { CompletedAssessmentCandidateDto } from '@ims/shared';
import { ClipboardCheck, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { dateTime } from '@/utils/format';
import { useCompletedAssessmentCandidates } from './api';

interface CompletedCandidatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (candidate: CompletedAssessmentCandidateDto) => void;
  onSkipManual: () => void;
}

export function CompletedCandidatesDialog({ open, onOpenChange, onSelect, onSkipManual }: CompletedCandidatesDialogProps) {
  const [q, setQ] = useState('');
  const candidates = useCompletedAssessmentCandidates(q, open);

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Select candidate for new enquiry"
        description="Only candidates who have completed their online assessment are listed below."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={onSkipManual}>
              <UserPlus aria-hidden className="size-4" /> Skip &amp; enter manually
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            aria-label="Search assessment-completed candidates"
            placeholder="Search candidate name, phone, email or assessment…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            leading={<Search aria-hidden className="size-4" />}
            autoFocus
          />

          {candidates.isPending ? (
            <LoadingBlock label="Loading completed assessments…" />
          ) : candidates.isError ? (
            <ErrorState error={candidates.error} onRetry={() => void candidates.refetch()} />
          ) : candidates.data.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              compact
              title="No assessment-completed candidates found"
              description={q ? 'Try clearing the search box or enter a walk-in enquiry manually.' : 'Candidates appear here once they submit an online assessment.'}
            />
          ) : (
            <ul className="max-h-96 divide-y overflow-y-auto rounded-control border">
              {candidates.data.map((c) => (
                <li key={c.applicationId}>
                  <button
                    type="button"
                    onClick={() => onSelect(c)}
                    className="flex w-full flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-fg">{c.candidateName}</span>
                        {c.jobTitle && <Badge tone="neutral">{c.jobTitle}</Badge>}
                      </div>
                      <p className="truncate text-xs text-fg-muted">
                        {c.phone} · {c.email}
                        {c.qualification ? ` · ${c.qualification}` : ''}
                      </p>
                      <p className="text-xs text-fg-subtle">
                        Assessment: <span className="font-medium text-fg">{c.assessmentTitle}</span> · Submitted {dateTime(c.submittedAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {c.score !== null && c.totalMarks !== null && (
                        <Badge tone={c.passed ? 'success' : 'warning'}>
                          {c.score}/{c.totalMarks} ({c.percent ?? 0}%) · {c.passed ? 'Passed' : 'Completed'}
                        </Badge>
                      )}
                      <span className="text-xs font-medium text-primary">Select →</span>
                    </div>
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
