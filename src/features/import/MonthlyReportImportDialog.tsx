/**
 * Guided Monthly Report Excel/CSV importer:
 *   1. Upload a multi-sheet Monthly Report workbook (including Reports -> Excel exports)
 *      or download the ready multi-sheet Monthly Report .xlsx template.
 *   2. Review auto-detected sections (Admissions, Payments, Enquiries, Expenses),
 *      adjust column mappings or fallback defaults, choose rows per sheet, and commit.
 */

import {
  FEE_PLAN_TYPES,
  PAYMENT_METHODS,
  type MonthlyReportImportPreview,
  type MonthlyReportImportResult,
  type MonthlyReportSectionId,
  type MonthlyReportSectionPreview,
} from '@ims/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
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

const SECTION_META: Record<
  MonthlyReportSectionId,
  {
    label: string;
    noun: string;
    previewColumns: { key: string; label: string }[];
  }
> = {
  admissions: {
    label: 'Admissions',
    noun: 'admissions',
    previewColumns: [
      { key: 'admissionNumber', label: 'Admission no.' },
      { key: 'studentName', label: 'Student' },
      { key: 'phone', label: 'Phone' },
      { key: 'courseName', label: 'Course' },
      { key: 'admissionDate', label: 'Date' },
      { key: 'agreedFeeDisplay', label: 'Fee' },
    ],
  },
  payments: {
    label: 'Payments',
    noun: 'payments',
    previewColumns: [
      { key: 'receiptNumber', label: 'Receipt no.' },
      { key: 'paymentDate', label: 'Date' },
      { key: 'admissionNumber', label: 'Admission' },
      { key: 'studentName', label: 'Student' },
      { key: 'method', label: 'Method' },
      { key: 'amountDisplay', label: 'Amount' },
    ],
  },
  leads: {
    label: 'Enquiries',
    noun: 'enquiries',
    previewColumns: [
      { key: 'name', label: 'Name' },
      { key: 'phone', label: 'Phone' },
      { key: 'sourceName', label: 'Source' },
      { key: 'courseName', label: 'Course' },
      { key: 'enquiryDate', label: 'Date' },
      { key: 'batchTiming', label: 'Timing' },
    ],
  },
  expenses: {
    label: 'Expenses',
    noun: 'expenses',
    previewColumns: [
      { key: 'expenseDate', label: 'Date' },
      { key: 'categoryName', label: 'Category' },
      { key: 'description', label: 'Description' },
      { key: 'payee', label: 'Payee' },
      { key: 'paymentMethod', label: 'Method' },
      { key: 'amountDisplay', label: 'Amount' },
    ],
  },
};

const EMPTY_DEFAULTS = {
  sourceId: '',
  courseId: '',
  counsellorId: '',
  categoryId: '',
  paymentMethod: '',
  planType: '',
};

type MonthlyDefaults = typeof EMPTY_DEFAULTS;
type RowFilter = 'all' | 'ready' | 'errors' | 'duplicates';

export function MonthlyReportImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<MonthlyReportImportPreview | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedBySection, setSelectedBySection] = useState<Record<string, Set<number>>>({});
  const [allowDuplicates, setAllowDuplicates] = useState(false);
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const [showMapper, setShowMapper] = useState(false);
  const [mappings, setMappings] = useState<Partial<Record<MonthlyReportSectionId, Record<string, string | null>>>>({});
  const [defaults, setDefaults] = useState<MonthlyDefaults>(EMPTY_DEFAULTS);
  const [result, setResult] = useState<MonthlyReportImportResult | null>(null);

  const sources = useLookup('lead-sources');
  const categories = useLookup('expense-categories');
  const courses = useCourses(false, open);
  const people = useUserOptions();

  useEffect(() => {
    if (open) {
      setUploadedFile(null);
      setPreview(null);
      setResult(null);
      setActiveIndex(0);
      setSelectedBySection({});
      setAllowDuplicates(false);
      setRowFilter('all');
      setShowMapper(false);
      setMappings({});
      setDefaults(EMPTY_DEFAULTS);
    }
  }, [open]);

  const sectionKey = (sec: MonthlyReportSectionPreview, idx: number) => `${sec.section}:${idx}`;

  const parse = useMutation({
    mutationFn: (vars: {
      file: File;
      maps?: Partial<Record<MonthlyReportSectionId, Record<string, string | null>>>;
      defs?: MonthlyDefaults;
    }) => {
      const form = new FormData();
      form.set('file', vars.file);
      if (vars.maps && Object.keys(vars.maps).length > 0) form.set('mappings', JSON.stringify(vars.maps));
      const cleanDefaults = Object.fromEntries(Object.entries(vars.defs ?? EMPTY_DEFAULTS).filter(([, v]) => v !== ''));
      if (Object.keys(cleanDefaults).length > 0) form.set('defaults', JSON.stringify(cleanDefaults));
      return upload<MonthlyReportImportPreview>('/import/monthly-report/preview', form);
    },
    onSuccess: (p, vars) => {
      setUploadedFile(vars.file);
      setPreview(p);
      setActiveIndex((prev) => (prev < p.sections.length ? prev : 0));

      const nextMappings: Partial<Record<MonthlyReportSectionId, Record<string, string | null>>> = {};
      const nextSelected: Record<string, Set<number>> = {};
      p.sections.forEach((sec, idx) => {
        const colMap: Record<string, string | null> = {};
        for (const col of sec.columns) colMap[String(col.index)] = col.mappedField;
        nextMappings[sec.section] = colMap;
        nextSelected[sectionKey(sec, idx)] = new Set(
          sec.rows.filter((r) => r.errors.length === 0 && r.duplicates.length === 0).map((r) => r.row),
        );
      });
      setMappings(nextMappings);
      setSelectedBySection(nextSelected);
      if (p.sections.some((s) => s.missingRequired.length > 0)) setShowMapper(true);
    },
    onError: (e) => toastError(e),
  });

  const commit = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error('No preview loaded');
      const merged = new Map<MonthlyReportSectionId, Set<number>>();
      preview.sections.forEach((sec, idx) => {
        const chosen = selectedBySection[sectionKey(sec, idx)];
        if (!chosen?.size) return;
        const allowed = new Set(
          sec.rows
            .filter((r) => r.errors.length === 0 && (allowDuplicates || r.duplicates.length === 0) && chosen.has(r.row))
            .map((r) => r.row),
        );
        if (allowed.size === 0) return;
        const acc = merged.get(sec.section) ?? new Set<number>();
        allowed.forEach((n) => acc.add(n));
        merged.set(sec.section, acc);
      });
      const selections = [...merged.entries()].map(([section, set]) => ({ section, rows: [...set] }));
      return api.post<MonthlyReportImportResult>('/import/monthly-report/commit', {
        token: preview.token,
        selections,
        allowDuplicates,
      });
    },
    onSuccess: (r) => {
      setResult(r);
      for (const key of [['leads'], ['students'], ['admissions'], ['payments'], ['expenses'], ['instalments'], ['reports'], ['dashboard']]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      toast.success(`Imported ${r.created} entries from monthly report`);
    },
    onError: (e) => toastError(e),
  });

  const downloadTemplate = useMutation({
    mutationFn: (format: 'xlsx' | 'csv') =>
      fetchFile(`/import/monthly-report/template?format=${format}`, {
        fallbackName: format === 'xlsx' ? 'monthly-report-import-template.xlsx' : 'monthly-report-payments-template.csv',
      }),
    onSuccess: saveBlob,
    onError: (e) => toastError(e),
  });

  const activeSection = preview?.sections[activeIndex] ?? null;
  const activeKey = activeSection ? sectionKey(activeSection, activeIndex) : '';
  const activeMeta = activeSection ? SECTION_META[activeSection.section] : null;
  const activeSelected = useMemo(() => (activeKey ? selectedBySection[activeKey] ?? new Set<number>() : new Set<number>()), [activeKey, selectedBySection]);

  const activeImportable = useMemo(
    () => (activeSection ? activeSection.rows.filter((r) => r.errors.length === 0 && (allowDuplicates || r.duplicates.length === 0)) : []),
    [activeSection, allowDuplicates],
  );

  const visibleRows = useMemo(() => {
    if (!activeSection) return [];
    switch (rowFilter) {
      case 'ready':
        return activeSection.rows.filter((r) => r.errors.length === 0 && r.duplicates.length === 0);
      case 'errors':
        return activeSection.rows.filter((r) => r.errors.length > 0);
      case 'duplicates':
        return activeSection.rows.filter((r) => r.duplicates.length > 0);
      default:
        return activeSection.rows;
    }
  }, [activeSection, rowFilter]);

  const totalChosen = useMemo(() => {
    if (!preview) return 0;
    return preview.sections.reduce((sum, sec, idx) => {
      const sel = selectedBySection[sectionKey(sec, idx)] ?? new Set<number>();
      return sum + sec.rows.filter((r) => r.errors.length === 0 && (allowDuplicates || r.duplicates.length === 0) && sel.has(r.row)).length;
    }, 0);
  }, [preview, selectedBySection, allowDuplicates]);

  const allSelected = activeImportable.length > 0 && activeImportable.every((r) => activeSelected.has(r.row));

  const toggleAllActive = (checked: boolean) => {
    if (!activeKey) return;
    setSelectedBySection((prev) => {
      const next = { ...prev };
      const set = new Set(prev[activeKey] ?? []);
      if (checked) activeImportable.forEach((r) => set.add(r.row));
      else activeImportable.forEach((r) => set.delete(r.row));
      next[activeKey] = set;
      return next;
    });
  };

  const toggleRow = (rowNum: number, checked: boolean) => {
    if (!activeKey) return;
    setSelectedBySection((prev) => {
      const next = { ...prev };
      const set = new Set(prev[activeKey] ?? []);
      if (checked) set.add(rowNum);
      else set.delete(rowNum);
      next[activeKey] = set;
      return next;
    });
  };

  const resetAll = () => {
    setUploadedFile(null);
    setPreview(null);
    setResult(null);
    setSelectedBySection({});
    setMappings({});
    setDefaults(EMPTY_DEFAULTS);
    setRowFilter('all');
    setShowMapper(false);
  };

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Import Monthly Report"
        description="Upload an exported Reports Excel workbook or a Monthly Report template with Enquiries, Admissions, Payments, and Expenses."
        className="max-w-5xl"
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              setResult(null);
              setMappings({});
              parse.mutate({ file, defs: defaults });
            }
          }}
        />

        {result ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-success/30 bg-success-soft p-4">
              <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
              <div className="space-y-2 text-sm">
                <p className="font-medium text-fg">
                  Imported {number(result.created)} monthly report record{result.created === 1 ? '' : 's'}
                  {result.skipped > 0 && ` · ${number(result.skipped)} skipped`}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {result.sections.map((sec) => (
                    <div key={sec.section} className="rounded-md border border-border bg-surface px-3 py-2 text-xs">
                      <p className="font-medium text-fg">
                        {SECTION_META[sec.section].label}: {number(sec.created)} imported
                        {sec.skipped > 0 ? ` (${number(sec.skipped)} skipped)` : ''}
                      </p>
                      {sec.codes.length > 0 && (
                        <p className="mt-0.5 font-mono text-fg-subtle">
                          {sec.codes.slice(0, 5).join(', ')}
                          {sec.codes.length > 5 && ` +${sec.codes.length - 5} more`}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {result.sections.some((s) => s.failures.length > 0) && (
              <div className="max-h-48 overflow-auto rounded-lg border border-border p-3 text-xs">
                <p className="mb-1.5 font-medium text-fg">Skipped rows</p>
                <ul className="space-y-1 text-fg-muted">
                  {result.sections.flatMap((s) =>
                    s.failures.map((f, i) => (
                      <li key={`${s.section}-${f.row}-${i}`}>
                        {SECTION_META[s.section].label} · Row {f.row}: {f.message}
                      </li>
                    )),
                  )}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={resetAll}>
                Import another workbook
              </Button>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </div>
          </div>
        ) : !preview ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-border-strong bg-bg-subtle/40 p-6 text-center">
              <FileUp aria-hidden className="mx-auto size-8 text-fg-subtle" />
              <p className="mt-2 text-sm font-medium text-fg">Choose your Monthly Report Excel (.xlsx) or CSV file</p>
              <p className="mt-1 text-xs text-fg-muted">
                Works directly with <strong>Reports → Excel</strong> exports (stripping report banners & Total rows automatically) or multi-sheet Monthly Report workbooks.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button loading={parse.isPending} onClick={() => inputRef.current?.click()}>
                  <FileUp aria-hidden className="size-4" /> Select Monthly Report file
                </Button>
                <Button variant="secondary" loading={downloadTemplate.isPending} onClick={() => downloadTemplate.mutate('xlsx')}>
                  <FileSpreadsheet aria-hidden className="size-4" /> Download Excel template
                </Button>
                <Button variant="ghost" loading={downloadTemplate.isPending} onClick={() => downloadTemplate.mutate('csv')}>
                  <Download aria-hidden className="size-4" /> Payments CSV template
                </Button>
              </div>
            </div>

            <div className="grid gap-3 rounded-lg border border-border bg-bg-subtle/40 p-3.5 text-xs text-fg-muted sm:grid-cols-2">
              <div>
                <p className="font-medium text-fg">Supported sheets</p>
                <p className="mt-1">Enquiries / Leads, Admissions, Payments, and Expenses. Summary, Trend, and breakdown tabs are automatically skipped.</p>
              </div>
              <div>
                <p className="font-medium text-fg">Smart linking & order</p>
                <p className="mt-1">Commits Admissions → Payments → Enquiries → Expenses so payments link cleanly to existing or newly imported admissions.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg-subtle/40 px-3 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-fg">{preview.fileName}</span>
                <Badge tone="neutral">{number(preview.summary.total)} rows</Badge>
                <Badge tone="success">{number(preview.summary.valid)} valid</Badge>
                {preview.summary.invalid > 0 && <Badge tone="danger">{number(preview.summary.invalid)} issues</Badge>}
                {preview.summary.duplicates > 0 && <Badge tone="warning">{number(preview.summary.duplicates)} duplicates</Badge>}
                {preview.ignoredSheets.length > 0 && (
                  <span className="text-2xs text-fg-subtle">
                    Skipped summary tabs: {preview.ignoredSheets.join(', ')}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => setShowMapper((s) => !s)}>
                  <SlidersHorizontal aria-hidden className="size-3.5" /> {showMapper ? 'Hide' : 'Columns & defaults'}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>
                  Change file
                </Button>
              </div>
            </div>

            {/* Detected sheet section tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {preview.sections.map((sec, idx) => {
                const isActive = idx === activeIndex;
                const chosenInSection = [...(selectedBySection[sectionKey(sec, idx)] ?? [])].length;
                return (
                  <button
                    key={sectionKey(sec, idx)}
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setRowFilter('all');
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                      isActive ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-surface text-fg hover:bg-bg-subtle',
                    )}
                  >
                    <span>{SECTION_META[sec.section].label}</span>
                    {sec.sheetName && sec.sheetName.toLowerCase() !== SECTION_META[sec.section].label.toLowerCase() && (
                      <span className="text-2xs text-fg-subtle">({sec.sheetName})</span>
                    )}
                    <Badge tone={sec.summary.invalid > 0 ? 'warning' : 'neutral'}>{chosenInSection}/{sec.summary.total}</Badge>
                  </button>
                );
              })}
            </div>

            {showMapper && activeSection && (
              <div className="space-y-3 rounded-lg border border-border bg-bg-subtle/30 p-3">
                <div className="grid gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-2xs font-medium text-fg-muted">Default lead source</label>
                    <Select
                      value={defaults.sourceId}
                      onChange={(e) => setDefaults((d) => ({ ...d, sourceId: e.target.value }))}
                      placeholder="None"
                      options={toOptions(sources.data?.filter((s) => s.isActive))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-2xs font-medium text-fg-muted">Default course</label>
                    <Select
                      value={defaults.courseId}
                      onChange={(e) => setDefaults((d) => ({ ...d, courseId: e.target.value }))}
                      placeholder="None"
                      options={(courses.data ?? []).map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` }))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-2xs font-medium text-fg-muted">Default expense category</label>
                    <Select
                      value={defaults.categoryId}
                      onChange={(e) => setDefaults((d) => ({ ...d, categoryId: e.target.value }))}
                      placeholder="None"
                      options={toOptions(categories.data?.filter((c) => c.isActive))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-2xs font-medium text-fg-muted">Default counsellor</label>
                    <Select
                      value={defaults.counsellorId}
                      onChange={(e) => setDefaults((d) => ({ ...d, counsellorId: e.target.value }))}
                      placeholder="None"
                      options={toOptions(people.data)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-2xs font-medium text-fg-muted">Default payment method</label>
                    <Select
                      value={defaults.paymentMethod}
                      onChange={(e) => setDefaults((d) => ({ ...d, paymentMethod: e.target.value }))}
                      options={[{ value: '', label: 'Auto / upi' }, ...PAYMENT_METHODS.map((m) => ({ value: m, label: humanize(m) }))]}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-2xs font-medium text-fg-muted">Default fee plan</label>
                    <Select
                      value={defaults.planType}
                      onChange={(e) => setDefaults((d) => ({ ...d, planType: e.target.value }))}
                      options={[{ value: '', label: 'Auto (Full payment)' }, ...FEE_PLAN_TYPES.map((p) => ({ value: p, label: humanize(p) }))]}
                    />
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-fg">
                    Column mapping · {activeMeta?.label}
                  </p>
                  <div className="grid max-h-40 gap-2 overflow-auto sm:grid-cols-2 md:grid-cols-3">
                    {activeSection.columns.map((col) => (
                      <div key={col.index} className="rounded-md border border-border bg-surface px-2.5 py-1.5">
                        <div className="flex items-center justify-between gap-1 text-2xs text-fg-subtle">
                          <span className="truncate font-medium text-fg" title={col.header}>{col.header}</span>
                        </div>
                        <select
                          aria-label={`Map column ${col.header}`}
                          className="mt-1 h-7 w-full rounded border border-border bg-surface px-1.5 text-xs text-fg"
                          value={mappings[activeSection.section]?.[String(col.index)] ?? ''}
                          onChange={(e) =>
                            setMappings((prev) => ({
                              ...prev,
                              [activeSection.section]: {
                                ...(prev[activeSection.section] ?? {}),
                                [String(col.index)]: e.target.value || null,
                              },
                            }))
                          }
                        >
                          <option value="">-- Ignore column --</option>
                          {activeSection.availableFields.map((f) => (
                            <option key={f.key} value={f.key}>
                              {f.label}
                              {f.required ? ' *' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={parse.isPending}
                    onClick={() => uploadedFile && parse.mutate({ file: uploadedFile, maps: mappings, defs: defaults })}
                  >
                    <RefreshCw aria-hidden className="size-3.5" /> Re-validate with changes
                  </Button>
                </div>
              </div>
            )}

            {activeSection && activeMeta && (
              <>
                {activeSection.missingRequired.length > 0 && (
                  <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-xs text-fg">
                    <TriangleAlert aria-hidden className="size-4 shrink-0 text-warning" />
                    <span>
                      Missing required {activeMeta.label.toLowerCase()} field(s):{' '}
                      <strong>{activeSection.missingRequired.map((f) => humanize(f)).join(', ')}</strong>. Map columns or set defaults above.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    {(['all', 'ready', 'errors', 'duplicates'] as RowFilter[]).map((key) => {
                      const count =
                        key === 'all'
                          ? activeSection.summary.total
                          : key === 'ready'
                            ? activeSection.rows.filter((r) => r.errors.length === 0 && r.duplicates.length === 0).length
                            : key === 'errors'
                              ? activeSection.summary.invalid
                              : activeSection.summary.duplicates;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setRowFilter(key)}
                          className={cn(
                            'rounded-full border px-2.5 py-0.5 transition-colors',
                            rowFilter === key ? 'border-primary bg-primary-soft text-primary font-medium' : 'border-border text-fg-muted hover:text-fg',
                          )}
                        >
                          {key === 'all' ? 'All' : key === 'ready' ? 'Ready' : key === 'errors' ? 'Issues' : 'Duplicates'} ({number(count)})
                        </button>
                      );
                    })}
                    {activeSection.skippedSummaryRows > 0 && (
                      <span className="text-2xs text-fg-subtle">
                        · {activeSection.skippedSummaryRows} Total/note row stripped
                      </span>
                    )}
                  </div>
                  {activeSection.summary.duplicates > 0 && (
                    <Switch checked={allowDuplicates} onCheckedChange={setAllowDuplicates} label="Allow possible duplicates" />
                  )}
                </div>

                <div className="max-h-72 overflow-auto rounded-lg border border-border">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-bg-subtle text-left text-fg-muted">
                      <tr>
                        <th className="w-8 px-2.5 py-2">
                          <Checkbox aria-label={`Select all valid ${activeMeta.label}`} checked={allSelected} onCheckedChange={(c) => toggleAllActive(c === true)} />
                        </th>
                        <th className="px-2 py-2">Row</th>
                        {activeMeta.previewColumns.map((col) => (
                          <th key={col.key} className="px-2 py-2">{col.label}</th>
                        ))}
                        <th className="px-2.5 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-surface">
                      {visibleRows.map((row) => {
                        const usable = row.errors.length === 0 && (allowDuplicates || row.duplicates.length === 0);
                        const hasErrors = row.errors.length > 0;
                        const isDuplicate = row.duplicates.length > 0;
                        return (
                          <tr key={row.row} className={hasErrors ? 'bg-danger-soft/40' : isDuplicate ? 'bg-warning-soft/40' : undefined}>
                            <td className="px-2.5 py-1.5">
                              <Checkbox
                                aria-label={`${activeMeta.label} row ${row.row}`}
                                disabled={!usable}
                                checked={usable && activeSelected.has(row.row)}
                                onCheckedChange={(c) => toggleRow(row.row, c === true)}
                              />
                            </td>
                            <td className="px-2 py-1.5 font-mono text-fg-subtle">{row.row}</td>
                            {activeMeta.previewColumns.map((col) => (
                              <td key={col.key} className="max-w-[160px] truncate px-2 py-1.5 text-fg">
                                {row.data[col.key] !== undefined && row.data[col.key] !== null && String(row.data[col.key]) !== ''
                                  ? String(row.data[col.key])
                                  : '—'}
                              </td>
                            ))}
                            <td className="px-2.5 py-1.5">
                              {hasErrors ? (
                                <span className="text-danger">{row.errors.map((e) => e.message).join(' · ')}</span>
                              ) : isDuplicate ? (
                                <span className="text-warning-strong">{row.duplicates.map((d) => d.label).join(' · ')}</span>
                              ) : (
                                <span className="text-success">Ready</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-fg-muted">
                Ready to import <strong>{number(totalChosen)}</strong> row{totalChosen === 1 ? '' : 's'} across{' '}
                {preview.sections.length} section{preview.sections.length === 1 ? '' : 's'}.
              </p>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button loading={commit.isPending} disabled={totalChosen === 0} onClick={() => commit.mutate()}>
                  Import {number(totalChosen)} row{totalChosen === 1 ? '' : 's'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
