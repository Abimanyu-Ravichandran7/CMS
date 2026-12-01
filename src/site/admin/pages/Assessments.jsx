import { useCallback, useEffect, useRef, useState } from 'react';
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
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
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

  const publishedCount = items.filter((a) => a.status === 'published').length;
  const draftCount = items.filter((a) => a.status === 'draft').length;
  const submittedCount = items.reduce((sum, a) => sum + (Number(a.submitted) || 0), 0);
  const query = search.trim().toLowerCase();
  const visibleItems = items.filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (!query) return true;
    return `${a.title} ${a.topic || ''}`.toLowerCase().includes(query);
  });

  const statusBadgeClass = (status) => (status === 'published' ? 'green' : status === 'draft' ? 'yellow' : 'grey');

  return (
    <PermissionGuard permission="applications.read">
      <div className="assess-page-head">
        <div>
          <h1>Assessments</h1>
          <p className="page-sub">Online tests sent to job candidates or chosen at Interview Portal sign-in. Graded automatically; staff see full answer breakdowns.</p>
        </div>
        {canWrite && (
          <Link to="/admin/assessments/create" className="admin-btn assess-create-btn">+ New assessment</Link>
        )}
      </div>

      {!loading && !error && (
        <div className="admin-stat-grid assess-stats">
          <div className="admin-stat">
            <div className="num">{items.length}</div>
            <div className="label">Total assessments</div>
          </div>
          <div className="admin-stat">
            <div className="num">{publishedCount}</div>
            <div className="label">Published (live for candidates)</div>
          </div>
          <div className="admin-stat">
            <div className="num">{draftCount}</div>
            <div className="label">Editable drafts</div>
          </div>
          <div className="admin-stat">
            <div className="num">{submittedCount}</div>
            <div className="label">Candidate submissions</div>
          </div>
        </div>
      )}

      <div className="admin-card assess-list-toolbar">
        <div className="assess-status-pills" role="tablist" aria-label="Filter assessments by status">
          {[
            { key: 'all', label: `All (${items.length})` },
            { key: 'published', label: `Published (${publishedCount})` },
            { key: 'draft', label: `Draft (${draftCount})` },
            { key: 'archived', label: `Archived (${items.filter((a) => a.status === 'archived').length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.key}
              className={`assess-filter-pill${statusFilter === tab.key ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="assess-search-wrap">
          <input
            type="search"
            className="assess-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or skill…"
            aria-label="Search assessments"
          />
        </div>
      </div>

      <div className="admin-card assess-table-card">
        <div className="admin-table-wrap">
          <table className="admin-table admin-table--assess">
            <thead>
              <tr>
                <th>Title &amp; module</th>
                <th>Questions</th>
                <th>Duration</th>
                <th>Pass mark</th>
                <th>Sent / done</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? <tr><td colSpan="7"><ShimmerPanel variant="table" header={false} /></td></tr>
              : error ? <tr><td colSpan="7"><ErrorState compact title="Couldn't load assessments" text={error} onRetry={load} /></td></tr>
              : visibleItems.length === 0 ? <tr><td colSpan="7"><EmptyState compact title={items.length === 0 ? 'No assessments yet' : 'No matching assessments'} text={items.length === 0 ? 'Create one, add questions, then publish it to send it to candidates.' : 'Try clearing the search or choosing a different status tab.'} /></td></tr>
              : visibleItems.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link to={`/admin/assessments/${a.id}`} className="assess-row-title">{a.title}</Link>
                    {a.topic && <span className="assess-row-topic">{a.topic}</span>}
                  </td>
                  <td>
                    <strong>{a.questions.length}</strong> Qs
                    <span className="assess-row-meta">{a.totalMarks} marks</span>
                  </td>
                  <td>{a.durationMinutes} min</td>
                  <td>{a.passPercent}%</td>
                  <td>{a.invited} / {a.submitted}</td>
                  <td><span className={`admin-badge ${statusBadgeClass(a.status)}`}>{a.status}</span></td>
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
      </div>
    </PermissionGuard>
  );
}

const blankQuestion = () => ({ text: '', marks: 1, options: [{ text: '', isCorrect: true }, { text: '', isCorrect: false }] });
const EMPTY = { title: '', topic: '', instructions: '', durationMinutes: 20, passPercent: 50, questions: [blankQuestion()] };
const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function buildAssessmentPayload(form) {
  return {
    ...form,
    durationMinutes: Number(form.durationMinutes),
    passPercent: Number(form.passPercent),
    // Blank questions and options are dropped rather than refused.
    questions: form.questions
      .filter((q) => q.text.trim())
      .map((q) => ({ text: q.text, marks: Number(q.marks) || 1, options: q.options.filter((o) => o.text.trim()) })),
  };
}

export function AssessmentEditor() {
  const { id } = useParams();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState('draft');
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState(null);
  const [lastFile, setLastFile] = useState(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);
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

  const handleImportFile = async (file, sheetName) => {
    if (!file) return;
    setImporting(true);
    setError('');
    try {
      const res = await recruitmentApi.importQuestions(file, sheetName);
      const { questions = [], skipped = [], totalRows = 0, sheetName: pickedSheet, sheetNames = [] } = res.data || {};
      setLastFile(file);
      setImportReport({ imported: questions.length, skipped, totalRows, sheetName: pickedSheet, sheetNames, replaceMode: Boolean(sheetName) });
      if (questions.length > 0) {
        setForm((prev) => {
          const existingNonBlank = prev.questions.filter((q) => q.text.trim());
          return { ...prev, questions: [...existingNonBlank, ...questions].slice(0, 200) };
        });
        toast.success(`Added ${questions.length} question${questions.length === 1 ? '' : 's'} from ${file.name}.`);
      } else {
        toast.error('No valid questions found in that spreadsheet. Check the skipped rows note below.');
      }
    } catch (err) {
      setError(err.message || 'Could not import spreadsheet.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await recruitmentApi.downloadQuestionTemplate();
    } catch (err) {
      toast.error(err.message || 'Could not download Excel template.');
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const body = buildAssessmentPayload(form);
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

  const publishDraft = async () => {
    if (!id) return;
    setSaving(true);
    setError('');
    const body = buildAssessmentPayload(form);
    try {
      await recruitmentApi.updateAssessment(id, body);
      await recruitmentApi.setAssessmentStatus(id, 'published');
      setStatus('published');
      toast.success('Assessment saved and published.');
    } catch (err) {
      const field = err.data?.error?.fields?.[0];
      setError(field ? `${field.path}: ${field.message}` : err.message || 'Could not publish.');
    } finally {
      setSaving(false);
    }
  };

  const copyAsDraft = async () => {
    if (!id) return;
    setSaving(true);
    setError('');
    try {
      const res = await recruitmentApi.copyAssessment(id);
      toast.success('Copied as a new editable draft.');
      if (res?.data?.id) navigate(`/admin/assessments/${res.data.id}`);
    } catch (err) {
      setError(err.message || 'Could not copy.');
    } finally {
      setSaving(false);
    }
  };

  const activeQuestionCount = form.questions.filter((q) => q.text.trim()).length;
  const totalMarks = form.questions.reduce((sum, q) => sum + (q.text.trim() ? Number(q.marks) || 1 : 0), 0);
  const statusBadge = status === 'published' ? 'green' : status === 'draft' ? 'yellow' : 'grey';

  if (loading) return <ShimmerPanel />;

  return (
    <PermissionGuard permission="applications.read">
      <div className="assess-page-head">
        <div>
          <div className="assess-editor-kicker">
            <span className={`admin-badge ${statusBadge}`}>{status}</span>
            <span className="assess-summary-chips">
              <span>{activeQuestionCount} questions</span>
              <span>{totalMarks} total marks</span>
              <span>{Number(form.durationMinutes) || 0} min</span>
              <span>{Number(form.passPercent) || 0}% pass</span>
            </span>
          </div>
          <h1>{id ? form.title || 'Assessment' : 'New assessment'}</h1>
          <p className="page-sub">
            {readOnly && status !== 'draft'
              ? `This assessment is ${status}; its questions are locked so every candidate sits the same paper. Copy it as a new draft to edit.`
              : 'Multiple choice: select exactly one correct option per question. Candidates never see answers.'}
          </p>
        </div>
        <Link to="/admin/assessments" className="admin-outline-btn">Back to assessments</Link>
      </div>

      {error && <div className="admin-alert error">{error}</div>}

      <form className="admin-card admin-form assess-editor-form" onSubmit={save}>
        <fieldset className="assess-fieldset" disabled={readOnly}>
          <h2>Assessment Details</h2>
          <div className="assess-meta-grid">
            <div className="field">
              <label htmlFor="assess-title">Title *</label>
              <input id="assess-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Python Assessment" />
            </div>
            <div className="field">
              <label htmlFor="assess-topic">Role or module</label>
              <input id="assess-topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Python / Backend" />
            </div>
            <div className="field">
              <label htmlFor="assess-duration">Duration (minutes)</label>
              <input id="assess-duration" type="number" min="1" max="240" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="assess-pass">Pass mark (%)</label>
              <input id="assess-pass" type="number" min="0" max="100" value={form.passPercent} onChange={(e) => setForm({ ...form, passPercent: e.target.value })} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="assess-instructions">Instructions for candidates</label>
            <textarea id="assess-instructions" rows={3} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} placeholder="Rules, what is allowed, how long it takes." />
          </div>

          <div className="assess-questions-header">
            <h2>Question Bank ({activeQuestionCount} Qs · {totalMarks} marks)</h2>
            {!readOnly && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '14px' }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  style={{ display: 'none' }}
                  aria-label="Import questions from Excel or CSV"
                  onChange={(e) => handleImportFile(e.target.files?.[0])}
                />
                <button type="button" className="admin-outline-btn" disabled={importing} onClick={handleDownloadTemplate}>
                  Download Excel template
                </button>
                <button type="button" className="admin-outline-btn" disabled={importing} onClick={() => fileInputRef.current?.click()}>
                  {importing ? 'Importing…' : 'Import from Excel / CSV'}
                </button>
                <button type="button" className="admin-outline-btn assess-add-q-btn" onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}>
                  + Add question
                </button>
              </div>
            )}
          </div>

          {!readOnly && (
            <p className="page-sub" style={{ marginTop: 0, marginBottom: '14px', fontSize: '13px' }}>
              Excel/CSV columns: <strong>Question</strong>, <strong>Option A</strong>, <strong>Option B</strong>, <em>Option C…H</em>, <strong>Correct Answer</strong> (<code>A/B/C/D</code>, <code>1/2/3/4</code>, or option text), <strong>Marks</strong> (optional, defaults to 1).
            </p>
          )}

          {importReport && (
            <div className={`admin-alert ${importReport.imported > 0 ? 'info' : 'error'}`} style={{ marginBottom: '16px' }}>
              <div>
                <strong>Spreadsheet import ({importReport.sheetName || 'file'}):</strong>{' '}
                added {importReport.imported} question{importReport.imported === 1 ? '' : 's'}
                {importReport.skipped.length > 0 ? `, skipped ${importReport.skipped.length}` : ''}.
              </div>
              {importReport.sheetNames.length > 1 && lastFile && (
                <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span>Sheet:</span>
                  <select
                    value={importReport.sheetName || importReport.sheetNames[0]}
                    onChange={(e) => handleImportFile(lastFile, e.target.value)}
                    disabled={importing}
                    style={{ width: 'auto' }}
                  >
                    {importReport.sheetNames.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>
              )}
              {importReport.skipped.length > 0 && (
                <ul style={{ margin: '8px 0 0 18px', fontSize: '13px' }}>
                  {importReport.skipped.slice(0, 8).map((s, idx) => (
                    <li key={idx}>Row {s.row}: {s.reason}</li>
                  ))}
                  {importReport.skipped.length > 8 && <li>…and {importReport.skipped.length - 8} more</li>}
                </ul>
              )}
            </div>
          )}

          <div className="assess-questions-list">
            {form.questions.map((q, qi) => (
              <section key={qi} className="assess-question" aria-label={`Question ${qi + 1}`}>
                <div className="assess-question__head">
                  <span className="assess-q-num">Q{qi + 1}</span>
                  <label className="assess-marks-field">
                    <span>Marks</span>
                    <input type="number" min="1" max="100" value={q.marks} onChange={(e) => setQ(qi, { marks: e.target.value })} />
                  </label>
                  {!readOnly && form.questions.length > 1 && (
                    <button
                      type="button"
                      className="admin-icon-btn danger assess-q-remove"
                      onClick={() => setForm({ ...form, questions: form.questions.filter((_, i) => i !== qi) })}
                    >
                      Remove question
                    </button>
                  )}
                </div>

                <div className="assess-question__prompt">
                  <label htmlFor={`assess-q-text-${qi}`}>Question prompt</label>
                  <textarea
                    id={`assess-q-text-${qi}`}
                    rows={3}
                    value={q.text}
                    onChange={(e) => setQ(qi, { text: e.target.value })}
                    placeholder="Enter the question statement or code snippet..."
                  />
                </div>

                <div className="assess-options" role="radiogroup" aria-label={`Correct option for Question ${qi + 1}`}>
                  {q.options.map((o, oi) => (
                    <div key={oi} className={`assess-option${o.isCorrect ? ' is-correct' : ''}`}>
                      <span className="assess-option__letter">{OPTION_LETTERS[oi] ?? oi + 1}</span>
                      <label className="assess-option__radio" title="Mark as correct option">
                        <input
                          type="radio"
                          name={`correct-${qi}`}
                          checked={o.isCorrect}
                          onChange={() => setOpt(qi, oi, { isCorrect: true })}
                          aria-label={`Option ${oi + 1} is correct`}
                        />
                        <span>{o.isCorrect ? 'Correct' : 'Mark'}</span>
                      </label>
                      <input
                        type="text"
                        className="assess-option__input"
                        value={o.text}
                        onChange={(e) => setOpt(qi, oi, { text: e.target.value })}
                        placeholder={`Option ${OPTION_LETTERS[oi] ?? oi + 1}`}
                      />
                      {!readOnly && q.options.length > 2 && (
                        <button
                          type="button"
                          className="admin-icon-btn danger assess-option__remove"
                          onClick={() => setQ(qi, { options: q.options.filter((_, i) => i !== oi) })}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!readOnly && q.options.length < 8 && (
                  <div className="assess-question__foot">
                    <button type="button" className="admin-icon-btn" onClick={() => setQ(qi, { options: [...q.options, { text: '', isCorrect: false }] })}>
                      + Option
                    </button>
                  </div>
                )}
              </section>
            ))}
          </div>

          {!readOnly && (
            <div className="assess-add-bottom">
              <button type="button" className="admin-outline-btn" onClick={() => setForm({ ...form, questions: [...form.questions, blankQuestion()] })}>
                + Add another question
              </button>
            </div>
          )}
        </fieldset>

        <div className="assess-editor-actions">
          {!readOnly && <button type="submit" className="admin-btn" disabled={saving}>{saving ? 'Saving...' : 'Save draft'}</button>}
          {id && !readOnly && <button type="button" className="admin-btn success" disabled={saving} onClick={publishDraft}>Publish assessment</button>}
          {id && status !== 'draft' && hasPermission('applications.update') && (
            <button type="button" className="admin-btn" disabled={saving} onClick={copyAsDraft}>Copy as editable draft</button>
          )}
          <Link to="/admin/assessments" className="admin-outline-btn">Back to assessments</Link>
        </div>
      </form>
    </PermissionGuard>
  );
}
