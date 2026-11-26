import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Container, Form } from 'react-bootstrap';
import { assessmentApi } from '../../api/assessmentApi.js';
import { Shimmer, ErrorState } from '../../components/ui/States';

const fmt = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Result({ result }) {
  return (
    <div className="assessment-card text-center">
      <h2>Thank you, your answers are in.</h2>
      {result && result.score !== null ? (
        <p className="lead">
          You scored <strong>{result.score}</strong> of {result.totalMarks} ({result.percent}%).
          {result.autoSubmitted ? ' Time ran out, so the answers you had saved were submitted.' : ''}
        </p>
      ) : null}
      <p>Our team will review your assessment with your application and get back to you.</p>
      <Link to="/careers" className="btn-eduact-outline">Back to careers</Link>
    </div>
  );
}

/**
 * The candidate's online assessment, opened from the private link HR sent
 * (/careers/assessment?t=...). Answers are saved as they are chosen, so a
 * refresh resumes where the candidate was; the clock is the server's.
 */
const TOKEN_KEY = 'qaroo-assessment-token';

/**
 * The link's token is moved out of the address bar at once (into this tab's
 * session storage, so a reload still works): the page address is what
 * analytics and browser history record, and the token is the candidate's key.
 */
function takeToken(params) {
  const fromLink = params.get('t');
  try {
    if (fromLink) {
      sessionStorage.setItem(TOKEN_KEY, fromLink);
      window.history.replaceState(null, '', window.location.pathname);
      return fromLink;
    }
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return fromLink || '';
  }
}

export default function Assessment() {
  const [params] = useSearchParams();
  const [token] = useState(() => takeToken(params));
  const [info, setInfo] = useState(null);
  const [paper, setPaper] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const skew = useRef(0); // server clock minus this device's clock
  const submitted = useRef(false);

  useEffect(() => {
    if (!token) {
      setError('This page needs the link from your invitation email.');
      return;
    }
    assessmentApi
      .open(token)
      .then((res) => {
        setInfo(res.data);
        if (res.data.result) setResult(res.data.result);
      })
      .catch((e) => setError(e.message || 'We could not open this assessment.'));
  }, [token]);

  const begin = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await assessmentApi.start(token);
      skew.current = new Date(res.data.serverNow).getTime() - Date.now();
      setPaper(res.data);
      setAnswers(res.data.answers || {});
    } catch (e) {
      setError(e.message || 'We could not start the assessment.');
    } finally {
      setBusy(false);
    }
  };

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true);
    try {
      const res = await assessmentApi.submit(token);
      setResult(res.data);
      setPaper(null);
    } catch (e) {
      submitted.current = false;
      setError(e.message || 'We could not submit. Please try again.');
    } finally {
      setBusy(false);
    }
  }, [token]);

  const deadline = paper ? new Date(paper.deadlineAt).getTime() - skew.current : 0;
  const left = paper ? deadline - now : 0;

  useEffect(() => {
    if (!paper) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [paper]);

  useEffect(() => {
    if (paper && left <= 0) submit();
  }, [paper, left, submit]);

  const choose = async (questionId, optionId) => {
    const previous = answers[questionId];
    setAnswers((a) => ({ ...a, [questionId]: optionId }));
    try {
      await assessmentApi.answer(token, questionId, optionId);
    } catch (e) {
      setAnswers((a) => ({ ...a, [questionId]: previous }));
      setError(e.message || 'That answer was not saved. Please choose it again.');
      if (e.status === 409) submit();
    }
  };

  const answeredCount = useMemo(() => Object.keys(answers).filter((k) => answers[k]).length, [answers]);

  if (error && !info && !paper) {
    return (
      <Container className="page-section">
        <ErrorState title="Assessment unavailable" text={error} />
      </Container>
    );
  }
  if (!info) return <Shimmer />;

  return (
    <Container className="page-section assessment-page">
      {result ? (
        <Result result={result} />
      ) : paper ? (
        <>
          <div className="assessment-bar" role="timer" aria-live="off">
            <strong>{info.title}</strong>
            <span>{answeredCount} of {paper.questions.length} answered</span>
            <span className={left < 60_000 ? 'assessment-time low' : 'assessment-time'}>{fmt(left)} left</span>
          </div>
          {error && <div className="alert alert-warning" role="alert">{error}</div>}
          <ol className="assessment-questions">
            {paper.questions.map((q, i) => (
              <li key={q.id} className="assessment-card">
                <p className="assessment-q">
                  <span>Question {i + 1}</span> <small>({q.marks} mark{q.marks === 1 ? '' : 's'})</small>
                </p>
                <p className="assessment-text">{q.text}</p>
                {q.options.map((o) => (
                  <Form.Check
                    key={o.id}
                    type="radio"
                    id={`${q.id}-${o.id}`}
                    name={q.id}
                    label={o.text}
                    checked={answers[q.id] === o.id}
                    onChange={() => choose(q.id, o.id)}
                  />
                ))}
              </li>
            ))}
          </ol>
          <div className="text-center">
            <button
              type="button"
              className="btn-eduact"
              disabled={busy}
              onClick={() => {
                const unanswered = paper.questions.length - answeredCount;
                if (unanswered === 0 || window.confirm(`${unanswered} question(s) are unanswered. Submit anyway?`)) submit();
              }}
            >
              Submit answers
            </button>
          </div>
        </>
      ) : info.status === 'expired' ? (
        <ErrorState title="This link has expired" text="Please contact the institute for a new assessment link." />
      ) : (
        <div className="assessment-card">
          <p className="text-muted mb-1">{info.role ? `Application for ${info.role}` : 'Job application'}</p>
          <h1>{info.title}</h1>
          <p>Hello {info.candidate}. This assessment has {info.questionCount} multiple-choice questions and takes {info.durationMinutes} minutes.</p>
          {info.instructions && <div className="assessment-instructions">{info.instructions}</div>}
          <ul>
            <li>The timer starts when you press Start and does not pause.</li>
            <li>Each answer is saved as you choose it; if the page reloads, open the link again to continue.</li>
            <li>When the time is up, the answers you saved are submitted automatically.</li>
            <li>Work on your own, without help from others.</li>
          </ul>
          {error && <div className="alert alert-warning" role="alert">{error}</div>}
          {info.status === 'in_progress' ? (
            <button type="button" className="btn-eduact" onClick={begin} disabled={busy}>Continue the assessment</button>
          ) : (
            <>
              <Form.Check id="assessment-agree" label="I have read the instructions and will take this assessment myself." checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <button type="button" className="btn-eduact mt-3" onClick={begin} disabled={!agreed || busy}>Start the assessment</button>
            </>
          )}
        </div>
      )}
    </Container>
  );
}
