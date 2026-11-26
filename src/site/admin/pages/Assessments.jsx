import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { recruitmentApi } from '../api/recruitmentApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import PermissionGuard from '../components/PermissionGuard.jsx';
import { ShimmerPanel, EmptyState, ErrorState } from '../../components/ui/States';
import { useToast } from '../../context/ToastContext';

/**
 * Online assessments for job candidates (replacing the Interview Portal).
 * Multiple choice, graded on the server; the correct answers never reach the
 * candidate. A published paper is fixed so every candidate sits the same
 * one -- copy it to make changes.
 */
export function AssessmentList() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const canWrite = hasPermission('applications.update');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setItems((await recruitmentApi.listAssessments()).data || []);
    } catch (e) {
      setError(e.message || 'Could not load assessments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const act = async (fn, message) => {
    try {
      const res = await fn();
      toast.success(message);
      return res;
    } catch (e) {
      toast.error(e.message || 'That did not work.');
      return null;
    } finally {
      load();
    }
  };

  return (
    <PermissionGuard permission="applications.read">
      <h1>Assessments</h1>
      <p className="page-sub">Online tests sent to job candidates from their application. Graded automatically; you see each answer.</p>

      {canWrite && (
        <div className="admin-card admin-filter-bar">
          <Link to="/admin/assessments/create" className="admin-btn">+ New assessment</Link>
        </div>
      )}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>Title</th><th>Questions</th><th>Time</th><th>Pass mark</th><th>Sent / done</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan="7"><ShimmerPanel variant="table" header={false} /></td></tr>
            : error ? <tr><td colSpan="7"><ErrorState compact title="Couldn't load assessments" text={error} onRetry={load} /></td></tr>
            : items.length === 0 ? <tr><td colSpan="7"><EmptyState compact title="No assessments yet" text="Create one, add questions, then publish it to send it to candidates." /></td></tr>
            : items.map((a) => (
              <tr key={a.id}>
                <td><strong>{a.title}</strong>{a.topic && <span className="admin-sub-line">{a.topic}</span>}</td>
                <td>{a.questions.length} ({a.totalMarks} marks)</td>
                <td>{a.durationMinutes} min</td>
                <td>{a.passPercent}%</td>
                <td>{a.invited} / {a.submitted}</td>
                <td><span className={`admin-badge ${a.status === 'published' ? 'green' : 'grey'}`}>{a.status}</span></td>
                <td>
                  <div className="actions">
                    <Link to={`/admin/assessments/${a.id}`} className="admin-icon-btn act-edit">{a.status === 'draft' && canWrite ? 'Edit' : 'View'}</Link>
                    {canWrite && a.status === 'draft' && <button type="button" className="admin-icon-btn act-publish" onClick={() => act(() => recruitmentApi.setAssessmentStatus(a.id, 'published'), `Published "${a.title}".`)}>Publish</button>}
                    {canWrite && a.status === 'published' && <button type="button" className="admin-icon-btn" onClick={() => act(() => recruitmentApi.setAssessmentStatus(a.id, 'archived'), `Archived "${a.title}".`)}>Archive</button>}
                    {canWrite && a.status === 'archived' && <button type="button" className="admin-icon-btn act-publish" onClick={() => act(() => recruitmentApi.setAssessmentStatus(a.id, 'published'), `Re-opened "${a.title}".`)}>Re-open</button>}
                    {canWrite && (
                      <button
                        type="button"
                        className="admin-icon-btn"
                        onClick={async () => {
                          const res = await act(() => recruitmentApi.copyAssessment(a.id), 'Copied as a new draft.');
                          if (res?.data?.id) navigate(`/admin/assessments/${res.data.id}`);
                        }}
                      >
                        Copy
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PermissionGuard>
  );
}

const blankQuestion = () => ({ text: '', marks: 1, options: [{ text: '', isCorrect: true }, { text: '', isCorrect: false }] });
const EMPTY = { title: '', topic: '', instructions: '', durationMinutes: 20, passPercent: 50, questions: [blankQuestion()] };

export function AssessmentEditor() {
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState('draft');
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const readOnly = !hasPermission('applications.update') || status !== 'draft';

  useEffect(() => {
    if (!id) return;
    recruitmentApi
      .getAssessment(id)
      .then((res) => {
        const a = res.data;
        setStatus(a.status);
        setForm({ title: a.title, topic: a.topic || '', instructions: a.instructions || '', durationMinutes: a.durationMinutes, passPercent: a.passPercent, questions: a.questions.length ? a.questions : [blankQuestion()] });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const setQ = (qi, patch) => setForm((f) => ({ ...f, questions: f.questions.map((q, i) => (i === qi ? { ...q, ...patch } : q)) }));
  const setOpt = (qi, oi, patch) => setQ(qi, { options: form.questions[qi].options.map((o, i) => (i === oi ? { ...o, ...patch } : patch.isCorrect ? { ...o, isCorrect: false } : o)) });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = {
      ...form,
      durationMinutes: Number(form.durationMinutes),
      passPercent: Number(form.passPercent),
      // Blank questions and options are dropped rather than refused.
      questions: form.questions
        .filter((q) => q.text.trim())
        .map((q) => ({ text: q.text, marks: Number(q.marks) || 1, options: q.options.filter((o) => o.text.trim()) })),
    };
    try {
      const res = id ? await recruitmentApi.updateAssessment(id, body) : await recruitmentApi.createAssessment(body);
      toast.success('Assessment saved.');
      navigate(`/admin/assessments/${res.data.id}`, { replace: true });
    } catch (err) {
      const field = err.data?.error?.fields?.[0];
      setError(field ? `${field.path}: ${field.message}` : err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ShimmerPanel />;

  return (
    <PermissionGuard permission="applications.read">
      <h1>{id ? form.title || 'Assessment' : 'New assessment'}</h1>
      <p className="page-sub">
        {readOnly && status !== 'draft'
          ? `This assessment is ${status}; its questions are fixed so every candidate sits the same paper. Copy it from the list to make changes.`
          : 'Multiple choice: mark exactly one correct option per question. Candidates never see which one.'}
      </p>
      {error && <div className="admin-alert error">{error}</div>}

      <form className="admin-card admin-form" onSubmit={save}>
        <fieldset disabled={readOnly}>
          <div className="recruit-row">
            <label>Title<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label>Role or skill<input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Python trainer" /></label>
            <label>Minutes<input type="number" min="1" max="240" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} /></label>
            <label>Pass mark (%)<input type="number" min="0" max="100" value={form.passPercent} onChange={(e) => setForm({ ...form, passPercent: e.target.value })} /></label>
          </div>
          <label className="recruit-form">Instructions for candidates
            <textarea rows={4} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Rules, what is allowed, how long it takes." />
          </label>

          <h2 className="admin-section-title" style={{ marginTop: 18 }}>Questions</h2>
          {form.questions.map((q, qi) => (
            <div key={qi} className="assess-question">
              <div className="recruit-row">
                <label style={{ flex: '4 1 300px' }}>Question {qi + 1}<textarea rows={2} value={q.text} onChange={(e) => setQ(qi, { text: e.target.value })} /></label>
                <label style={{ flex: '0 1 90px' }}>Marks<input type="number" min="1" max="100" value={q.marks} onChange={(e) => setQ(qi, { marks: e.target.value })} /></label>
              </div>
              {q.options.map((o, oi) => (
                <div key={oi} className="assess-option">
                  <input type="radio" name={`correct-${qi}`} checked={o.isCorrect} onChange={() => setOpt(qi, oi, { isCorrect: true })} aria-label={`Option ${oi + 1} is correct`} />
                  <input type="text" value={o.text} onChange={(e) => setOpt(qi, oi, { text: e.target.value })} placeholder={`Option ${oi + 1}`} />
                  {!readOnly && q.options.length > 2 && <button type="button" className="admin-icon-btn danger" onClick={() => setQ(qi, { options: q.options.filter((_, i) => i !== oi) })}>Remove</button>}
                </div>
              ))}
              {!readOnly && (
                <div className="actions">
                  {q.options.length < 8 && <button type="button" className="admin-icon-btn" onClick={() => setQ(qi, { options: [...q.options, { text: '', isCorrect: false }] })}>+ Option</button>}
                  {form.questions.length > 1 && <button type="button" className="admin-icon-btn danger" onClick={() => setForm({ ...form, questions: form.questions.filter((_, i) => i !== qi) })}>Remove question</button>}
                </div>
              )}
            </div>
          ))}
          {!readOnly && <button type="button" className="admin-outline-btn" onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}>+ Add question</button>}
        </fieldset>
        <div className="actions" style={{ marginTop: 16 }}>
          {!readOnly && <button type="submit" className="admin-btn" disabled={saving}>{saving ? 'Saving...' : 'Save draft'}</button>}
          <Link to="/admin/assessments" className="admin-outline-btn">Back to assessments</Link>
        </div>
      </form>
    </PermissionGuard>
  );
}
