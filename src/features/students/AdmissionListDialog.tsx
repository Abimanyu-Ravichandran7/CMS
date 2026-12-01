import type { AdmissionDto } from '@ims/shared';
import { ArrowRight, GraduationCap, Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Input';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { date, money } from '@/utils/format';
import { useAdmissions } from './api';

interface AdmissionListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectEditStudent: (admission: AdmissionDto) => void;
  onOpenProfile: (admission: AdmissionDto) => void;
  onSkipManual: () => void;
  loadingStudentId?: string | null;
}

export function AdmissionListDialog({
  open,
  onOpenChange,
  onSelectEditStudent,
  onOpenProfile,
  onSkipManual,
  loadingStudentId,
}: AdmissionListDialogProps) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(q.trim()), 250);
    return () => window.clearTimeout(id);
  }, [q]);

  const admissions = useAdmissions(
    { q: debounced || undefined, status: 'pending_payment,active,completed', limit: 25, sort: 'admissionDate', order: 'desc' },
    open,
  );

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Select student from admissions"
        description="Choose an admission to update the linked student profile & portal login, or open their full profile."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={onSkipManual}>
              <UserPlus aria-hidden className="size-4" /> Register new student manually
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            aria-label="Search admissions"
            placeholder="Search student name, phone or admission number…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            leading={<Search aria-hidden className="size-4" />}
            autoFocus
          />

          {admissions.isPending ? (
            <LoadingBlock label="Loading admissions…" />
          ) : admissions.isError ? (
            <ErrorState error={admissions.error} onRetry={() => void admissions.refetch()} />
          ) : admissions.data.items.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              compact
              title="No admissions found"
              description={q ? 'Try a different search or create a new student manually.' : 'Admissions appear here once students enrol on a course.'}
            />
          ) : (
            <ul className="max-h-96 divide-y overflow-y-auto rounded-control border">
              {admissions.data.items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 hover:bg-surface-raised">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-fg">{a.studentName}</span>
                      <span className="font-mono text-xs text-fg-subtle">{a.studentCode}</span>
                      <StatusBadge status={a.status} />
                    </div>
                    <p className="truncate text-xs text-fg-muted">
                      <span className="font-mono">{a.admissionNumber}</span> · {a.courseName} · Admitted {date(a.admissionDate)} · {a.studentPhone}
                    </p>
                    <p className="text-xs text-fg-subtle">
                      Agreed {money(a.agreedFeeMinor)} · Received {money(a.netPaidMinor)} · Outstanding {money(a.outstandingMinor)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => onOpenProfile(a)}>
                      Profile <ArrowRight aria-hidden className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={loadingStudentId === a.studentId}
                      onClick={() => onSelectEditStudent(a)}
                    >
                      Complete profile
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </DialogRoot>
  );
}
