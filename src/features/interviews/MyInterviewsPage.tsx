/**
 * My interviews: the interviewer's dashboard in the Interview Portal.
 *
 * The rounds assigned to the signed-in person (upcoming first), the
 * candidate's details and resume, and a form for their own outcome, rating
 * and feedback. HR schedules and reassigns rounds in the website admin; the
 * server shows each person only their own rounds and checks every save.
 */

import { INTERVIEW_ATTENDANCE_LABELS, INTERVIEW_ATTENDANCE_STATUSES, type InterviewAttendanceStatus, type InterviewResult } from '@ims/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Download, FileText, UserRoundSearch } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Select, Textarea } from '@/components/ui/Input';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { api, fetchFile, saveBlob } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toastError } from '@/lib/forms';
import { dateTime } from '@/utils/format';

export interface MyInterviewDto {
  id: string;
  roundNumber: number;
  roundName: string;
  scheduledAt: string;
  mode: 'in_person' | 'phone' | 'video';
  location: string | null;
  result: InterviewResult;
  attendanceStatus?: InterviewAttendanceStatus;
  rating: number | null;
  feedback: string | null;
  updatedAt: string;
  candidate: { id: string; name: string; email: string; phone: string; jobTitle: string | null; qualification: string | null; experience: string | null; coverNote: string | null; resumeName: string | null; hasResume: boolean };
}

const MODE: Record<MyInterviewDto['mode'], string> = { in_person: 'In person', phone: 'Phone', video: 'Video call' };
const RESULT: Record<InterviewResult, string> = { scheduled: 'Not yet held', passed: 'Passed', failed: 'Not selected', no_show: 'Did not attend', cancelled: 'Cancelled by HR' };
const RESULT_CHOICES: InterviewResult[] = ['scheduled', 'passed', 'failed', 'no_show'];

const keys = { list: ['my-interviews'] as const, one: (id: string) => ['my-interviews', id] as const };

function InterviewRow({ i, selected, onSelect }: { i: MyInterviewDto; selected: boolean; onSelect: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={cn('w-full space-y-1 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-primary', selected && 'bg-primary/5')}
      >
        <span className="flex items-start justify-between gap-2">
          <span className="truncate font-medium text-fg">{i.candidate.name}</span>
          <StatusBadge status={i.result} label={RESULT[i.result]} />
        </span>
        <span className="block truncate text-xs text-fg-muted">
          {i.roundName}
          {i.candidate.jobTitle ? ` · ${i.candidate.jobTitle}` : ''} · {dateTime(i.scheduledAt)}
        </span>
      </button>
    </li>
  );
}

function FeedbackForm({ interview }: { interview: MyInterviewDto }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    result: interview.result,
    attendanceStatus: interview.attendanceStatus ?? ('interview_scheduled' as InterviewAttendanceStatus),
    rating: interview.rating ? String(interview.rating) : '',
    feedback: interview.feedback ?? '',
  });
  useEffect(
    () =>
      setForm({
        result: interview.result,
        attendanceStatus: interview.attendanceStatus ?? 'interview_scheduled',
        rating: interview.rating ? String(interview.rating) : '',
        feedback: interview.feedback ?? '',
      }),
    [interview],
  );
  const cancelled = interview.result === 'cancelled' || interview.attendanceStatus === 'interview_cancelled';
  const initialAttendance = interview.attendanceStatus ?? 'interview_scheduled';
  const save = useMutation({
    mutationFn: () =>
      api.patch<MyInterviewDto>(`/my-interviews/${interview.id}/feedback`, {
        result: form.result,
        ...(form.attendanceStatus !== initialAttendance ? { attendanceStatus: form.attendanceStatus } : {}),
        rating: form.rating ? Number(form.rating) : null,
        feedback: form.feedback.trim() || null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(keys.one(interview.id), updated);
      void queryClient.invalidateQueries({ queryKey: keys.list });
      toast.success('Feedback saved');
    },
    onError: (e) => toastError(e),
  });
  if (cancelled) return <p className="rounded-control border border-dashed px-3 py-2 text-sm text-fg-muted">HR cancelled this round. There is nothing to record.</p>;
  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Field label="Attendance status">
        <Select
          value={form.attendanceStatus}
          onChange={(e) => setForm((f) => ({ ...f, attendanceStatus: e.target.value as InterviewAttendanceStatus }))}
          options={INTERVIEW_ATTENDANCE_STATUSES.map((s) => ({ value: s, label: INTERVIEW_ATTENDANCE_LABELS[s] }))}
        />
      </Field>
      <Field label="Outcome">
        <Select value={form.result} onChange={(e) => setForm((f) => ({ ...f, result: e.target.value as InterviewResult }))} options={RESULT_CHOICES.map((r) => ({ value: r, label: RESULT[r] }))} />
      </Field>
      <Field label="Rating" hint="1 is weak, 5 is excellent.">
        <Select value={form.rating} onChange={(e) => setForm((f) => ({ ...f, rating: e.target.value }))} placeholder="No rating" options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} of 5` }))} />
      </Field>
      <Field label="Feedback" className="sm:col-span-2" hint="HR sees this with the application.">
        <Textarea rows={6} value={form.feedback} onChange={(e) => setForm((f) => ({ ...f, feedback: e.target.value }))} maxLength={4000} placeholder="Strengths, concerns, and your recommendation." />
      </Field>
      <div className="sm:col-span-2 flex justify-end">
        <Button type="submit" loading={save.isPending}>Save feedback</Button>
      </div>
    </form>
  );
}

function InterviewDetail({ id }: { id: string }) {
  const q = useQuery({ queryKey: keys.one(id), queryFn: () => api.get<MyInterviewDto>(`/my-interviews/${id}`) });
  const [downloading, setDownloading] = useState(false);
  if (q.isPending) return <LoadingBlock />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const i = q.data;
  const c = i.candidate;
  const resume = async () => {
    setDownloading(true);
    try {
      saveBlob(await fetchFile(`/my-interviews/${i.id}/resume`, { fallbackName: c.resumeName ?? 'resume.pdf' }));
    } catch (e) {
      toastError(e);
    } finally {
      setDownloading(false);
    }
  };
  const facts: [string, string | null][] = [
    ['Vacancy', c.jobTitle],
    ['Email', c.email],
    ['Phone', c.phone],
    ['Qualification', c.qualification],
    ['Experience', c.experience],
  ];
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-lg font-semibold text-fg">{c.name}</h2>
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge status={i.attendanceStatus ?? 'interview_scheduled'} />
            <StatusBadge status={i.result} label={RESULT[i.result]} />
          </div>
        </div>
        <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
          <CalendarClock aria-hidden className="size-4" /> Round {i.roundNumber}: {i.roundName} · {dateTime(i.scheduledAt)}
          <Badge>{MODE[i.mode]}</Badge>
        </p>
        {i.location && <p className="text-sm break-words">{i.mode === 'video' && /^https?:\/\//.test(i.location) ? <a href={i.location} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">{i.location}</a> : i.location}</p>}
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg-muted">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {c.coverNote && (
        <div>
          <h3 className="mb-1 text-sm font-medium">Cover note</h3>
          <p className="text-sm whitespace-pre-wrap text-fg-muted">{c.coverNote}</p>
        </div>
      )}
      <div>
        {c.hasResume ? (
          <Button variant="secondary" size="sm" onClick={() => void resume()} loading={downloading}>
            <Download aria-hidden className="size-4" /> Download resume
          </Button>
        ) : (
          <p className="flex items-center gap-2 text-sm text-fg-muted"><FileText aria-hidden className="size-4" /> No resume was uploaded.</p>
        )}
      </div>
      <div className="border-t pt-4">
        <h3 className="mb-3 text-base font-semibold">Your feedback</h3>
        <FeedbackForm interview={i} />
      </div>
    </div>
  );
}

export function MyInterviewsPage() {
  const [params, setParams] = useSearchParams();
  const selected = params.get('interview');
  const list = useQuery({ queryKey: keys.list, queryFn: () => api.get<{ upcoming: MyInterviewDto[]; past: MyInterviewDto[] }>('/my-interviews') });
  const select = (id: string) => setParams({ interview: id });

  return (
    <div className="space-y-6">
      <PageHeader title="My interviews" description="Rounds assigned to you. After each interview, record the outcome, a rating and your feedback for HR." />
      {list.isPending ? (
        <LoadingBlock />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : list.data.upcoming.length + list.data.past.length === 0 ? (
        <EmptyState icon={UserRoundSearch} title="No interviews assigned to you" description="When HR assigns you a round, it appears here and you are notified." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="space-y-4">
            {([['Upcoming', list.data.upcoming], ['Past', list.data.past]] as const).map(([label, items]) => (
              <Card key={label}>
                <CardHeader>
                  <CardTitle>{label} ({items.length})</CardTitle>
                </CardHeader>
                <CardContent>
                  {items.length === 0 ? (
                    <p className="text-sm text-fg-muted">{label === 'Upcoming' ? 'Nothing scheduled.' : 'No past interviews.'}</p>
                  ) : (
                    <ul className="divide-y rounded-control border" aria-label={`${label} interviews`}>
                      {items.map((i) => <InterviewRow key={i.id} i={i} selected={selected === i.id} onSelect={() => select(i.id)} />)}
                    </ul>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          <Card>
            <CardContent className="pt-4">
              {selected ? <InterviewDetail key={selected} id={selected} /> : <EmptyState icon={UserRoundSearch} title="Choose an interview" description="The candidate's details, resume and your feedback form appear here." compact />}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
