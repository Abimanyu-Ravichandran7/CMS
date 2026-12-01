/**
 * The candidate portal: a job applicant signed in with their email and mobile
 * number (created from the careers form). They see their applications, their
 * interview dates and their assessments, and take the assessments here.
 * They never see scores or results -- those stay with the office.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, ClipboardCheck, FileText, LogOut, MapPin, Timer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useAuth } from '@/auth/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { PageHeader } from '@/components/ui/PageHeader';
import { api, ApiRequestError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { date, dateTime } from '@/utils/format';

interface CandidateAssessment {
  id: string;
  applicationId: string;
  status: 'invited' | 'in_progress' | 'submitted' | 'expired';
  title: string;
  instructions: string | null;
  durationMinutes: number;
  questionCount: number;
  expiresAt: string;
  submittedAt: string | null;
}

interface CandidateOverview {
  applications: { id: string; jobTitle: string; appliedOn: string; status: string }[];
  interviews: { id: string; applicationId: string; roundName: string; scheduledAt: string; mode: string; location: string | null; cancelled: boolean }[];
  assessments: CandidateAssessment[];
}

interface Paper {
  deadlineAt: string;
  serverNow: string;
  questions: { id: string; text: string; marks: number; options: { id: string; text: string }[] }[];
  answers: Record<string, string>;
}

const MODE: Record<string, string> = { in_person: 'In person', phone: 'Phone', video: 'Video call' };
const STATUS: Record<CandidateAssessment['status'], { label: string; tone: 'neutral' | 'primary' | 'success' | 'warning' }> = {
  invited: { label: 'Ready to start', tone: 'primary' },
  in_progress: { label: 'In progress', tone: 'warning' },
  submitted: { label: 'Submitted', tone: 'success' },
  expired: { label: 'Expired', tone: 'neutral' },
};

function useOverview() {
  return useQuery({ queryKey: ['candidate', 'overview'], queryFn: () => api.get<CandidateOverview>('/candidate/overview') });
}

function AssessmentCard({ a }: { a: CandidateAssessment }) {
  const navigate = useNavigate();
  const s = STATUS[a.status];
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-control border p-4">
      <div className="min-w-0">
        <p className="font-medium text-fg">{a.title}</p>
        <p className="text-xs text-fg-muted">
          {a.questionCount} questions · {a.durationMinutes} minutes
          {a.status === 'invited' && ` · start by ${date(a.expiresAt.slice(0, 10))}`}
          {a.status === 'submitted' && a.submittedAt && ` · submitted ${dateTime(a.submittedAt)}`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Badge tone={s.tone}>{s.label}</Badge>
        {(a.status === 'invited' || a.status === 'in_progress') && (
          <Button size="sm" onClick={() => navigate(`/candidate/assessments/${a.id}`)}>
            {a.status === 'invited' ? 'Start assessment' : 'Continue'}
          </Button>
        )}
      </div>
    </li>
  );
}

export function CandidateOverviewPage() {
  const auth = useAuth();
  const overview = useOverview();
  if (overview.isPending) return <LoadingBlock />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const { applications, interviews, assessments } = overview.data;
  const upcoming = interviews.filter((i) => !i.cancelled && new Date(i.scheduledAt).getTime() > Date.now() - 2 * 3_600_000);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidate portal"
        description="Your applications, interviews and assessments. Our team will contact you about the outcome."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void auth.signOut().then(() => window.location.assign('/'))}
          >
            <LogOut aria-hidden className="size-4" />
            Sign out
          </Button>
        }
      />

      {assessments.some((a) => a.status === 'invited' || a.status === 'in_progress') && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ClipboardCheck aria-hidden className="size-5" /> Assessments to take</CardTitle>
            <CardDescription>The timer starts when you press Start. Answers are saved as you go.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">{assessments.filter((a) => a.status === 'invited' || a.status === 'in_progress').map((a) => <AssessmentCard key={a.id} a={a} />)}</ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock aria-hidden className="size-5" /> Interviews</CardTitle></CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-sm text-fg-muted">No interview is scheduled yet. We will let you know.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((i) => (
                <li key={i.id} className="rounded-control border p-4 text-sm">
                  <p className="font-medium text-fg">{i.roundName}</p>
                  <p className="text-fg-muted">{dateTime(i.scheduledAt)} · {MODE[i.mode] ?? i.mode}</p>
                  {i.location && (
                    <p className="mt-1 flex items-center gap-1 text-fg-muted">
                      <MapPin aria-hidden className="size-3.5" />
                      {/^https?:\/\//.test(i.location) ? <a className="text-primary hover:underline" href={i.location} target="_blank" rel="noopener noreferrer">{i.location}</a> : i.location}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText aria-hidden className="size-5" /> My applications</CardTitle></CardHeader>
        <CardContent>
          {applications.length === 0 ? (
            <EmptyState icon={FileText} title="No applications yet" description="Apply for a role on our careers page." compact />
          ) : (
            <ul className="divide-y">
              {applications.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span><span className="font-medium text-fg">{a.jobTitle}</span> <span className="text-fg-muted">· applied {date(a.appliedOn.slice(0, 10))}</span></span>
                  <Badge tone="neutral">{a.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function CandidateAssessmentsPage() {
  const overview = useOverview();
  if (overview.isPending) return <LoadingBlock />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  const list = overview.data.assessments;
  return (
    <div className="space-y-6">
      <PageHeader title="Assessments" description="Online tests for your applications. Results are reviewed by our team, who will contact you." />
      {list.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="No assessments yet" description="When our team sends you an assessment, it appears here." />
      ) : (
        <ul className="space-y-2">{list.map((a) => <AssessmentCard key={a.id} a={a} />)}</ul>
      )}
    </div>
  );
}

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Taking one assessment: instructions, then the timed paper. */
export function CandidateTestPage() {
  const { id = '' } = useParams();
  const auth = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const overview = useOverview();
  const info = overview.data?.assessments.find((a) => a.id === id);
  const [paper, setPaper] = useState<Paper | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const skew = useRef(0);
  const sent = useRef(false);

  const start = useMutation({
    mutationFn: () => api.post<Paper>(`/candidate/assessments/${id}/start`),
    onSuccess: (p) => {
      skew.current = new Date(p.serverNow).getTime() - Date.now();
      setPaper(p);
      setAnswers(p.answers);
      setError(null);
    },
    onError: (e) => {
      setError(e instanceof ApiRequestError ? e.message : 'Could not start. Please try again.');
      // Already submitted (time ran out while away): show its current state.
      if (e instanceof ApiRequestError && e.status === 409) void queryClient.invalidateQueries({ queryKey: ['candidate'] });
    },
  });

  const submit = useCallback(async () => {
    if (sent.current) return;
    sent.current = true;
    try {
      await api.post(`/candidate/assessments/${id}/submit`);
      setDone(true);
      setPaper(null);
      void queryClient.invalidateQueries({ queryKey: ['candidate'] });
    } catch (e) {
      sent.current = false;
      setError(e instanceof ApiRequestError ? e.message : 'Could not submit. Please try again.');
    }
  }, [id, queryClient]);

  // Resume automatically when the attempt is already running (after a refresh).
  const resumed = useRef(false);
  useEffect(() => {
    if (info?.status === 'in_progress' && !resumed.current) {
      resumed.current = true;
      start.mutate();
    }
  }, [info?.status, start]);

  useEffect(() => {
    if (!paper) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [paper]);

  const left = paper ? new Date(paper.deadlineAt).getTime() - skew.current - now : 0;
  useEffect(() => {
    if (paper && left <= 0) void submit();
  }, [paper, left, submit]);

  const choose = async (questionId: string, optionId: string) => {
    const previous = answers[questionId];
    setAnswers((a) => ({ ...a, [questionId]: optionId }));
    try {
      await api.post(`/candidate/assessments/${id}/answer`, { questionId, optionId });
    } catch (e) {
      setAnswers((a) => {
        const next = { ...a };
        if (previous) next[questionId] = previous;
        else delete next[questionId];
        return next;
      });
      setError(e instanceof ApiRequestError ? e.message : 'That answer was not saved. Please choose it again.');
      if (e instanceof ApiRequestError && e.status === 409) void submit();
    }
  };

  const answered = useMemo(() => Object.values(answers).filter(Boolean).length, [answers]);

  if (overview.isPending) return <LoadingBlock />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => void overview.refetch()} />;
  if (!info) return <EmptyState icon={ClipboardCheck} title="Assessment not found" description="It may have been withdrawn. Go back to your assessments." action={<Button onClick={() => navigate('/candidate/assessments')}>My assessments</Button>} />;

  if (done || info.status === 'submitted') {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-3 py-8 text-center">
          <CheckCircle2 aria-hidden className="mx-auto size-10 text-success" />
          <h1 className="text-xl font-semibold text-fg">Thank you, your answers are in.</h1>
          <p className="text-sm text-fg-muted">Our team will review your assessment with your application and contact you.</p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Button variant="secondary" onClick={() => navigate('/candidate')}>Back to the portal</Button>
            <Button variant="danger" onClick={() => void auth.signOut().then(() => window.location.assign('/'))}>
              <LogOut aria-hidden className="size-4" />
              Sign out
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (info.status === 'expired') {
    return <EmptyState icon={Timer} title="This assessment has expired" description="Please contact the institute if you still want to take it." />;
  }

  if (!paper) {
    return (
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <CardTitle>{info.title}</CardTitle>
          <CardDescription>{info.questionCount} multiple-choice questions · {info.durationMinutes} minutes</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {info.instructions && <p className="rounded-control bg-surface-sunken p-3 whitespace-pre-line">{info.instructions}</p>}
          <ul className="list-disc space-y-1 pl-5 text-fg-muted">
            <li>The timer starts when you press Start and does not pause.</li>
            <li>Each answer is saved as you choose it. If the page reloads, open this assessment again to continue.</li>
            <li>When the time is up, the answers you saved are submitted automatically.</li>
            <li>Work on your own, without help from others.</li>
          </ul>
          {error && <p role="alert" className="text-danger">{error}</p>}
          <Button loading={start.isPending} onClick={() => start.mutate()}>{info.status === 'in_progress' ? 'Continue' : 'Start assessment'}</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-control border bg-surface px-4 py-3 shadow-card" role="timer" aria-live="off">
        <span className="font-medium text-fg">{info.title}</span>
        <span className="text-sm text-fg-muted">{answered} of {paper.questions.length} answered</span>
        <span className={cn('font-semibold tabular-nums', left < 60_000 ? 'text-danger' : 'text-fg')}>{clock(left)} left</span>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <ol className="space-y-3">
        {paper.questions.map((q, i) => (
          <li key={q.id}>
            <Card>
              <CardContent className="space-y-3 py-4">
                <p className="text-sm text-fg-muted">Question {i + 1} · {q.marks} mark{q.marks === 1 ? '' : 's'}</p>
                <p className="whitespace-pre-line text-fg">{q.text}</p>
                <fieldset className="space-y-2">
                  <legend className="sr-only">Answer for question {i + 1}</legend>
                  {q.options.map((o) => (
                    <label key={o.id} className={cn('flex cursor-pointer items-start gap-2 rounded-control border p-2.5 text-sm', answers[q.id] === o.id && 'border-primary bg-primary-soft')}>
                      <input type="radio" name={q.id} className="mt-0.5" checked={answers[q.id] === o.id} onChange={() => void choose(q.id, o.id)} />
                      <span>{o.text}</span>
                    </label>
                  ))}
                </fieldset>
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
      <div className="text-center">
        <Button onClick={() => setConfirmOpen(true)}>Submit answers</Button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Submit your answers?"
        description={answered < paper.questions.length ? `${paper.questions.length - answered} question(s) are not answered. You cannot change answers after submitting.` : 'You cannot change answers after submitting.'}
        confirmLabel="Submit"
        onConfirm={() => void submit()}
      />
    </div>
  );
}
