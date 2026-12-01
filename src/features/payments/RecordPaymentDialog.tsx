/**
 * Record a payment. Allocation is automatic (oldest unpaid instalment first)
 * unless the cashier chooses instalments by hand; the server re-validates
 * either way. A fresh idempotency key per opening means a retried submission
 * after a network blip returns the same receipt instead of a second one.
 */

import {
  FEE_HEAD_LABELS,
  FEE_HEADS,
  PAYMENT_METHODS,
  paymentCreateFormSchema,
  toDecimalString,
  todayInZone,
  toMinor,
  type AdmissionDto,
  type PaymentDto,
  type PaymentType,
} from '@ims/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { handleFormError, useZodForm } from '@/lib/forms';
import { date, getFormatConfig, humanize, money } from '@/utils/format';
import { newIdempotencyKey } from '../shared/hooks';
import { AdmissionPicker } from './AdmissionPicker';
import { useAdmissionFinance, useInvalidateMoney } from './api';

function safeMinor(value: string | undefined): number {
  if (!value || !value.trim()) return 0;
  try {
    return toMinor(value);
  } catch {
    return Number.NaN;
  }
}

const MANUAL_PAYMENT_TYPES: { value: '' | PaymentType; label: string }[] = [
  { value: '', label: 'Auto (based on allocation)' },
  { value: 'admission_fee', label: 'Admission fee' },
  { value: 'instalment', label: 'Instalment' },
  { value: 'full_payment', label: 'Full payment' },
  { value: 'part_payment', label: 'Part payment' },
];

interface RecordPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselected admission; otherwise the cashier searches for one. */
  admission?: AdmissionDto | null;
  /** Pre-select a single open instalment (or admission_fee row). */
  initialInstalmentId?: string | null;
  /** Pre-fill a payment amount when no instalment row is targeted. */
  initialAmountMinor?: number | null;
  /** Pre-select a payment type (e.g. 'admission_fee'). */
  initialPaymentType?: PaymentType | '';
  onRecorded?: (payment: PaymentDto) => void;
}

export function RecordPaymentDialog({
  open,
  onOpenChange,
  admission: preset,
  initialInstalmentId,
  initialAmountMinor,
  initialPaymentType = '',
  onRecorded,
}: RecordPaymentDialogProps) {
  const invalidate = useInvalidateMoney();
  const [admission, setAdmission] = useState<AdmissionDto | null>(preset ?? null);
  const [key, setKey] = useState(newIdempotencyKey);
  const [manual, setManual] = useState(false);
  const [split, setSplit] = useState<Record<string, string>>({});
  const [paymentType, setPaymentType] = useState<'' | PaymentType>(initialPaymentType);
  // Optional itemisation printed on the receipt (registration, tuition, ...).
  const [itemise, setItemise] = useState(false);
  const [heads, setHeads] = useState<Record<string, string>>({});
  const prefilledFor = useRef<string | null>(null);
  const finance = useAdmissionFinance(admission?.id);
  const today = todayInZone(getFormatConfig().timeZone);

  const form = useZodForm(paymentCreateFormSchema, {
    defaultValues: { admissionId: preset?.id ?? '', paymentDate: today, amountMinor: '', method: 'upi', referenceNumber: '', notes: '' },
  });

  useEffect(() => {
    if (!open) {
      prefilledFor.current = null;
      return;
    }
    setAdmission(preset ?? null);
    setKey(newIdempotencyKey());
    setManual(false);
    setSplit({});
    setPaymentType(initialPaymentType ?? '');
    setItemise(false);
    setHeads({});
    form.reset({
      admissionId: preset?.id ?? '',
      paymentDate: today,
      amountMinor: initialAmountMinor && initialAmountMinor > 0 ? toDecimalString(initialAmountMinor) : '',
      method: 'upi',
      referenceNumber: '',
      notes: '',
    });
  }, [open, preset, initialAmountMinor, initialPaymentType, form, today]);

  useEffect(() => {
    form.setValue('admissionId', admission?.id ?? '');
  }, [admission, form]);

  const openInstalments = useMemo(
    () => finance.data?.activePlan?.instalments.filter((i) => i.state === 'active' && i.remainingMinor > 0) ?? [],
    [finance.data],
  );

  // Pre-target the requested instalment once the admission schedule has loaded.
  useEffect(() => {
    if (!open || !admission) return;
    const token = `${admission.id}:${initialInstalmentId ?? ''}:${initialAmountMinor ?? ''}`;
    if (prefilledFor.current === token) return;
    if (initialInstalmentId) {
      if (!finance.data) return;
      const target = openInstalments.find((i) => i.id === initialInstalmentId);
      if (target) {
        const text = toDecimalString(target.remainingMinor);
        form.setValue('amountMinor', text, { shouldValidate: true });
        setManual(true);
        setSplit({ [target.id]: text });
        setPaymentType(
          target.kind === 'admission_fee' ? 'admission_fee' : target.kind === 'full_payment' ? 'full_payment' : 'instalment',
        );
      }
      prefilledFor.current = token;
      return;
    }
    if (initialAmountMinor && initialAmountMinor > 0) {
      form.setValue('amountMinor', toDecimalString(initialAmountMinor), { shouldValidate: true });
      prefilledFor.current = token;
    }
  }, [open, admission, finance.data, openInstalments, initialInstalmentId, initialAmountMinor, form]);

  const enteredMinor = safeMinor(String(form.watch('amountMinor') ?? ''));

  const splitTotal = Object.values(split).reduce((sum, value) => sum + safeMinor(value), 0);
  const headsTotal = Object.values(heads).reduce((sum, value) => sum + safeMinor(value), 0);

  const manualMismatch = manual && Number.isFinite(enteredMinor) && Number.isFinite(splitTotal) && splitTotal !== enteredMinor;
  const headsMismatch = itemise && Number.isFinite(enteredMinor) && Number.isFinite(headsTotal) && headsTotal !== enteredMinor;

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<PaymentDto>('/payments', body, { headers: { 'Idempotency-Key': key } }),
    onSuccess: (payment) => {
      invalidate();
      toast.success(`Receipt ${payment.receiptNumber} recorded: ${money(payment.amountMinor)}`);
      onOpenChange(false);
      onRecorded?.(payment);
    },
    onError: (error) => handleFormError(form, error, 'Could not record the payment'),
  });

  const submit = form.handleSubmit((values) => {
    if (manualMismatch) {
      toast.error(`Manual instalment allocation (${money(splitTotal)}) must equal the payment amount (${money(enteredMinor)}).`);
      return;
    }
    if (headsMismatch) {
      toast.error(`Fee breakdown (${money(headsTotal)}) must equal the payment amount (${money(enteredMinor)}).`);
      return;
    }
    const allocations = manual
      ? Object.entries(split)
          .map(([instalmentId, value]) => ({ instalmentId, amountMinor: safeMinor(value) }))
          .filter((a) => Number.isFinite(a.amountMinor) && a.amountMinor > 0)
      : undefined;
    const feeHeads = itemise
      ? FEE_HEADS.map((head) => ({ head, amountMinor: safeMinor(heads[head]) })).filter((h) => Number.isFinite(h.amountMinor) && h.amountMinor > 0)
      : undefined;
    save.mutate({
      ...values,
      ...(paymentType ? { paymentType } : {}),
      ...(allocations?.length ? { allocations } : {}),
      ...(feeHeads?.length ? { feeHeads } : {}),
    });
  });

  const liveAdmission = finance.data?.admission ?? admission;
  const outstanding = liveAdmission?.outstandingMinor ?? 0;
  const admissionFeeRemaining =
    liveAdmission && liveAdmission.status === 'pending_payment'
      ? Math.max(0, liveAdmission.admissionFeeRequiredMinor - liveAdmission.netPaidMinor)
      : 0;
  const admissionFeeRow = openInstalments.find((i) => i.kind === 'admission_fee');
  const nextInstalments = openInstalments.filter((i) => i.kind !== 'admission_fee').slice(0, 3);
  const errors = form.formState.errors;

  const quickFillAdmissionFee = () => {
    const amount = admissionFeeRow ? admissionFeeRow.remainingMinor : admissionFeeRemaining;
    if (amount <= 0) return;
    const text = toDecimalString(amount);
    form.setValue('amountMinor', text, { shouldValidate: true });
    setPaymentType('admission_fee');
    if (admissionFeeRow) {
      setManual(true);
      setSplit({ [admissionFeeRow.id]: text });
    } else {
      setManual(false);
      setSplit({});
    }
  };

  const quickFillInstalment = (instId: string, remainingMinor: number, kind: string) => {
    const text = toDecimalString(remainingMinor);
    form.setValue('amountMinor', text, { shouldValidate: true });
    setManual(true);
    setSplit({ [instId]: text });
    setPaymentType(kind === 'admission_fee' ? 'admission_fee' : kind === 'full_payment' ? 'full_payment' : 'instalment');
  };

  const quickFillFullBalance = () => {
    if (outstanding <= 0) return;
    form.setValue('amountMinor', toDecimalString(outstanding), { shouldValidate: true });
    setManual(false);
    setSplit({});
    setPaymentType(liveAdmission && liveAdmission.netPaidMinor === 0 ? 'full_payment' : '');
  };

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Record payment"
        description="Receipts are permanent: a mistake is corrected by reversal, never by editing."
        size="lg"
        dismissible={false}
        footer={
          <>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              loading={save.isPending}
              disabled={!admission || (manual && (!Number.isFinite(splitTotal) || splitTotal <= 0 || manualMismatch)) || (itemise && (!Number.isFinite(headsTotal) || headsMismatch))}
              onClick={() => void submit()}
            >
              Record receipt
            </Button>
          </>
        }
      >
        <form noValidate className="space-y-4" onSubmit={(e) => e.preventDefault()}>
          {preset ? null : (
            <Field label="Admission" required error={errors.admissionId ? 'Choose an admission' : undefined}>
              <AdmissionPicker
                value={admission}
                onChange={(selected) => {
                  prefilledFor.current = null;
                  setAdmission(selected);
                  setManual(false);
                  setSplit({});
                  setPaymentType('');
                }}
                outstandingOnly
              />
            </Field>
          )}
          {liveAdmission && (
            <div className="space-y-2 rounded-control border bg-surface-sunken px-3 py-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-fg-muted">
                  <span className="font-medium text-fg">{liveAdmission.studentName}</span> · <span className="font-mono">{liveAdmission.admissionNumber}</span> · {liveAdmission.courseName}
                </p>
                <StatusBadge status={liveAdmission.status} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted">
                <span>Agreed <strong className="text-fg tabular-nums">{money(liveAdmission.agreedFeeMinor)}</strong></span>
                <span>Net paid <strong className="text-fg tabular-nums">{money(liveAdmission.netPaidMinor)}</strong></span>
                <span>Outstanding <strong className="text-primary tabular-nums">{money(outstanding)}</strong></span>
                {admissionFeeRemaining > 0 && (
                  <span className="font-medium text-warning">Admission fee due: {money(admissionFeeRemaining)}</span>
                )}
              </div>
              {outstanding > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-fg-subtle">Quick pay:</span>
                  {(admissionFeeRow || admissionFeeRemaining > 0) && (
                    <Button type="button" size="sm" variant="secondary" onClick={quickFillAdmissionFee}>
                      Admission fee ({money(admissionFeeRow ? admissionFeeRow.remainingMinor : admissionFeeRemaining)})
                    </Button>
                  )}
                  {nextInstalments.map((inst) => (
                    <Button
                      key={inst.id}
                      type="button"
                      size="sm"
                      variant={manual && split[inst.id] === toDecimalString(inst.remainingMinor) ? 'primary' : 'secondary'}
                      onClick={() => quickFillInstalment(inst.id, inst.remainingMinor, inst.kind)}
                    >
                      #{inst.sequence} {humanize(inst.kind)} ({money(inst.remainingMinor)})
                    </Button>
                  ))}
                  {outstanding > 0 && (admissionFeeRemaining > 0 || openInstalments.length > 1) && (
                    <Button type="button" size="sm" variant="ghost" onClick={quickFillFullBalance}>
                      Full balance ({money(outstanding)})
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Amount" error={errors.amountMinor?.message} required>
              <MoneyInput autoFocus={!!preset} {...form.register('amountMinor')} />
            </Field>
            <Field label="Payment for">
              <Select
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value as '' | PaymentType)}
                options={MANUAL_PAYMENT_TYPES}
              />
            </Field>
            <Field label="Date" error={errors.paymentDate?.message} required>
              <Input type="date" max={today} {...form.register('paymentDate')} />
            </Field>
            <Field label="Method" error={errors.method?.message} required>
              <Select options={PAYMENT_METHODS.filter((m) => m !== 'finance_disbursement').map((m) => ({ value: m, label: humanize(m) }))} {...form.register('method')} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Reference" hint="UPI ref, cheque number or bank transaction ID." error={errors.referenceNumber?.message}>
              <Input {...form.register('referenceNumber')} />
            </Field>
            <Field label="Notes" error={errors.notes?.message}>
              <Textarea rows={1} {...form.register('notes')} />
            </Field>
          </div>

          <fieldset className="space-y-2">
            <legend className="flex w-full items-center justify-between text-sm font-medium text-fg">
              Fee breakdown on the receipt
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setItemise((v) => !v)}>
                {itemise ? 'Do not itemise' : 'Itemise'}
              </button>
            </legend>
            {!itemise ? (
              <p className="text-xs text-fg-muted">Optional. The receipt shows the amount as course fee.</p>
            ) : (
              <div className="rounded-control border p-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  {FEE_HEADS.map((head) => (
                    <Field key={head} label={FEE_HEAD_LABELS[head]}>
                      <MoneyInput className="h-8" value={heads[head] ?? ''} onChange={(e) => setHeads((h) => ({ ...h, [head]: e.target.value }))} />
                    </Field>
                  ))}
                </div>
                <p className={cn('mt-2 text-right text-xs', headsMismatch ? 'font-medium text-danger' : 'text-fg-muted')}>
                  Itemised {Number.isFinite(headsTotal) ? money(headsTotal) : 'invalid amount'} — must equal {Number.isFinite(enteredMinor) && enteredMinor > 0 ? money(enteredMinor) : 'the payment amount'}
                </p>
              </div>
            )}
          </fieldset>

          {openInstalments.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="flex w-full items-center justify-between text-sm font-medium text-fg">
                Allocation
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={() =>
                    setManual((m) => {
                      if (m) setSplit({});
                      return !m;
                    })
                  }
                >
                  {manual ? 'Allocate automatically' : 'Choose instalments'}
                </button>
              </legend>
              {!manual ? (
                <p className="text-xs text-fg-muted">Applied automatically to the oldest unpaid admission fee / instalment first.</p>
              ) : (
                <div className="overflow-x-auto rounded-control border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-surface-raised text-left text-xs text-fg-subtle uppercase">
                        <th scope="col" className="px-3 py-2 font-medium">Instalment</th>
                        <th scope="col" className="px-3 py-2 font-medium">Due</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Remaining</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Apply</th>
                      </tr>
                    </thead>
                    <tbody>
                      {openInstalments.map((inst) => (
                        <tr key={inst.id} className="border-b last:border-b-0">
                          <td className="px-3 py-2">#{inst.sequence} {humanize(inst.kind)}</td>
                          <td className="px-3 py-2 text-fg-muted tabular-nums">{date(inst.dueDate)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(inst.remainingMinor)}</td>
                          <td className="w-36 px-3 py-1.5">
                            <MoneyInput aria-label={`Apply to instalment ${inst.sequence}`} className="h-8" value={split[inst.id] ?? ''} onChange={(e) => setSplit((s) => ({ ...s, [inst.id]: e.target.value }))} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className={cn('border-t px-3 py-2 text-right text-xs', manualMismatch ? 'font-medium text-danger' : 'text-fg-muted')}>
                    Allocated {Number.isFinite(splitTotal) ? money(splitTotal) : 'invalid amount'} — must equal {Number.isFinite(enteredMinor) && enteredMinor > 0 ? money(enteredMinor) : 'the payment amount'}
                  </p>
                </div>
              )}
            </fieldset>
          )}
        </form>
      </DialogContent>
    </DialogRoot>
  );
}
