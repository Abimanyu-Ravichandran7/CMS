/**
 * Guided two-step bulk import for Enquiries, Students, Courses, Admissions and Expenses:
 *   1. Upload CSV / Excel (.xlsx) or download ready templates with Field Guide
 *   2. Map columns (auto-matched + manual overrides), set optional fallback defaults,
 *      choose workbook sheet, filter valid/problem/duplicate rows, and confirm import.
 */

import {
  BATCH_TIMINGS,
  FEE_PLAN_TYPES,
  LEAD_PRIORITIES,
  PAYMENT_METHODS,
  type ImportEntity,
  type ImportPreview,
  type ImportResult,
} from '@ims/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Download,
  FileSpreadsheet,
  FileUp,
  RefreshCw,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Input';
import { Checkbox, Switch } from '@/components/ui/Toggle';
import { api, fetchFile, saveBlob, upload } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toastError } from '@/lib/forms';
import { humanize, number } from '@/utils/format';
import { toOptions, useCourses, useLookup, useUserOptions } from '../shared/hooks';

const ENTITY_META: Record<
  ImportEntity,
  {
    title: string;
    noun: string;
    requiredHint: string;
    optionalHint: string;
    previewColumns: { key: string; label: string }[];
    invalidateKeys: string[][];
  }
> = {
  leads: {
    title: 'Enquiries & leads',
    noun: 'enquiries',
    requiredHint: 'Name, Phone, and Source (or choose a fallback default source after uploading)',
    optionalHint: 'Email, Enquiry date (defaults to today), Course, Year of passing, Batch timing, Counsellor, Follow-up date, Priority, Campaign, Notes',
    previewColumns: [
      { key: 'name', label: 'Name' },
      { key: 'phone', label: 'Phone' },
      { key: 'sourceName', label: 'Source' },
      { key: 'courseName', label: 'Course' },
      { key: 'campaignName', label: 'Campaign / Role' },
      { key: 'yearOfPassing', label: 'Year of passing' },
      { key: 'batchTiming', label: 'Batch timing' },
    ],
    invalidateKeys: [['leads'], ['dashboard']],
  },
  students: {
    title: 'Students',
    noun: 'students',
    requiredHint: 'Full name and Phone',
    optionalHint: 'Email, Gender, Date of birth, Qualification, Year of passing, Address, City, State, PIN code, Guardian name & phone, Emergency contact, Status, Notes',
    previewColumns: [
      { key: 'fullName', label: 'Full name' },
      { key: 'phone', label: 'Phone' },
      { key: 'email', label: 'Email' },
      { key: 'qualification', label: 'Qualification' },
      { key: 'yearOfPassing', label: 'Passing year' },
      { key: 'city', label: 'City' },
    ],
    invalidateKeys: [['students'], ['dashboard']],
  },
  courses: {
    title: 'Courses',
    noun: 'courses',
    requiredHint: 'Course code, Course name, and Standard fee (Rs)',
    optionalHint: 'Default admission fee, Default instalments, Duration (weeks), Placement track (technical / non_technical / both), Modules, Description, Active',
    previewColumns: [
      { key: 'code', label: 'Code' },
      { key: 'name', label: 'Course name' },
      { key: 'standardFeeDisplay', label: 'Standard fee' },
      { key: 'durationWeeks', label: 'Weeks' },
      { key: 'placementTrack', label: 'Track' },
    ],
    invalidateKeys: [['courses']],
  },
  admissions: {
    title: 'Admissions',
    noun: 'admissions',
    requiredHint: 'Student name & Phone (or existing Student code) and Course (or pick a default course after uploading)',
    optionalHint: 'Email, Admission date (defaults to today), List fee, Discount, Admission fee required, Fee plan type, Instalment count, First due date, Counsellor, Notes',
    previewColumns: [
      { key: 'studentName', label: 'Student' },
      { key: 'phone', label: 'Phone' },
      { key: 'courseName', label: 'Course' },
      { key: 'admissionDate', label: 'Admitted' },
      { key: 'agreedFeeDisplay', label: 'Agreed fee' },
      { key: 'planLabel', label: 'Fee plan' },
    ],
    invalidateKeys: [['admissions'], ['students'], ['instalments'], ['dashboard']],
  },
  expenses: {
    title: 'Expenses',
    noun: 'expenses',
    requiredHint: 'Category (or choose a fallback category after uploading), Description, and Amount (Rs)',
    optionalHint: 'Expense date (defaults to today), Paid by method (cash, upi, bank_transfer, card, cheque), Payee / vendor, Reference number',
    previewColumns: [
      { key: 'expenseDate', label: 'Date' },
      { key: 'categoryName', label: 'Category' },
      { key: 'description', label: 'Description' },
      { key: 'amountDisplay', label: 'Amount' },
      { key: 'paymentMethod', label: 'Paid by' },
      { key: 'payee', label: 'Payee' },
    ],
    invalidateKeys: [['expenses'], ['dashboard']],
  },
};

type RowFilter = 'all' | 'ready' | 'errors' | 'duplicates';

interface PreviewDefaults {
  sourceId: string;
  courseId: string;
  counsellorId: string;
  batchTiming: string;
  priority: string;
  categoryId: string;
  paymentMethod: string;
  planType: string;
}

const EMPTY_DEFAULTS: PreviewDefaults = {
  sourceId: '',
  courseId: '',
  counsellorId: '',
  batchTiming: '',
  priority: '',
  categoryId: '',
  paymentMethod: '',
  planType: '',
};

export function ImportDialog({
  entity,
  open,
  onOpenChange,
}: {
  entity: ImportEntity;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [allowDuplicates, setAllowDuplicates] = useState(false);
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const [showMapper, setShowMapper] = useState(false);
  const [sheetName, setSheetName] = useState<string>('');
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [defaults, setDefaults] = useState<PreviewDefaults>(EMPTY_DEFAULTS);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [previewPage, setPreviewPage] = useState(1);

  const sources = useLookup('lead-sources');
  const categories = useLookup('expense-categories');
  const courses = useCourses(false, open && (entity === 'leads' || entity === 'admissions'));
  const people = useUserOptions();

  const meta = ENTITY_META[entity];

  useEffect(() => {
    if (open) {
      setUploadedFile(null);
      setPreview(null);
      setResult(null);
      setSelected(new Set());
      setAllowDuplicates(false);
      setRowFilter('all');
      setShowMapper(false);
      setSheetName('');
      setMapping({});
      setDefaults(EMPTY_DEFAULTS);
      setPreviewPage(1);
    }
  }, [open, entity]);

  const parse = useMutation({
    mutationFn: (vars: { file: File; sheet?: string; map?: Record<string, string | null>; defs?: PreviewDefaults }) => {
      const form = new FormData();
      form.set('file', vars.file);
      if (vars.sheet) form.set('sheetName', vars.sheet);
      if (vars.map && Object.keys(vars.map).length > 0) form.set('mapping', JSON.stringify(vars.map));
      const cleanDefaults = Object.fromEntries(Object.entries(vars.defs ?? EMPTY_DEFAULTS).filter(([, v]) => v !== ''));
      if (Object.keys(cleanDefaults).length > 0) form.set('defaults', JSON.stringify(cleanDefaults));
      return upload<ImportPreview>(`/import/${entity}/preview`, form);
    },
    onSuccess: (p, vars) => {
      setUploadedFile(vars.file);
      setPreview(p);
      setSheetName(p.sheetName ?? '');
      const nextMap: Record<string, string | null> = {};
      for (const col of p.detectedColumns) nextMap[String(col.index)] = col.mappedField;
      setMapping(nextMap);
      setSelected(new Set(p.rows.filter((r) => r.errors.length === 0 && r.duplicates.length === 0).map((r) => r.row)));
      setPreviewPage(1);
      if (p.missingRequired.length > 0) setShowMapper(true);
    },
    onError: (e) => toastError(e),
  });

  const commit = useMutation({
    mutationFn: () =>
      api.post<ImportResult>(`/import/${entity}/commit`, {
        token: preview!.token,
        rows: [...selected],
        allowDuplicates,
      }),
    onSuccess: (r) => {
      setResult(r);
      for (const key of meta.invalidateKeys) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      toast.success(`Imported ${r.created} ${meta.noun}`);
    },
    onError: (e) => toastError(e),
  });

  const downloadTemplate = useMutation({
    mutationFn: ({ format, preset }: { format: 'xlsx' | 'csv'; preset?: 'standard' | 'indeed' }) =>
      fetchFile(`/import/${entity}/template?format=${format}${preset === 'indeed' ? '&preset=indeed' : ''}`, {
        fallbackName: preset === 'indeed' ? `leads-indeed-import-template.${format}` : `${entity}-import-template.${format}`,
      }),
    onSuccess: saveBlob,
    onError: (e) => toastError(e),
  });

  const importable = useMemo(
    () => (preview ? preview.rows.filter((r) => r.errors.length === 0 && (allowDuplicates || r.duplicates.length === 0)) : []),
    [preview, allowDuplicates],
  );
  const chosen = importable.filter((r) => selected.has(r.row)).length;

  const visibleRows = useMemo(() => {
    if (!preview) return [];
    switch (rowFilter) {
      case 'ready':
        return preview.rows.filter((r) => r.errors.length === 0 && (allowDuplicates || r.duplicates.length === 0));
      case 'errors':
        return preview.rows.filter((r) => r.errors.length > 0);
      case 'duplicates':
        return preview.rows.filter((r) => r.duplicates.length > 0);
      default:
        return preview.rows;
    }
  }, [preview, rowFilter, allowDuplicates]);

  const PAGE_SIZE = 100;
  const totalPreviewPages = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const clampedPage = Math.min(previewPage, totalPreviewPages);
  const pagedRows = useMemo(
    () => visibleRows.slice((clampedPage - 1) * PAGE_SIZE, clampedPage * PAGE_SIZE),
    [visibleRows, clampedPage],
  );

  const toggle = (row: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(row)) n.delete(row);
      else n.add(row);
      return n;
    });

  const rerunPreview = (nextSheet = sheetName, nextMap = mapping, nextDefs = defaults) => {
    if (!uploadedFile) return;
    parse.mutate({ file: uploadedFile, sheet: nextSheet || undefined, map: nextMap, defs: nextDefs });
  };

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={`Import ${meta.title}`}
        description={
          result
            ? 'Import finished'
            : preview
              ? `${preview.fileName}${preview.sheetName ? ` (${preview.sheetName})` : ''}: review columns and rows before saving`
              : `Upload any Excel (.xlsx) or CSV (.csv) spreadsheet of ${meta.noun}. Nothing is saved until you review and confirm.`
        }
        size="xl"
        dismissible={!commit.isPending}
        footer={
          result ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : preview ? (
            <>
              <Button variant="ghost" onClick={() => { setPreview(null); setUploadedFile(null); }}>
                Choose another file
              </Button>
              <Button loading={commit.isPending} disabled={chosen === 0 || parse.isPending} onClick={() => commit.mutate()}>
                Import {number(chosen)} row{chosen === 1 ? '' : 's'}
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          )
        }
      >
        {result ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-surface-raised p-4">
              <CircleCheck aria-hidden className="size-6 text-success shrink-0" />
              <div>
                <p className="font-medium text-fg">
                  Created {number(result.created)} {meta.noun}
                  {result.skipped > 0 ? ` · skipped ${number(result.skipped)}` : ''}
                </p>
                {result.codes.length > 0 && (
                  <p className="mt-1 text-xs text-fg-muted">
                    Saved records are live in the CRM and recorded in the audit log.
                  </p>
                )}
              </div>
            </div>
            {result.codes.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-fg-muted">Created codes ({number(result.codes.length)})</p>
                <div className="flex flex-wrap gap-1.5">
                  {result.codes.slice(0, 18).map((code) => (
                    <Badge key={code} tone="success" className="font-mono">{code}</Badge>
                  ))}
                  {result.codes.length > 18 && <Badge>+{number(result.codes.length - 18)} more</Badge>}
                </div>
              </div>
            )}
            {result.failures.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-medium text-danger">Skipped rows ({number(result.failures.length)})</p>
                <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border p-3 text-sm">
                  {result.failures.map((f) => (
                    <li key={f.row}>
                      <span className="font-medium">Row {f.row}:</span> <span className="text-fg-muted">{f.message}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : !preview ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-border-strong p-8 text-center">
              <FileUp aria-hidden className="size-8 text-fg-subtle" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-fg">Select your Excel (.xlsx) or CSV (.csv) file</p>
                <p className="text-xs text-fg-muted">
                  Already have a live Excel file? Upload it directly — you can adjust column mapping and default values on the next step.
                </p>
              </div>
              <Button loading={parse.isPending} onClick={() => inputRef.current?.click()}>
                Choose Excel or CSV file
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="sr-only"
                aria-label="Import file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) parse.mutate({ file: f });
                  e.target.value = '';
                }}
              />
            </div>

            <div className="space-y-2 rounded-lg border bg-surface-raised p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-fg-muted">Need a blank spreadsheet first?</span>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={downloadTemplate.isPending && downloadTemplate.variables?.format === 'xlsx' && downloadTemplate.variables?.preset !== 'indeed'}
                  onClick={() => downloadTemplate.mutate({ format: 'xlsx', preset: 'standard' })}
                >
                  <FileSpreadsheet aria-hidden className="size-4" /> Excel template (.xlsx)
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={downloadTemplate.isPending && downloadTemplate.variables?.format === 'csv' && downloadTemplate.variables?.preset !== 'indeed'}
                  onClick={() => downloadTemplate.mutate({ format: 'csv', preset: 'standard' })}
                >
                  <Download aria-hidden className="size-4" /> CSV template
                </Button>
                {entity === 'leads' && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={downloadTemplate.isPending && downloadTemplate.variables?.format === 'xlsx' && downloadTemplate.variables?.preset === 'indeed'}
                      onClick={() => downloadTemplate.mutate({ format: 'xlsx', preset: 'indeed' })}
                    >
                      <FileSpreadsheet aria-hidden className="size-4" /> Indeed Format (.xlsx)
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={downloadTemplate.isPending && downloadTemplate.variables?.format === 'csv' && downloadTemplate.variables?.preset === 'indeed'}
                      onClick={() => downloadTemplate.mutate({ format: 'csv', preset: 'indeed' })}
                    >
                      <Download aria-hidden className="size-4" /> Indeed CSV
                    </Button>
                  </>
                )}
              </div>
              {entity === 'leads' && (
                <p className="text-[11px] text-fg-subtle">
                  Supports both the <strong>standard CRM template</strong> and the <strong>12-column Indeed export format</strong> (
                  <code>name, email, phone, status, candidate location, relevant experience, education, job title, job location, date, interest level, source</code>).
                </p>
              )}
            </div>

            <div className="space-y-1 rounded-lg border p-3 text-xs text-fg-muted">
              <p><span className="font-semibold text-fg">Required:</span> {meta.requiredHint}</p>
              <p><span className="font-semibold text-fg">Optional:</span> {meta.optionalHint}</p>
              <p className="text-fg-subtle">Tip: Indian dates like 12/10/2026 (DD/MM/YYYY), YYYY-MM-DD, and Excel date cells are all read automatically. Older .xls files should be saved as .xlsx first.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge>{number(preview.summary.total)} rows</Badge>
              <Badge tone="success">{number(preview.summary.valid)} valid</Badge>
              {preview.summary.invalid > 0 && <Badge tone="danger">{number(preview.summary.invalid)} with errors</Badge>}
              {preview.summary.duplicates > 0 && <Badge tone="warning">{number(preview.summary.duplicates)} possible duplicates</Badge>}

              <Button
                type="button"
                variant={preview.missingRequired.length > 0 ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setShowMapper((v) => !v)}
              >
                <SlidersHorizontal aria-hidden className="size-3.5" />
                Column mapping & defaults
                {showMapper ? <ChevronUp aria-hidden className="size-3.5" /> : <ChevronDown aria-hidden className="size-3.5" />}
              </Button>

              <span className="ml-auto">
                <Switch label="Import possible duplicates too" checked={allowDuplicates} onCheckedChange={(v: boolean) => setAllowDuplicates(v)} />
              </span>
            </div>

            {preview.missingRequired.length > 0 && (
              <div className="rounded-lg border border-warning/40 bg-warning-soft/50 px-3 py-2 text-xs text-fg">
                <strong>Required field(s) not matched yet:</strong> {preview.missingRequired.join(', ')}. Match your Excel columns or set a fallback default below, then click <strong>Apply & refresh preview</strong>.
              </div>
            )}

            {showMapper && (
              <div className="space-y-3 rounded-lg border bg-surface-raised p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-fg">Map Excel columns & fallback defaults</p>
                    <p className="text-fg-subtle">
                      Headers detected on row {preview.headerRow}. Adjust any column or pick defaults for missing columns.
                    </p>
                  </div>
                  {preview.sheetNames.length > 1 && (
                    <label className="flex items-center gap-2">
                      <span className="font-medium text-fg-muted">Sheet:</span>
                      <Select
                        className="h-8 w-44 text-xs"
                        value={sheetName}
                        onChange={(e) => {
                          const next = e.target.value;
                          setSheetName(next);
                          setMapping({});
                          rerunPreview(next, {}, defaults);
                        }}
                        options={preview.sheetNames.map((s) => ({ value: s, label: s }))}
                      />
                    </label>
                  )}
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {preview.detectedColumns.map((col) => (
                    <div key={col.index} className="rounded border bg-surface p-2">
                      <div className="mb-1 flex items-baseline justify-between gap-2">
                        <span className="truncate font-medium text-fg" title={col.header}>{col.header}</span>
                        <span className="truncate text-[11px] text-fg-subtle">{col.samples[0] ? `e.g. ${col.samples[0]}` : 'empty'}</span>
                      </div>
                      <Select
                        aria-label={`Map column ${col.header}`}
                        className="h-8 text-xs"
                        value={mapping[String(col.index)] ?? ''}
                        onChange={(e) => {
                          const val = e.target.value || null;
                          setMapping((prev) => ({ ...prev, [String(col.index)]: val }));
                        }}
                        options={[
                          { value: '', label: 'Skip column' },
                          ...preview.availableFields.map((f) => ({
                            value: f.key,
                            label: `${f.label}${f.required ? ' *' : ''}`,
                          })),
                        ]}
                      />
                    </div>
                  ))}
                </div>

                {(entity === 'leads' || entity === 'admissions' || entity === 'expenses') && (
                  <div className="grid gap-2 border-t pt-2 sm:grid-cols-2 lg:grid-cols-4">
                    {entity === 'leads' && (
                      <>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default lead source (if blank/unmapped)</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.sourceId}
                            onChange={(e) => setDefaults((d) => ({ ...d, sourceId: e.target.value }))}
                            placeholder="None"
                            options={toOptions(sources.data?.filter((s) => s.isActive))}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default course</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.courseId}
                            onChange={(e) => setDefaults((d) => ({ ...d, courseId: e.target.value }))}
                            placeholder="None"
                            options={toOptions(courses.data)}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default batch timing</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.batchTiming}
                            onChange={(e) => setDefaults((d) => ({ ...d, batchTiming: e.target.value }))}
                            placeholder="None"
                            options={BATCH_TIMINGS.map((t) => ({ value: t, label: t }))}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default priority</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.priority}
                            onChange={(e) => setDefaults((d) => ({ ...d, priority: e.target.value }))}
                            placeholder="Medium"
                            options={LEAD_PRIORITIES.map((p) => ({ value: p, label: humanize(p) }))}
                          />
                        </label>
                      </>
                    )}
                    {entity === 'admissions' && (
                      <>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default course (if blank/unmapped)</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.courseId}
                            onChange={(e) => setDefaults((d) => ({ ...d, courseId: e.target.value }))}
                            placeholder="None"
                            options={toOptions(courses.data?.filter((c) => c.isActive))}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default fee plan</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.planType}
                            onChange={(e) => setDefaults((d) => ({ ...d, planType: e.target.value }))}
                            placeholder="Full payment"
                            options={FEE_PLAN_TYPES.map((t) => ({ value: t, label: humanize(t) }))}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default counsellor</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.counsellorId}
                            onChange={(e) => setDefaults((d) => ({ ...d, counsellorId: e.target.value }))}
                            placeholder="None"
                            options={toOptions(people.data)}
                          />
                        </label>
                      </>
                    )}
                    {entity === 'expenses' && (
                      <>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default category (if blank/unmapped)</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.categoryId}
                            onChange={(e) => setDefaults((d) => ({ ...d, categoryId: e.target.value }))}
                            placeholder="None"
                            options={toOptions(categories.data?.filter((c) => c.isActive))}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block font-medium text-fg-muted">Default payment method</span>
                          <Select
                            className="h-8 text-xs"
                            value={defaults.paymentMethod}
                            onChange={(e) => setDefaults((d) => ({ ...d, paymentMethod: e.target.value }))}
                            placeholder="Bank transfer"
                            options={PAYMENT_METHODS.filter((m) => m !== 'finance_disbursement').map((m) => ({ value: m, label: humanize(m) }))}
                          />
                        </label>
                      </>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="button" size="sm" loading={parse.isPending} onClick={() => rerunPreview()}>
                    <RefreshCw aria-hidden className="size-3.5" /> Apply & refresh preview
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex flex-wrap gap-1 rounded-control border bg-surface p-0.5">
                {(['all', 'ready', 'errors', 'duplicates'] as RowFilter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={cn(
                      'rounded px-2.5 py-1 font-medium capitalize transition-colors',
                      rowFilter === f ? 'bg-primary text-white' : 'text-fg-muted hover:text-fg',
                    )}
                    onClick={() => {
                      setRowFilter(f);
                      setPreviewPage(1);
                    }}
                  >
                    {f === 'all' ? 'All rows' : f}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => setSelected(new Set(importable.map((r) => r.row)))}
              >
                Select all ready ({number(importable.length)})
              </button>
              <button type="button" className="text-fg-muted hover:underline" onClick={() => setSelected(new Set())}>
                Clear selection
              </button>
            </div>

            <div className="max-h-[45dvh] overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface-raised text-left text-xs text-fg-subtle uppercase">
                  <tr>
                    <th className="w-10 px-2 py-2"><span className="sr-only">Import</span></th>
                    <th className="px-2 py-2">Row</th>
                    {meta.previewColumns.map((c) => <th key={c.key} className="px-2 py-2 font-medium">{c.label}</th>)}
                    <th className="px-2 py-2 font-medium">Problems & notes</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.map((r) => {
                    const blocked = r.errors.length > 0 || (!allowDuplicates && r.duplicates.length > 0);
                    return (
                      <tr key={r.row} className={cn('border-t align-top', r.errors.length > 0 && 'bg-danger-soft/40')}>
                        <td className="px-2 py-1.5">
                          <Checkbox aria-label={`Import row ${r.row}`} checked={!blocked && selected.has(r.row)} disabled={blocked} onCheckedChange={() => toggle(r.row)} />
                        </td>
                        <td className="px-2 py-1.5 text-fg-subtle tabular-nums">{r.row}</td>
                        {meta.previewColumns.map((c) => (
                          <td key={c.key} className="max-w-48 truncate px-2 py-1.5">
                            {String(r.data[c.key] ?? '') || <span className="text-fg-subtle">—</span>}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-xs">
                          {r.errors.map((e) => <p key={e.field + e.message} className="text-danger">{e.field}: {e.message}</p>)}
                          {r.duplicates.map((d) => (
                            <p key={d.label} className="flex items-center gap-1 text-warning">
                              <TriangleAlert aria-hidden className="size-3 shrink-0" />
                              {d.label}
                            </p>
                          ))}
                        </td>
                      </tr>
                    );
                  })}
                  {pagedRows.length === 0 && (
                    <tr>
                      <td colSpan={meta.previewColumns.length + 3} className="px-4 py-8 text-center text-sm text-fg-muted">
                        No rows in this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {visibleRows.length > PAGE_SIZE && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
                <span>
                  Showing {number((clampedPage - 1) * PAGE_SIZE + 1)}–{number(Math.min(clampedPage * PAGE_SIZE, visibleRows.length))} of {number(visibleRows.length)} rows
                </span>
                <div className="flex items-center gap-1.5">
                  <Button type="button" size="sm" variant="secondary" disabled={clampedPage <= 1} onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}>
                    Previous
                  </Button>
                  <span className="px-1.5 tabular-nums">
                    Page {number(clampedPage)} of {number(totalPreviewPages)}
                  </span>
                  <Button type="button" size="sm" variant="secondary" disabled={clampedPage >= totalPreviewPages} onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}>
                    Next
                  </Button>
                </div>
              </div>
            )}
            <p className="text-xs text-fg-subtle">
              Rows with errors are never imported. Existing records are never deleted or overwritten. Preview expires in 30 minutes.
            </p>
          </div>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
