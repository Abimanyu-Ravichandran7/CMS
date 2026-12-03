import type { ImportEntity, Permission } from '@ims/shared';
import { useMutation } from '@tanstack/react-query';
import {
  BookOpen,
  CalendarClock,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  HandCoins,
  Megaphone,
  Receipt,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { fetchFile, saveBlob } from '@/lib/api';
import { toastError } from '@/lib/forms';
import { ImportDialog } from './ImportDialog';
import { MonthlyReportImportDialog } from './MonthlyReportImportDialog';

interface ImportCardSpec {
  entity: ImportEntity;
  title: string;
  description: string;
  requiredSummary: string;
  permission: Permission;
  icon: LucideIcon;
}

interface ExportCardSpec {
  key: string;
  title: string;
  description: string;
  endpoint: string;
  fileBase: string;
  permission: Permission;
  icon: LucideIcon;
}

const IMPORT_CARDS: ImportCardSpec[] = [
  {
    entity: 'leads',
    title: 'Enquiries & leads',
    description: 'Bring in existing Excel lead sheets with phone numbers, year of passing, preferred batch timing, courses, and follow-up dates.',
    requiredSummary: 'Required: Name, Phone, Source (or set a default source)',
    permission: 'leads:write',
    icon: Megaphone,
  },
  {
    entity: 'students',
    title: 'Students',
    description: 'Import student profiles including phone, email, qualification, passing year, city/state, PIN code, and guardian contacts.',
    requiredSummary: 'Required: Full name, Phone',
    permission: 'students:write',
    icon: UsersRound,
  },
  {
    entity: 'admissions',
    title: 'Admissions & fee plans',
    description: 'Import enrolments against existing or new students with course fee, discount, admission fee, and monthly or full-payment plans.',
    requiredSummary: 'Required: Student name, Phone, Course',
    permission: 'admissions:write',
    icon: ClipboardList,
  },
  {
    entity: 'courses',
    title: 'Courses & fee structure',
    description: 'Upload your course catalogue with course codes, standard tuition fees, admission booking fees, and syllabus modules.',
    requiredSummary: 'Required: Code, Name, Standard fee (Rs)',
    permission: 'courses:write',
    icon: BookOpen,
  },
  {
    entity: 'expenses',
    title: 'Expenses',
    description: 'Import expense sheets with dates, categories, vendors/payees, payment mode, and UTR or bill references.',
    requiredSummary: 'Required: Category, Description, Amount (Rs)',
    permission: 'expenses:write',
    icon: HandCoins,
  },
];

const EXPORT_CARDS: ExportCardSpec[] = [
  {
    key: 'leads',
    title: 'Enquiries & leads',
    description: 'Full pipeline register with lead codes, sources, year of passing, batch timings, counsellors, and follow-up dates.',
    endpoint: '/leads/export',
    fileBase: 'leads',
    permission: 'leads:export',
    icon: Megaphone,
  },
  {
    key: 'students',
    title: 'Students directory',
    description: 'Registered students with contact details, qualification, guardian info, admission counts, and live outstanding balances.',
    endpoint: '/students/export',
    fileBase: 'students',
    permission: 'students:read',
    icon: UsersRound,
  },
  {
    key: 'admissions',
    title: 'Admissions & balances',
    description: 'Every admission with agreed fee, discounts, payments collected, refunds, and pending/overdue balances.',
    endpoint: '/admissions/export',
    fileBase: 'admissions',
    permission: 'admissions:read',
    icon: ClipboardList,
  },
  {
    key: 'payments',
    title: 'Fees & payment receipts',
    description: 'Complete receipt and refund ledger with payment type, mode, references, and recording staff.',
    endpoint: '/payments/export',
    fileBase: 'payments',
    permission: 'payments:read',
    icon: Receipt,
  },
  {
    key: 'instalments',
    title: 'Instalment schedule (open & overdue)',
    description: 'All pending, overdue, and scheduled instalments with paid and remaining rupee amounts.',
    endpoint: '/instalments/export',
    fileBase: 'instalments',
    permission: 'feePlans:read',
    icon: CalendarClock,
  },
  {
    key: 'courses',
    title: 'Courses',
    description: 'Active and archived courses with fees, duration, placement track, and modules.',
    endpoint: '/courses/export',
    fileBase: 'courses',
    permission: 'courses:read',
    icon: BookOpen,
  },
  {
    key: 'batches',
    title: 'Batches & capacity',
    description: 'Scheduled and running batches with trainer, timing slots, seat capacity, and current enrolment.',
    endpoint: '/batches/export',
    fileBase: 'batches',
    permission: 'batches:read',
    icon: GraduationCap,
  },
  {
    key: 'expenses',
    title: 'Expenses',
    description: 'Recorded and approved expenses with categories, vendors, payment methods, and approval status.',
    endpoint: '/expenses/export',
    fileBase: 'expenses',
    permission: 'expenses:read',
    icon: HandCoins,
  },
];

export function DataExchangePage() {
  const auth = useAuth();
  const [importing, setImporting] = useState<ImportEntity | null>(null);
  const [monthlyImportOpen, setMonthlyImportOpen] = useState(false);

  const downloadTemplate = useMutation({
    mutationFn: ({ entity, format }: { entity: ImportEntity; format: 'xlsx' | 'csv' }) =>
      fetchFile(`/import/${entity}/template?format=${format}`, {
        fallbackName: `${entity}-import-template.${format}`,
      }),
    onSuccess: saveBlob,
    onError: (e) => toastError(e),
  });

  const downloadMonthlyTemplate = useMutation({
    mutationFn: (format: 'xlsx' | 'csv') =>
      fetchFile(`/import/monthly-report/template?format=${format}`, {
        fallbackName: format === 'xlsx' ? 'monthly-report-import-template.xlsx' : 'monthly-report-payments-template.csv',
      }),
    onSuccess: saveBlob,
    onError: (e) => toastError(e),
  });

  const downloadExport = useMutation({
    mutationFn: ({ endpoint, fileBase, format }: { endpoint: string; fileBase: string; format: 'xlsx' | 'csv' }) =>
      fetchFile(`${endpoint}?format=${format}`, {
        fallbackName: `${fileBase}.${format}`,
      }),
    onSuccess: saveBlob,
    onError: (e) => toastError(e),
  });

  const visibleImports = IMPORT_CARDS.filter((c) => auth.can('data:import') && auth.can(c.permission));
  const visibleExports = EXPORT_CARDS.filter((c) => auth.can(c.permission));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data import & export"
        description="Bring existing Excel sheets into the CRM safely, download ready templates, or export live CRM records anytime."
        breadcrumbs={[{ label: 'Intelligence' }, { label: 'Import & export' }]}
      />

      <Card>
        <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
          <div className="space-y-1">
            <Badge>Step 1</Badge>
            <p className="text-sm font-medium text-fg">Keep your live Excel or use a template</p>
            <p className="text-xs text-fg-muted">
              Upload any <span className="font-mono">.xlsx</span> or <span className="font-mono">.csv</span> file. Older <span className="font-mono">.xls</span> files can be saved as <span className="font-mono">.xlsx</span> first.
            </p>
          </div>
          <div className="space-y-1">
            <Badge>Step 2</Badge>
            <p className="text-sm font-medium text-fg">Map columns & check preview</p>
            <p className="text-xs text-fg-muted">
              Different header names? Match them right inside the preview dialog, pick default fallbacks, and inspect duplicate warnings before anything is saved.
            </p>
          </div>
          <div className="space-y-1">
            <Badge>Step 3</Badge>
            <p className="text-sm font-medium text-fg">Export filtered data from any page</p>
            <p className="text-xs text-fg-muted">
              Download complete registers here, or use the <strong>Export</strong> button on Leads, Students, Admissions, Payments, Batches, and Expenses for filtered exports.
            </p>
          </div>
        </CardContent>
      </Card>

      {(auth.can('data:import') || visibleImports.length > 0) && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-fg">Bulk import from Excel or CSV</h2>
            <p className="text-xs text-fg-muted">Every row is validated before saving, duplicates are flagged, and existing records are never overwritten.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {auth.can('data:import') && (
              <Card className="flex flex-col justify-between border-primary/30 bg-primary-soft/15">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CalendarClock aria-hidden className="size-4 text-primary" />
                      <CardTitle className="text-sm">Monthly report workbook</CardTitle>
                    </div>
                    <Badge tone="neutral">Multi-sheet</Badge>
                  </div>
                  <CardDescription>
                    Import a full monthly Excel workbook (or an exported Reports → Excel file) covering Enquiries, Admissions, Payments, and Expenses in one pass.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-fg-subtle">Auto-detects sheets, skips Total rows, and links same-workbook Payments to Admissions.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setMonthlyImportOpen(true)}>
                      <FileUp aria-hidden className="size-4" /> Import monthly report
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={downloadMonthlyTemplate.isPending && downloadMonthlyTemplate.variables === 'xlsx'}
                      onClick={() => downloadMonthlyTemplate.mutate('xlsx')}
                    >
                      <FileSpreadsheet aria-hidden className="size-4" /> Excel template
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={downloadMonthlyTemplate.isPending && downloadMonthlyTemplate.variables === 'csv'}
                      onClick={() => downloadMonthlyTemplate.mutate('csv')}
                    >
                      CSV template
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
            {visibleImports.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.entity} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon aria-hidden className="size-4 text-primary" />
                        <CardTitle className="text-sm">{card.title}</CardTitle>
                      </div>
                    </div>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs text-fg-subtle">{card.requiredSummary}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => setImporting(card.entity)}>
                        <FileUp aria-hidden className="size-4" /> Import Excel / CSV
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={downloadTemplate.isPending && downloadTemplate.variables?.entity === card.entity && downloadTemplate.variables?.format === 'xlsx'}
                        onClick={() => downloadTemplate.mutate({ entity: card.entity, format: 'xlsx' })}
                      >
                        <FileSpreadsheet aria-hidden className="size-4" /> Excel template
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={downloadTemplate.isPending && downloadTemplate.variables?.entity === card.entity && downloadTemplate.variables?.format === 'csv'}
                        onClick={() => downloadTemplate.mutate({ entity: card.entity, format: 'csv' })}
                      >
                        CSV
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {visibleExports.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-fg">Export CRM data</h2>
            <p className="text-xs text-fg-muted">Downloads include up to 10,000 records formatted cleanly for Excel (.xlsx) or CSV.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {visibleExports.map((card) => {
              const Icon = card.icon;
              const xlsxBusy = downloadExport.isPending && downloadExport.variables?.endpoint === card.endpoint && downloadExport.variables?.format === 'xlsx';
              const csvBusy = downloadExport.isPending && downloadExport.variables?.endpoint === card.endpoint && downloadExport.variables?.format === 'csv';
              return (
                <Card key={card.key} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Icon aria-hidden className="size-4 text-primary" />
                      <CardTitle className="text-sm">{card.title}</CardTitle>
                    </div>
                    <CardDescription>{card.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={xlsxBusy}
                      onClick={() => downloadExport.mutate({ endpoint: card.endpoint, fileBase: card.fileBase, format: 'xlsx' })}
                    >
                      <Download aria-hidden className="size-4" /> Excel (.xlsx)
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={csvBusy}
                      onClick={() => downloadExport.mutate({ endpoint: card.endpoint, fileBase: card.fileBase, format: 'csv' })}
                    >
                      CSV
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {importing && (
        <ImportDialog
          entity={importing}
          open={true}
          onOpenChange={(isOpen) => {
            if (!isOpen) setImporting(null);
          }}
        />
      )}

      <MonthlyReportImportDialog open={monthlyImportOpen} onOpenChange={setMonthlyImportOpen} />
    </div>
  );
}
