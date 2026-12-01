import { useCallback, useEffect, useState } from 'react';
import { recruitmentApi } from '../api/recruitmentApi.js';
import { useToast } from '../../context/ToastContext';

const MODES = [['in_person', 'In person'], ['phone', 'Phone'], ['video', 'Video']];
const RESULTS = [['scheduled', 'Scheduled'], ['passed', 'Passed'], ['failed', 'Not selected'], ['no_show', 'Did not attend'], ['cancelled', 'Cancelled']];
const ATTENDANCE_STATUSES = [
  ['interview_scheduled', 'Interview Scheduled'],
  ['interview_attended', 'Interview Attended'],
  ['interview_not_attended', 'Interview Not Attended'],
  ['interview_rescheduled', 'Interview Rescheduled'],
  ['interview_cancelled', 'Interview Cancelled'],
];
const resultLabel = (r) => (RESULTS.find(([v]) => v === r) || [r, r])[1];
const attendanceLabel = (s) => (ATTENDANCE_STATUSES.find(([v]) => v === s) || [s, 'Interview Scheduled'])[1];
const modeLabel = (m) => (MODES.find(([v]) => v === m) || [m, m])[1];
const when = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '-');

/** datetime-local value (the browser's local time) to an ISO timestamp. */
const toIso = (local) => (local ? new Date(local).toISOString() : '');

function FeedbackForm({ interview, onSaved }) {
  const toast = useToast();
  const [result, setResult] = useState(interview.result);
  const [attendanceStatus, setAttendanceStatus] = useState(interview.attendanceStatus || 'interview_scheduled');
  const [rating, setRating] = useState(interview.rating ? String(interview.rating) : '');
  const [feedback, setFeedback] = useState(interview.feedback || '');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await recruitmentApi.updateInterview(interview.id, {
        result,
        attendanceStatus,
        rating: rating ? Number(rating) : null,
        feedback: feedback.trim() || null,
      });
      toast.success('Interview updated.');
      onSaved();
    } catch (e) {
      toast.error(e.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="admin-form recruit-feedback">
      <div className="recruit-row">
        <label>Attendance status
          <select value={attendanceStatus} onChange={(e) => setAttendanceStatus(e.target.value)}>
            {ATTENDANCE_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>Result
          <select value={result} onChange={(e) => setResult(e.target.value)}>{RESULTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label>Rating
          <select value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">-</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
          </select>
        </label>
      </div>
      <label>Feedback
        <textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Strengths, concerns, recommendation." />
      </label>
      <button type="button" className="admin-btn" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
    </div>
  );
}

/**
 * Interview rounds and online assessments for one application (HR). Shown in
 * the application's detail view; changes need applications.update.
 */
export default function RecruitmentPanel({ applicationId, canUpdate, onChanged }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [people, setPeople] = useState([]);
  const [papers, setPapers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [round, setRound] = useState({ roundName: '', scheduledAt: '', mode: 'in_person', location: '', interviewerId: '' });
  const [invite, setInvite] = useState({ assessmentId: '', days: 7, email: true });
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openAnswers, setOpenAnswers] = useState(null);

  const load = useCallback(async () => {
    try {
      setError('');
      setData((await recruitmentApi.forApplication(applicationId)).data);
    } catch (e) {
      setError(e.message || 'Could not load interviews and assessments.');
    }
  }, [applicationId]);

  useEffect(() => {
    setData(null);
    setLink(null);
    setEditing(null);
    load();
  }, [load]);

  useEffect(() => {
    if (!canUpdate) return;
    recruitmentApi.interviewers().then((r) => setPeople(r.data || [])).catch(() => {});
    recruitmentApi.listAssessments().then((r) => setPapers((r.data || []).filter((p) => p.status === 'published'))).catch(() => {});
  }, [canUpdate]);

  const addRound = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await recruitmentApi.addInterview(applicationId, { ...round, scheduledAt: toIso(round.scheduledAt), interviewerId: round.interviewerId || null, location: round.location || undefined });
      toast.success('Interview scheduled.');
      setRound({ roundName: '', scheduledAt: '', mode: 'in_person', location: '', interviewerId: '' });
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(err.data?.error?.fields?.[0]?.message || err.message || 'Could not schedule.');
    } finally {
      setBusy(false);
    }
  };

  const updateAttendanceStatus = async (interview, attendanceStatus) => {
    setBusy(true);
    try {
      await recruitmentApi.updateInterview(interview.id, { attendanceStatus });
      toast.success(`Status updated to ${attendanceLabel(attendanceStatus)}.`);
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(err.message || 'Could not update attendance status.');
    } finally {
      setBusy(false);
    }
  };

  const sendAssessment = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await recruitmentApi.invite(applicationId, { assessmentId: invite.assessmentId, days: Number(invite.days), email: invite.email });
      setLink(res.data);
      toast.success(res.data.emailed ? 'Assessment link emailed to the candidate.' : 'Assessment link created.');
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not send the assessment.');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <div className="admin-alert error">{error}</div>;
  if (!data) return <p className="admin-filter-meta">Loading interviews and assessments...</p>;

  return (
    <div className="recruit-panel">
      <h3>Interviews</h3>
      {data.interviews.length === 0 ? (
        <p className="admin-filter-meta">No interview rounds yet.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>#</th><th>Round</th><th>When</th><th>Interviewer</th><th>Attendance</th><th>Result</th><th /></tr></thead>
            <tbody>
              {data.interviews.map((i) => (
                <tr key={i.id}>
                  <td>{i.roundNumber}</td>
                  <td>
                    <strong>{i.roundName}</strong>
                    <span className="admin-sub-line">{modeLabel(i.mode)}{i.location ? ` · ${i.location}` : ''}</span>
                  </td>
                  <td>{when(i.scheduledAt)}</td>
                  <td>{i.interviewerName || '-'}</td>
                  <td>
                    {canUpdate ? (
                      <select
                        aria-label={`Attendance status for ${i.roundName}`}
                        value={i.attendanceStatus || 'interview_scheduled'}
                        disabled={busy}
                        onChange={(e) => updateAttendanceStatus(i, e.target.value)}
                      >
                        {ATTENDANCE_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    ) : (
                      attendanceLabel(i.attendanceStatus)
                    )}
                  </td>
                  <td>
                    {resultLabel(i.result)}{i.rating ? ` · ${i.rating}/5` : ''}
                    {i.feedback && <span className="admin-sub-line">{i.feedback}</span>}
                    {editing === i.id && <FeedbackForm interview={i} onSaved={() => { setEditing(null); load(); onChanged?.(); }} />}
                  </td>
                  <td>{canUpdate && editing !== i.id && <button type="button" className="admin-icon-btn act-edit" onClick={() => setEditing(i.id)}>Feedback</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canUpdate && (
        <form className="admin-form recruit-form" onSubmit={addRound}>
          <div className="recruit-row">
            <label>Round<input required value={round.roundName} onChange={(e) => setRound({ ...round, roundName: e.target.value })} placeholder="Technical, HR, Demo class..." /></label>
            <label>When<input required type="datetime-local" value={round.scheduledAt} onChange={(e) => setRound({ ...round, scheduledAt: e.target.value })} /></label>
            <label>How<select value={round.mode} onChange={(e) => setRound({ ...round, mode: e.target.value })}>{MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          </div>
          <div className="recruit-row">
            <label>Where / link<input value={round.location} onChange={(e) => setRound({ ...round, location: e.target.value })} placeholder="Room, address or meeting link" /></label>
            <label>Interviewer
              <select value={round.interviewerId} onChange={(e) => setRound({ ...round, interviewerId: e.target.value })}>
                <option value="">Not assigned</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <button type="submit" className="admin-btn" disabled={busy}>Schedule round</button>
          </div>
        </form>
      )}

      <h3>Online assessments</h3>
      {data.assessments.length === 0 ? (
        <p className="admin-filter-meta">No assessment sent yet.</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead><tr><th>Assessment</th><th>Status</th><th>Score</th><th /></tr></thead>
            <tbody>
              {data.assessments.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.assessmentTitle}</strong>
                    <span className="admin-sub-line">Sent {when(a.createdAt)} · link valid until {when(a.expiresAt)}</span>
                    {openAnswers === a.id && a.answers && (
                      <ol className="recruit-answers">
                        {a.answers.map((ans, idx) => (
                          <li key={idx} className={ans.correct ? 'ok' : 'no'}>
                            {ans.question} <em>{ans.chosen ? `— ${ans.chosen}` : '— not answered'}</em> {ans.correct ? '✓' : '✗'}
                          </li>
                        ))}
                      </ol>
                    )}
                  </td>
                  <td>{a.status.replace('_', ' ')}{a.autoSubmitted ? ' (time ran out)' : ''}</td>
                  <td>{a.score === null ? '-' : <>{a.score}/{a.totalMarks} ({a.percent}%) <span className={`admin-badge ${a.passed ? 'green' : 'grey'}`}>{a.passed ? 'pass' : 'below pass mark'}</span></>}</td>
                  <td>{a.answers && <button type="button" className="admin-icon-btn act-view" onClick={() => setOpenAnswers(openAnswers === a.id ? null : a.id)}>{openAnswers === a.id ? 'Hide answers' : 'Answers'}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canUpdate && (
        papers.length === 0 ? (
          <p className="admin-filter-meta">Publish an assessment under Assessments to send one.</p>
        ) : (
          <form className="admin-form recruit-form" onSubmit={sendAssessment}>
            <div className="recruit-row">
              <label>Assessment
                <select required value={invite.assessmentId} onChange={(e) => setInvite({ ...invite, assessmentId: e.target.value })}>
                  <option value="">Choose...</option>
                  {papers.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.durationMinutes} min)</option>)}
                </select>
              </label>
              <label>Link valid for (days)<input type="number" min="1" max="30" value={invite.days} onChange={(e) => setInvite({ ...invite, days: e.target.value })} /></label>
              <label className="recruit-check"><input type="checkbox" checked={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.checked })} /> Email it to the candidate</label>
              <button type="submit" className="admin-btn" disabled={busy || !invite.assessmentId}>Send assessment</button>
            </div>
          </form>
        )
      )}
      {link && (
        <div className="admin-alert info">
          The candidate's private link (shown only now{link.emailed ? '; it was also emailed' : ''}):
          <div className="recruit-link">
            <code>{link.link}</code>
            <button type="button" className="admin-icon-btn act-edit" onClick={() => navigator.clipboard?.writeText(link.link).then(() => toast.success('Link copied.'))}>Copy</button>
          </div>
        </div>
      )}
    </div>
  );
}
