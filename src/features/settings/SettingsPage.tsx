import { updateSettingsSchema, type InstituteInfo, type SessionResponse, type UpdateSettingsInput } from '@ims/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Controller } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { sessionQueryKey, useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Field, FormSection } from '@/components/ui/Field';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Menu';
import { PageHeader } from '@/components/ui/PageHeader';
import { Switch } from '@/components/ui/Toggle';
import { api } from '@/lib/api';
import { handleFormError, useZodForm } from '@/lib/forms';
import { LeadIntegrationsPanel } from './LeadIntegrationsPanel';
import { LookupManager } from './LookupManager';

/**
 * Logo or signature image printed on bills and receipts. Uploaded on its own
 * (not with "Save changes"); PNG or JPEG under 1 MB.
 */
function ReceiptImageField({ kind, present, isDefault = false, canWrite }: { kind: 'logo' | 'signature'; present: boolean; isDefault?: boolean; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const label = kind === 'logo' ? 'Logo on bills and receipts' : 'Signature image';
  const done = (updated: InstituteInfo) => {
    queryClient.setQueryData<SessionResponse | null>(sessionQueryKey, (session) => (session ? { ...session, institute: updated } : session));
    setVersion((v) => v + 1);
  };
  const upload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.error('The image must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      try {
        done(await api.put<InstituteInfo>(`/settings/receipt-images/${kind}`, { dataUrl: reader.result }));
        toast.success(`${label} saved`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not upload the image');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };
  const remove = async () => {
    setBusy(true);
    try {
      done(await api.delete<InstituteInfo>(`/settings/receipt-images/${kind}`));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Field
      label={label}
      hint={isDefault ? 'Built in: the signatory’s signature over the company stamp. Upload a PNG or JPEG (under 1 MB) to replace it.' : 'PNG or JPEG, under 1 MB.'}
    >
      <div className="flex flex-wrap items-center gap-3">
        {present ? (
          <img src={`/api/v1/settings/receipt-images/${kind}?v=${version}`} alt={label} className="h-12 max-w-40 rounded border bg-white object-contain p-1" />
        ) : (
          <span className="text-sm text-fg-muted">None</span>
        )}
        {canWrite && (
          <>
            <label className="cursor-pointer text-sm font-medium text-primary hover:underline">
              {present ? 'Replace' : 'Upload'}
              <input type="file" accept="image/png,image/jpeg" className="sr-only" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
            </label>
            {present && !isDefault && (
              <button type="button" className="text-sm text-fg-muted hover:text-danger" disabled={busy} onClick={() => void remove()}>
                {kind === 'signature' ? 'Use the built-in one' : 'Remove'}
              </button>
            )}
          </>
        )}
      </div>
    </Field>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function SettingsForm({ institute, canWrite }: { institute: InstituteInfo; canWrite: boolean }) {
  const queryClient = useQueryClient();
  const form = useZodForm(updateSettingsSchema, { defaultValues: institute });

  useEffect(() => form.reset(institute), [institute, form]);

  const save = useMutation({
    mutationFn: (values: UpdateSettingsInput) => api.patch<InstituteInfo>('/settings', values),
    onSuccess: (updated) => {
      queryClient.setQueryData<SessionResponse | null>(sessionQueryKey, (session) => (session ? { ...session, institute: updated } : session));
      toast.success('Settings saved');
    },
    onError: (error) => handleFormError(form, error),
  });

  const errors = form.formState.errors;
  const submit = form.handleSubmit((values) => save.mutate(values));
  const footer = canWrite && (
    <div className="flex justify-end border-t pt-4">
      <Button loading={save.isPending} disabled={!form.formState.isDirty} onClick={() => void submit()}>
        Save changes
      </Button>
    </div>
  );

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <fieldset disabled={!canWrite} className="contents">
        <TabsContent value="profile" className="space-y-6">
          <FormSection title="Identity" description="Printed on receipts, report headers and emails.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Institute name" error={errors.name?.message} required>
                <Input {...form.register('name')} />
              </Field>
              <Field label="Legal name" error={errors.legalName?.message}>
                <Input {...form.register('legalName')} />
              </Field>
              <Field label="Tagline" error={errors.tagline?.message}>
                <Input {...form.register('tagline')} />
              </Field>
              <Field label="Logo URL" hint="An https link to a PNG or SVG." error={errors.logoUrl?.message}>
                <Input type="url" {...form.register('logoUrl')} />
              </Field>
              <Field label="Tax registration (GSTIN)" error={errors.taxId?.message}>
                <Input {...form.register('taxId')} />
              </Field>
              <Field label="Website" error={errors.website?.message}>
                <Input {...form.register('website')} />
              </Field>
              <Field label="Email" error={errors.email?.message}>
                <Input type="email" {...form.register('email')} />
              </Field>
              <Field label="Phone" error={errors.phone?.message}>
                <Input type="tel" {...form.register('phone')} />
              </Field>
            </div>
            <Field label="Address" error={errors.address?.message}>
              <Textarea {...form.register('address')} />
            </Field>
          </FormSection>
          <FormSection
            title="Receipts"
            description="Printed on every new receipt. Each receipt keeps the details it was issued with, so changes here never alter receipts already given out."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Company Identification Number (CIN)" error={errors.cin?.message}>
                <Input {...form.register('cin')} />
              </Field>
              <Field label="Authorised signatory" hint="Name printed above the signature line." error={errors.signatoryName?.message}>
                <Input {...form.register('signatoryName')} />
              </Field>
              <Field label="First bill number" hint="The bill generator continues from here (the old receipt generator's series)." error={errors.billStartNumber?.message}>
                <Input type="number" min={1} {...form.register('billStartNumber', { valueAsNumber: true })} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <ReceiptImageField kind="logo" present={institute.hasReceiptLogo} canWrite={canWrite} />
              <ReceiptImageField kind="signature" present={institute.hasSignature} isDefault={institute.signatureIsDefault} canWrite={canWrite} />
            </div>
            <Field label="Receipt note" hint="One line under the amount, e.g. the refund policy." error={errors.receiptNote?.message}>
              <Input {...form.register('receiptNote')} />
            </Field>
            <Field
              label="Terms and conditions"
              hint='Lines in CAPITALS print as headings; numbered lines ("1. ...") as terms.'
              error={errors.receiptTerms?.message}
            >
              <Textarea rows={8} {...form.register('receiptTerms')} />
            </Field>
          </FormSection>
          {footer}
        </TabsContent>

        <TabsContent value="operations" className="space-y-6">
          <FormSection title="Calendar" description="Defines 'this week' and the financial year in every report.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Financial year starts in">
                <Select options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} {...form.register('fiscalYearStartMonth', { valueAsNumber: true })} />
              </Field>
              <Field label="Week starts on">
                <Select options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))} {...form.register('weekStartsOn', { valueAsNumber: true })} />
              </Field>
            </div>
            <p className="text-xs text-fg-subtle">
              Time zone: <span className="font-mono">{institute.timezone}</span> · Currency: <span className="font-mono">{institute.currency}</span>. These are fixed after setup so historical reports never shift.
            </p>
          </FormSection>

          <FormSection title="Reminders and approvals">
            <Controller
              control={form.control}
              name="expenseApprovalRequired"
              render={({ field }) => (
                <Switch
                  id="expense-approval"
                  checked={!!field.value}
                  onCheckedChange={field.onChange}
                  label="Expenses need owner approval"
                  description="New expenses wait as 'pending' and are excluded from totals until approved."
                />
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Instalment reminder (days before due)" error={errors.dueReminderDays?.message}>
                <Input type="number" min={0} max={30} {...form.register('dueReminderDays', { valueAsNumber: true })} />
              </Field>
              <Field label="Unassigned student alert (days)" error={errors.unassignedAlertDays?.message}>
                <Input type="number" min={1} max={90} {...form.register('unassignedAlertDays', { valueAsNumber: true })} />
              </Field>
            </div>
            <Controller
              control={form.control}
              name="reportRecipients"
              render={({ field, fieldState }) => (
                <Field
                  label="Additional report recipients"
                  hint="Comma-separated emails allowed to receive reports, beyond staff accounts."
                  error={fieldState.error?.message ?? (Array.isArray(errors.reportRecipients) ? 'One of the emails is invalid' : undefined)}
                >
                  <Input
                    defaultValue={(field.value ?? []).join(', ')}
                    onBlur={(e) => field.onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                  />
                </Field>
              )}
            />
          </FormSection>
          {footer}
        </TabsContent>

        <TabsContent value="codes" className="space-y-6">
          <FormSection title="Code prefixes" description="Used for new records only; existing codes never change.">
            <div className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  ['studentCodePrefix', 'Students', 'STU'],
                  ['admissionNumberPrefix', 'Admissions', 'ADM'],
                  ['receiptNumberPrefix', 'Receipts', 'RCT'],
                  ['leadCodePrefix', 'Leads', 'LEAD'],
                  ['expenseCodePrefix', 'Expenses', 'EXP'],
                ] as const
              ).map(([name, label, example]) => (
                <Field key={name} label={label} hint={`e.g. ${example}-2026-00042`} error={errors[name]?.message}>
                  <Input className="font-mono uppercase" maxLength={6} {...form.register(name)} />
                </Field>
              ))}
            </div>
          </FormSection>
          {footer}
        </TabsContent>
      </fieldset>
    </form>
  );
}

export function SettingsPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const canWrite = auth.can('settings:write');
  const activeTab = params.get('tab') || 'profile';
  if (!auth.institute) return null;

  return (
    <>
      <PageHeader
        title="Institute settings"
        description="Identity, reporting calendar, reminders, code formats and the lists your team picks from."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Institute settings' }]}
        actions={
          auth.can('data:import') && (
            <Button variant="secondary" onClick={() => navigate('/data')}>
              Open Import &amp; Export Center
            </Button>
          )
        }
      />
      <Card>
        <CardContent>
          <Tabs
            value={activeTab}
            onValueChange={(next) =>
              setParams((curr) => {
                const p = new URLSearchParams(curr);
                if (next === 'profile') p.delete('tab');
                else p.set('tab', next);
                return p;
              })
            }
          >
            <TabsList className="mb-6 flex-wrap">
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="operations">Operations</TabsTrigger>
              <TabsTrigger value="codes">Codes</TabsTrigger>
              <TabsTrigger value="lead-sources">Lead sources</TabsTrigger>
              <TabsTrigger value="integrations">Justdial &amp; Indeed</TabsTrigger>
              <TabsTrigger value="expense-categories">Expense categories</TabsTrigger>
              <TabsTrigger value="job-categories">Job categories</TabsTrigger>
            </TabsList>

            <SettingsForm institute={auth.institute} canWrite={canWrite} />

            <TabsContent value="lead-sources" className="max-w-xl">
              <LookupManager path="lead-sources" noun="Lead source" canWrite={canWrite} />
            </TabsContent>
            <TabsContent value="integrations">
              <LeadIntegrationsPanel canRotate={canWrite} />
            </TabsContent>
            <TabsContent value="expense-categories" className="max-w-xl">
              <LookupManager path="expense-categories" noun="Expense category" canWrite={canWrite} />
            </TabsContent>
            <TabsContent value="job-categories" className="grid gap-6 lg:grid-cols-2">
              <section>
                <h3 className="mb-3 text-sm font-semibold text-fg">Technical</h3>
                <LookupManager path="job-categories" noun="Job category" track="technical" canWrite={canWrite} />
              </section>
              <section>
                <h3 className="mb-3 text-sm font-semibold text-fg">Non-technical</h3>
                <LookupManager path="job-categories" noun="Job category" track="non_technical" canWrite={canWrite} />
              </section>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </>
  );
}
