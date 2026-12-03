import type { CompletedAssessmentCandidateDto } from '@ims/shared';
import { BriefcaseBusiness, Search, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { dateTime, humanize } from '@/utils/format';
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
        title="Select career applicant for new enquiry"
        description="Career applications appear here automatically. Pick an applicant to pre-fill the enquiry, or enter details manually."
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
            aria-label="Search career applications"
            placeholder="Search applicant name, phone, email, role, qualification or address…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            leading={<Search aria-hidden className="size-4" />}
            autoFocus
          />

          {candidates.isPending ? (
            <LoadingBlock label="Loading career applications…" />
          ) : candidates.isError ? (
            <ErrorState error={candidates.error} onRetry={() => void candidates.refetch()} />
          ) : candidates.data.length === 0 ? (
            <EmptyState
              icon={BriefcaseBusiness}
              compact
              title="No career applications found"
              description={q ? 'Try clearing the search box or enter a walk-in enquiry manually.' : 'Applications submitted on the Careers page will appear here.'}
            />
          ) : (
            <ul className="max-h-96 divide-y overflow-y-auto rounded-control border">
              {candidates.data.map((c) => {
                const contactLine = [
                  c.phone,
                  c.email,
                  c.fatherName ? `Father: ${c.fatherName}` : null,
                  c.parentMobile ? `Parent: ${c.parentMobile}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                const backgroundLine = [
                  c.qualification ? `Qualification: ${c.qualification}` : null,
                  c.experience ? `Experience: ${c.experience}` : null,
                  c.address ? `Address: ${c.address}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return (
                  <li key={c.applicationId}>
                    <button
                      type="button"
                      onClick={() => onSelect(c)}
                      className="flex w-full flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-fg">{c.candidateName}</span>
                          <Badge tone="neutral">{c.jobTitle || 'General application'}</Badge>
                          {c.applicationStatus && <Badge tone="primary">{humanize(c.applicationStatus)}</Badge>}
                        </div>
                        <p className="truncate text-xs text-fg-muted">{contactLine}</p>
                        {backgroundLine && <p className="truncate text-xs text-fg-muted">{backgroundLine}</p>}
                        {c.coverNote && <p className="line-clamp-1 text-xs text-fg-subtle">{c.coverNote}</p>}
                        <p className="text-xs text-fg-subtle">
                          Applied {dateTime(c.appliedAt ?? c.submittedAt)}
                          {c.hasResume && c.resumeName ? ` · Resume: ${c.resumeName}` : ''}
                          {c.assessmentTitle ? ` · Assessment: ${c.assessmentTitle}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {c.assessmentTitle && c.score !== null && c.totalMarks !== null && (
                          <Badge tone={c.passed ? 'success' : 'warning'}>
                            {c.score}/{c.totalMarks} ({c.percent ?? 0}%) · {c.passed ? 'Passed' : 'Completed'}
                          </Badge>
                        )}
                        <span className="text-xs font-medium text-primary">Select →</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
