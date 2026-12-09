/**
 * Internship, workshop, webinar and seminar certificates: the old certificate
 * generator (certgen) inside the CRM. Issue them from an Excel sheet (checked
 * first: what will be issued, what is skipped and why) or one at a time;
 * print a batch as one PDF; email each person theirs; revoke a mistake.
 */

import {
  ACTIVITY_CERTIFICATE_KINDS,
  ACTIVITY_CERTIFICATE_LABELS,
  CERTIFICATE_PRINT_PART_SIZE,
  type ActivityCertificateDto,
  type ActivityCertificateKind,
  type ActivityIssueResult,
  type ActivitySheetPreview,
  type CertificateBatchDto,
  type CertificateEmailRunResult,
  type Paginated,
} from '@ims/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Download, FileSpreadsheet, Mail, MoreHorizontal, Pencil, Plus, Printer, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/auth/AuthProvider';
import { DataTable, type Column } from '@/components/data/DataTable';
import { Pagination } from '@/components/data/Pagination';
import { FilterSelect, ResetFilters, SearchInput, Toolbar } from '@/components/data/Toolbar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Input, Select } from '@/components/ui/Input';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/Menu';
import { api, fetchFile, saveBlob, toQuery, upload } from '@/lib/api';
import { toastError } from '@/lib/forms';
import { date, dateTime } from '@/utils/format';
import { useAction, useFieldErrors } from '../campus/api';

const KIND_OPTIONS = ACTIVITY_CERTIFICATE_KINDS.map((k) => ({ value: k, label: ACTIVITY_CERTIFICATE_LABELS[k] }));
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** The columns certgen's sheets use; any order works, and certgen's own sheets work as they are. */
const SAMPLE_SHEET = [
  'Student Name,University/College Name,Department,Attend Date,End Date,Issuance Date,Email,Phone,Certificate Type,Field,Grade,ID',
  'Divya Sree,PSG College of Technology,CSE,01-06-2026,31-07-2026,05-08-2026,divya@example.com,9876543210,Internship,Web Development,A+,STU001',
  'Arun Kumar,Anna University,IT,10-08-2026,,18-08-2026,arun@example.com,,Webinar,AI & ML,,STU002',
].join('\r\n');

function downloadSample() {
  saveBlob({ blob: new Blob([`﻿${SAMPLE_SHEET}\r\n`], { type: 'text/csv' }), fileName: 'certificates-sheet.csv' });
}

async function download(path: string, fallbackName: string) {
  try {
    saveBlob(await fetchFile(path, { fallbackName }));
  } catch (error) {
    toastError(error);
  }
}

function period(c: { startDate: string; endDate: string | null }) {
  return c.endDate ? `${date(c.startDate)} – ${date(c.endDate)}` : date(c.startDate);
}

function EmailBadge({ c }: { c: ActivityCertificateDto }) {
  if (!c.email) return <span className="text-xs text-fg-subtle">No email</span>;
  if (c.emailStatus === 'sent') return <Badge tone="success" dot title={c.emailedAt ? `Sent ${dateTime(c.emailedAt)}` : undefined}>Emailed</Badge>;
  if (c.emailStatus === 'failed') return <Badge tone="danger" dot title={c.emailError ?? undefined}>Not delivered</Badge>;
  return <Badge tone="neutral">Not sent</Badge>;
}

/* ------------------------------------------------------------------ *
 * Email: a few per request, repeated until none remain
 * ------------------------------------------------------------------ */

function useEmailRun() {
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const run = async (body: { batchId?: string; ids?: string[]; resend?: boolean }) => {
    setRunning(true);
    let sent = 0;
    let failed = 0;
    const progress = toast.loading('Emailing certificates…');
    try {
      for (let round = 0; round < 300; round++) {
        const result = await api.post<CertificateEmailRunResult>('/certificates/activities/email', body);
        if (result.transport === 'log' || result.transport === 'disabled') {
          toast.error(
            result.transport === 'log'
              ? 'This server is not set up to send email (EMAIL_TRANSPORT=log), so nothing was sent.'
              : 'Email is turned off on this server (EMAIL_TRANSPORT=disabled), so nothing was sent.',
            { id: progress },
          );
          return;
        }
        sent += result.sent;
        failed += result.failed;
        if (result.remaining > 0 && result.sent + result.failed > 0) {
          toast.loading(`Emailing certificates… ${sent} sent, ${result.remaining} to go`, { id: progress });
          continue;
        }
        break;
      }
      if (sent + failed === 0) toast.info('Nothing to send: every certificate with an email address has been sent.', { id: progress });
      else if (failed === 0) toast.success(`Emailed ${sent} certificate${sent === 1 ? '' : 's'}`, { id: progress });
      else toast.warning(`Emailed ${sent}; ${failed} could not be delivered (see the list).`, { id: progress });
    } catch (error) {
      toast.dismiss(progress);
      toastError(error);
    } finally {
      setRunning(false);
      void queryClient.invalidateQueries({ queryKey: ['certificates', 'activities'] });
    }
  };
  return { run, running };
}

/* ------------------------------------------------------------------ *
 * Issue from an Excel sheet: choose, check, issue
 * ------------------------------------------------------------------ */

function SheetDialog({ open, onOpenChange, onIssued }: { open: boolean; onOpenChange: (o: boolean) => void; onIssued: (r: ActivityIssueResult) => void }) {
  const [batchName, setBatchName] = useState('');
  const [defaultKind, setDefaultKind] = useState<ActivityCertificateKind>('internship');
  const [defaultField, setDefaultField] = useState('');
  const [issuedOn, setIssuedOn] = useState(today());
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ActivitySheetPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const reset = () => {
    setBatchName('');
    setDefaultField('');
    setIssuedOn(today());
    setFile(null);
    setPreview(null);
  };
  const form = () => {
    const data = new FormData();
    data.append('batchName', batchName.trim());
    data.append('defaultKind', defaultKind);
    if (defaultField.trim()) data.append('defaultField', defaultField.trim());
    if (issuedOn) data.append('issuedOn', issuedOn);
    data.append('file', file!);
    return data;
  };
  const check = async () => {
    setBusy(true);
    try {
      setPreview(await upload<ActivitySheetPreview>('/certificates/activities/preview', form()));
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };
  const issue = async () => {
    setBusy(true);
    try {
      const result = await upload<ActivityIssueResult>('/certificates/activities/batches', form());
      onIssued(result);
      reset();
      onOpenChange(false);
    } catch (error) {
      toastError(error);
    } finally {
      setBusy(false);
    }
  };
  const ready = preview?.rows.filter((r) => !r.duplicateOf) ?? [];

  return (
    <DialogRoot open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent
        size="xl"
        dismissible={!busy}
        title="Issue certificates from an Excel sheet"
        description="One row per person. The sheet is checked first: you see exactly what will be issued before anything is."
        footer={
          preview ? (
            <>
              <Button variant="ghost" onClick={() => setPreview(null)} disabled={busy}>Back</Button>
              <Button onClick={() => void issue()} loading={busy} disabled={ready.length === 0}>
                Issue {ready.length} certificate{ready.length === 1 ? '' : 's'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={() => void check()} loading={busy} disabled={!file || !batchName.trim()}>Check the sheet</Button>
            </>
          )
        }
      >
        {!preview ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Batch name" hint="For your list, e.g. “Web Development Internship, Aug 2026”" required>
                <Input value={batchName} onChange={(e) => setBatchName(e.target.value)} maxLength={160} />
              </Field>
              <Field label="Issue date" hint="Printed on each certificate unless the row has its own">
                <Input type="date" value={issuedOn} max={today()} onChange={(e) => setIssuedOn(e.target.value)} />
              </Field>
              <Field label="Type" hint="For rows without a Certificate Type">
                <Select value={defaultKind} onChange={(e) => setDefaultKind(e.target.value as ActivityCertificateKind)} options={KIND_OPTIONS} />
              </Field>
              <Field label="Field (optional)" hint="For rows without a Field, e.g. Web Development">
                <Input value={defaultField} onChange={(e) => setDefaultField(e.target.value)} maxLength={160} />
              </Field>
            </div>
            <div className="rounded-control border border-dashed border-border-strong p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={() => fileInput.current?.click()}>
                  <Upload aria-hidden className="size-4" /> Choose the sheet
                </Button>
                <span className="min-w-0 truncate text-sm text-fg-muted">{file ? file.name : 'Excel (.xlsx) or CSV, up to 2,000 rows'}</span>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  className="sr-only"
                  aria-label="The sheet"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <p className="mt-3 text-xs text-fg-subtle">
                Columns: <strong className="text-fg-muted">Student Name</strong> and <strong className="text-fg-muted">Attend Date</strong> (required), University/College Name, Department,
                End Date, Issuance Date, Email, Phone, Certificate Type, Field, Grade, ID. Dates as DD-MM-YYYY or Excel dates. A row whose email or phone matches a student
                also appears in that student’s portal.{' '}
                <button type="button" className="font-medium text-primary hover:underline" onClick={downloadSample}>Download a sample sheet</button>
              </p>
            </div>
          </div>
        ) : (
          <SheetPreview preview={preview} />
        )}
      </DialogContent>
    </DialogRoot>
  );
}

function SheetPreview({ preview }: { preview: ActivitySheetPreview }) {
  const duplicates = preview.rows.filter((r) => r.duplicateOf);
  const ready = preview.rows.filter((r) => !r.duplicateOf);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge tone="success" dot>{ready.length} ready</Badge>
        {duplicates.length > 0 && <Badge tone="warning" dot>{duplicates.length} already issued</Badge>}
        {preview.skipped.length > 0 && <Badge tone="danger" dot>{preview.skipped.length} cannot be issued</Badge>}
        <span className="text-fg-subtle">{preview.fileName} · {preview.totalRows} rows</span>
      </div>
      <p className="text-xs text-fg-subtle">
        Read as: {Object.entries(preview.columns).map(([header, as]) => `${header} → ${as}`).join(' · ')}
      </p>
      {preview.skipped.length > 0 && (
        <div className="rounded-control border border-danger/30 bg-danger-soft p-3 text-sm">
          <p className="mb-1 font-medium text-danger">Not issued (fix these rows and upload again if they should be):</p>
          <ul className="max-h-32 space-y-0.5 overflow-y-auto text-fg-muted">
            {preview.skipped.map((s) => <li key={s.rowNumber}>Row {s.rowNumber}: {s.reason}</li>)}
          </ul>
        </div>
      )}
      <div className="max-h-[48dvh] overflow-auto rounded-control border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-surface text-left text-xs tracking-wide text-fg-subtle uppercase">
            <tr>
              <th className="px-3 py-2 font-medium">Row</th>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Certificate</th>
              <th className="px-3 py-2 font-medium">Dates</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((r) => (
              <tr key={r.rowNumber} className={r.duplicateOf ? 'border-t opacity-60' : 'border-t'}>
                <td className="px-3 py-2 text-fg-subtle tabular-nums">{r.rowNumber}</td>
                <td className="px-3 py-2">
                  <p className="font-medium text-fg">{r.recipientName}</p>
                  <p className="text-xs text-fg-subtle">{r.institution ?? '—'}</p>
                </td>
                <td className="px-3 py-2 text-fg-muted">{ACTIVITY_CERTIFICATE_LABELS[r.kind]}{r.field ? ` · ${r.field}` : ''}</td>
                <td className="px-3 py-2 text-fg-muted">{period(r)}<p className="text-xs text-fg-subtle">Issued {date(r.issuedOn)}</p></td>
                <td className="px-3 py-2 text-fg-muted">{r.email ?? '—'}</td>
                <td className="px-3 py-2 text-xs">
                  {r.duplicateOf && <p className="font-medium text-warning">Already issued ({r.duplicateOf}): skipped</p>}
                  {r.student && <p className="text-success">CRM student {r.student.code}: shows in their portal</p>}
                  {r.notes.map((n) => <p key={n} className="text-fg-muted">{n}</p>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * One certificate, typed in
 * ------------------------------------------------------------------ */

const EMPTY = { recipientName: '', institution: '', department: '', kind: 'internship' as ActivityCertificateKind, field: '', grade: 'A+', startDate: '', endDate: '', issuedOn: '', email: '', externalId: '' };

function OneDialog({
  open,
  editing,
  onOpenChange,
}: {
  open: boolean;
  editing: ActivityCertificateDto | null;
  onOpenChange: (o: boolean) => void;
}) {
  const [values, setValues] = useState({ ...EMPTY, issuedOn: today() });
  const fieldErrors = useFieldErrors();

  useEffect(() => {
    if (!open) return;
    fieldErrors.clear();
    if (editing) {
      setValues({
        recipientName: editing.recipientName,
        institution: editing.institution ?? '',
        department: editing.department ?? '',
        kind: editing.kind,
        field: editing.field ?? '',
        grade: editing.grade ?? '',
        startDate: editing.startDate,
        endDate: editing.endDate ?? '',
        issuedOn: editing.issuedOn,
        email: editing.email ?? '',
        externalId: editing.externalId ?? '',
      });
    } else {
      setValues({ ...EMPTY, issuedOn: today() });
    }
  }, [open, editing]);

  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const save = useAction(
    (body: typeof values) =>
      editing
        ? api.patch<ActivityCertificateDto>(`/certificates/activities/${editing.id}`, body)
        : api.post<ActivityCertificateDto>('/certificates/activities', body),
    {
      invalidate: [['certificates', 'activities']],
      success: (c) => (editing ? `Updated ${c.referenceNumber}` : `Issued ${c.referenceNumber} to ${c.recipientName}`),
      silentErrors: true,
      onDone: () => {
        setValues({ ...EMPTY, issuedOn: today() });
        fieldErrors.clear();
        onOpenChange(false);
      },
    },
  );
  const submit = () => save.mutate(values, { onError: (error) => fieldErrors.capture(error) });
  const err = fieldErrors.errors;
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        title={editing ? `Edit ${editing.referenceNumber}` : 'Issue one certificate'}
        description={
          editing
            ? 'Changes apply immediately to the generated PDF and public verification page.'
            : 'For one person: it gets the next reference and is ready to download or email.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button loading={save.isPending} disabled={!values.recipientName.trim() || !values.startDate} onClick={submit}>
              {editing ? 'Save changes' : 'Issue certificate'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name, as printed" required error={err.recipientName}><Input value={values.recipientName} onChange={set('recipientName')} maxLength={160} /></Field>
          <Field label="College or university" error={err.institution}><Input value={values.institution} onChange={set('institution')} maxLength={200} /></Field>
          <Field label="Department" hint="Printed on Internship template (e.g. CSE)" error={err.department}><Input value={values.department} onChange={set('department')} maxLength={160} /></Field>
          <Field label="Type" required><Select value={values.kind} onChange={set('kind')} options={KIND_OPTIONS} /></Field>
          <Field label="Field / Internship domain" hint="e.g. Web Development" error={err.field}><Input value={values.field} onChange={set('field')} maxLength={160} /></Field>
          <Field label="Grade" hint="Printed on Internship template (e.g. A+)" error={err.grade}><Input value={values.grade} onChange={set('grade')} maxLength={40} /></Field>
          <Field label={values.kind === 'internship' ? 'Start date' : 'Date attended'} required error={err.startDate}><Input type="date" max={today()} value={values.startDate} onChange={set('startDate')} /></Field>
          <Field label="End date" hint="Internships and multi-day events" error={err.endDate}><Input type="date" max={today()} value={values.endDate} onChange={set('endDate')} /></Field>
          <Field label="Issue date" error={err.issuedOn}><Input type="date" max={today()} value={values.issuedOn} onChange={set('issuedOn')} /></Field>
          <Field label="Email" hint="To email the certificate" error={err.email}><Input type="email" value={values.email} onChange={set('email')} /></Field>
          <Field label="ID (optional)" hint="Printed as Student ID Number" error={err.externalId}><Input value={values.externalId} onChange={set('externalId')} maxLength={60} /></Field>
        </div>
      </DialogContent>
    </DialogRoot>
  );
}

/* ------------------------------------------------------------------ *
 * Batches and the list
 * ------------------------------------------------------------------ */

function Batches({ batches, active, onSelect, onEmail, emailing }: { batches: CertificateBatchDto[]; active: string; onSelect: (id: string) => void; onEmail: (b: CertificateBatchDto) => void; emailing: boolean }) {
  if (batches.length === 0) return null;
  return (
    <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {batches.slice(0, 6).map((b) => (
        <Card key={b.id} className={active === b.id ? 'border-primary/60' : undefined}>
          <div className="space-y-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <button type="button" className="min-w-0 text-left" onClick={() => onSelect(active === b.id ? '' : b.id)}>
                <p className="truncate text-sm font-medium text-fg hover:text-primary">{b.name}</p>
                <p className="text-xs text-fg-subtle">{ACTIVITY_CERTIFICATE_LABELS[b.kind]}{b.field ? ` · ${b.field}` : ''} · {dateTime(b.createdAt)}</p>
              </button>
              {active === b.id && <Badge tone="primary">Showing</Badge>}
            </div>
            <p className="text-xs text-fg-muted">
              {b.issued} issued{b.revoked ? ` · ${b.revoked} revoked` : ''} · {b.emailed}/{b.withEmail} emailed
            </p>
            <div className="flex flex-wrap gap-1">
              {b.issued <= CERTIFICATE_PRINT_PART_SIZE ? (
                <Button size="sm" variant="secondary" onClick={() => void download(`/certificates/activities/batches/${b.id}/file`, `${b.name}.pdf`)} disabled={b.issued === 0}>
                  <Printer aria-hidden className="size-3.5" /> Print all
                </Button>
              ) : (
                // A big batch prints in parts of 300, so each PDF is quick to make.
                <Menu>
                  <MenuTrigger asChild>
                    <Button size="sm" variant="secondary"><Printer aria-hidden className="size-3.5" /> Print…</Button>
                  </MenuTrigger>
                  <MenuContent align="start">
                    {Array.from({ length: Math.ceil(b.issued / CERTIFICATE_PRINT_PART_SIZE) }, (_, i) => (
                      <MenuItem key={i} icon={<Printer />} onSelect={() => void download(`/certificates/activities/batches/${b.id}/file?part=${i + 1}`, `${b.name}-part-${i + 1}.pdf`)}>
                        Certificates {i * CERTIFICATE_PRINT_PART_SIZE + 1}–{Math.min((i + 1) * CERTIFICATE_PRINT_PART_SIZE, b.issued)}
                      </MenuItem>
                    ))}
                  </MenuContent>
                </Menu>
              )}
              <Button size="sm" variant="secondary" onClick={() => onEmail(b)} disabled={emailing || b.emailed >= b.withEmail}>
                <Mail aria-hidden className="size-3.5" /> Email {Math.max(b.withEmail - b.emailed, 0)}
              </Button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ActivityCertificatesPanel() {
  const { can } = useAuth();
  const canIssue = can('certificates:issue');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [batchId, setBatchId] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [oneOpen, setOneOpen] = useState(false);
  const [editing, setEditing] = useState<ActivityCertificateDto | null>(null);
  const [deleting, setDeleting] = useState<ActivityCertificateDto | null>(null);
  const [revoking, setRevoking] = useState<ActivityCertificateDto | null>(null);
  const email = useEmailRun();

  const query = { q: q || undefined, kind: kind || undefined, status: status || undefined, batchId: batchId || undefined, page, limit };
  const list = useQuery({
    queryKey: ['certificates', 'activities', 'list', query],
    queryFn: () => api.get<Paginated<ActivityCertificateDto>>(`/certificates/activities${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
  const batches = useQuery({ queryKey: ['certificates', 'activities', 'batches'], queryFn: () => api.get<CertificateBatchDto[]>('/certificates/activities/batches') });

  const revoke = useAction(({ id, reason }: { id: string; reason: string }) => api.post<ActivityCertificateDto>(`/certificates/activities/${id}/revoke`, { reason }), {
    invalidate: [['certificates', 'activities']],
    success: (c) => `Revoked ${c.referenceNumber}`,
    onDone: () => setRevoking(null),
  });

  const remove = useAction((id: string) => api.delete(`/certificates/activities/${id}`), {
    invalidate: [['certificates', 'activities']],
    success: 'Certificate deleted',
    onDone: () => setDeleting(null),
  });

  const filtered = Boolean(q || kind || status || batchId);
  const resetFilters = () => {
    setQ('');
    setKind('');
    setStatus('');
    setBatchId('');
    setPage(1);
  };

  const columns: Column<ActivityCertificateDto>[] = [
    {
      id: 'name',
      header: 'Name',
      hideable: false,
      cell: (c) => (
        <div>
          <p className="font-medium text-fg">{c.recipientName}</p>
          <p className="text-xs text-fg-subtle">{c.institution ?? '—'}{c.studentCode ? ` · student ${c.studentCode}` : ''}</p>
        </div>
      ),
    },
    { id: 'kind', header: 'Certificate', cell: (c) => <div><p className="text-fg-muted">{ACTIVITY_CERTIFICATE_LABELS[c.kind]}</p><p className="text-xs text-fg-subtle">{c.field ?? ''}</p></div> },
    { id: 'dates', header: 'Attended', cell: (c) => <span className="text-fg-muted">{period(c)}</span> },
    { id: 'issued', header: 'Issued', cell: (c) => <span className="text-fg-muted">{date(c.issuedOn)}</span> },
    { id: 'ref', header: 'Reference', cell: (c) => <span className="font-mono text-sm">{c.referenceNumber}</span> },
    { id: 'email', header: 'Email', cell: (c) => <EmailBadge c={c} /> },
    {
      id: 'status',
      header: 'Status',
      cell: (c) => (c.status === 'issued' ? <Badge tone="success" dot>Issued</Badge> : <Badge tone="danger" dot title={c.revokeReason ?? undefined}>Revoked</Badge>),
    },
    { id: 'batch', header: 'Batch', defaultHidden: true, cell: (c) => <span className="text-xs text-fg-muted">{c.batchName ?? 'Single'}</span> },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      hideable: false,
      align: 'right',
      cell: (c) => (
        <div className="flex justify-end gap-1">
          {c.status === 'issued' && (
            <Button variant="ghost" size="icon" aria-label={`Download ${c.referenceNumber}`} onClick={() => void download(`/certificates/activities/${c.id}/file`, `${c.referenceNumber}.pdf`)}>
              <Download aria-hidden className="size-4" />
            </Button>
          )}
          {canIssue && (
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`Actions for ${c.recipientName}`}><MoreHorizontal aria-hidden className="size-4" /></Button>
              </MenuTrigger>
              <MenuContent>
                {c.status === 'issued' && c.email && (
                  <MenuItem icon={<Mail />} disabled={email.running} onSelect={() => void email.run({ ids: [c.id], resend: c.emailStatus !== 'not_sent' })}>
                    {c.emailStatus === 'not_sent' ? 'Email it' : 'Email it again'}
                  </MenuItem>
                )}
                {c.status === 'issued' && <MenuItem icon={<Pencil />} onSelect={() => setEditing(c)}>Edit</MenuItem>}
                {c.status === 'issued' && <MenuItem icon={<X />} tone="danger" onSelect={() => setRevoking(c)}>Revoke…</MenuItem>}
                <MenuItem icon={<Trash2 />} tone="danger" onSelect={() => setDeleting(c)}>Delete</MenuItem>
              </MenuContent>
            </Menu>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-fg-muted">
          For anyone who did an internship, workshop, webinar or seminar with you, students or not. Each has a reference and a QR code that opens the public check.
        </p>
        {canIssue && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setOneOpen(true)}><Plus aria-hidden className="size-4" /> Issue one</Button>
            <Button onClick={() => setSheetOpen(true)}><FileSpreadsheet aria-hidden className="size-4" /> Issue from Excel</Button>
          </div>
        )}
      </div>

      <Batches
        batches={batches.data ?? []}
        active={batchId}
        emailing={email.running}
        onSelect={(id) => { setBatchId(id); setPage(1); }}
        onEmail={(b) => void email.run({ batchId: b.id })}
      />

      <Toolbar>
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Name, college, email or reference" />
        <FilterSelect label="Type" value={kind} onChange={(v) => { setKind(v); setPage(1); }} options={KIND_OPTIONS} />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: 'issued', label: 'Issued' }, { value: 'revoked', label: 'Revoked' }]} />
        <FilterSelect label="Batch" value={batchId} onChange={(v) => { setBatchId(v); setPage(1); }} options={(batches.data ?? []).map((b) => ({ value: b.id, label: b.name }))} />
        <ResetFilters onReset={resetFilters} disabled={!filtered} />
      </Toolbar>

      <DataTable
        caption="Internship, workshop, webinar and seminar certificates"
        columns={columns}
        rows={list.data?.items}
        rowKey={(c) => c.id}
        loading={list.isPending}
        fetching={list.isFetching}
        error={list.error}
        empty={
          <EmptyState
            icon={Award}
            title={filtered ? 'No certificates match' : 'No certificates yet'}
            description={filtered ? 'Change or clear the filters.' : 'Issue them from an Excel sheet (certgen’s sheets work as they are) or one at a time.'}
          />
        }
      />
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} limit={list.data.limit} onPageChange={setPage} onLimitChange={(l) => { setLimit(l); setPage(1); }} />}

      <SheetDialog
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onIssued={(r) => {
          toast.success(`Issued ${r.issued} certificate${r.issued === 1 ? '' : 's'}${r.duplicates ? `; ${r.duplicates} already had one` : ''}${r.skipped ? `; ${r.skipped} rows skipped` : ''}`);
          setBatchId(r.batch.id);
          setPage(1);
        }}
      />
      <OneDialog open={oneOpen || Boolean(editing)} editing={editing} onOpenChange={(o) => { if (!o) { setOneOpen(false); setEditing(null); } }} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.referenceNumber ?? 'this certificate'}?`}
        description={`${deleting?.recipientName ?? ''}’s certificate will be permanently removed.`}
        confirmLabel="Delete certificate"
        tone="danger"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
      <ConfirmDialog
        open={Boolean(revoking)}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={`Revoke ${revoking?.referenceNumber}?`}
        description={`${revoking?.recipientName}’s certificate stops being valid: the public check will say it was revoked, and it can no longer be downloaded. This cannot be undone.`}
        confirmLabel="Revoke"
        tone="danger"
        requireReason
        reasonLabel="Reason (kept in the audit history)"
        loading={revoke.isPending}
        onConfirm={(reason) => revoking && revoke.mutate({ id: revoking.id, reason })}
      />
    </>
  );
}
