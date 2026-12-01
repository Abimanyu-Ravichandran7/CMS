/**
 * The bill generator (the old receipt generator, inside the CRM). Owner-only
 * unless the owner grants "Generate bills".
 *
 *   - Walk-in: anyone without an admission (workshops, certificates, short
 *     courses). Numbered in the old generator's series; drafts allowed.
 *   - Student: records a real payment on the admission (with the same fee
 *     breakdown), so balances and instalments stay right.
 */

import {
  amountInWords,
  DEFAULT_RECEIPT_TERMS,
  FEE_HEAD_LABELS,
  FEE_HEADS,
  PAYMENT_METHODS,
  todayInZone,
  toMinor,
  type FeeHead,
} from '@ims/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, FileText, Plus, Printer, RotateCcw, Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/auth/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { Field } from '@/components/ui/Field';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedItem, SegmentedList } from '@/components/ui/Segmented';
import { api, ApiRequestError, fetchFile, saveBlob } from '@/lib/api';
import { date, getFormatConfig, humanize, money } from '@/utils/format';
import { RecordPaymentDialog } from '../payments/RecordPaymentDialog';
import { ReceiptTemplate, ReceiptTemplatePreview } from './ReceiptTemplate';

interface Bill {
  id: string;
  billNumber: number | null;
  billDate: string;
  payerName: string;
  courseName: string | null;
  address: string | null;
  phone: string | null;
  feeHeads: { head: string; amountMinor: number }[];
  totalMinor: number;
  amountInWords?: string;
  method: string;
  referenceNumber: string | null;
  notes: string | null;
  terms?: string | null;
  status: 'draft' | 'issued' | 'cancelled';
  cancelReason: string | null;
  verifyUrl?: string | null;
}

const METHODS = PAYMENT_METHODS.filter((m) => m !== 'finance_disbursement');
const TONE = { draft: 'neutral', issued: 'success', cancelled: 'danger' } as const;

interface FormState {
  billDate: string;
  billNumber: string;
  payerName: string;
  courseName: string;
  address: string;
  phone: string;
  heads: Record<string, string>;
  method: string;
  referenceNumber: string;
  notes: string;
  terms: string;
}

const blank = (today: string, defaultTerms: string): FormState => ({
  billDate: today,
  billNumber: '',
  payerName: '',
  courseName: '',
  address: '',
  phone: '',
  heads: {},
  method: 'cash',
  referenceNumber: '',
  notes: '',
  terms: defaultTerms,
});

function minorOf(value: string | undefined): number {
  try {
    return value?.trim() ? toMinor(value) : 0;
  } catch {
    return Number.NaN;
  }
}

async function download(bill: Bill, print = false) {
  try {
    const file = await fetchFile(`/bills/${bill.id}/pdf`, { fallbackName: `receipt-${bill.billNumber}.pdf` });
    if (print) {
      const url = URL.createObjectURL(file.blob);
      const win = window.open(url, '_blank', 'noopener');
      if (!win) saveBlob(file);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else {
      saveBlob(file);
    }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Could not download the bill');
  }
}

export function BillGeneratorPage() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const today = todayInZone(getFormatConfig().timeZone);
  const defaultTerms = auth.institute?.receiptTerms?.trim() || DEFAULT_RECEIPT_TERMS;
  const [mode, setMode] = useState<'walk-in' | 'student'>('walk-in');
  const [form, setForm] = useState<FormState>(() => blank(today, defaultTerms));
  const [editingDraft, setEditingDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cancelling, setCancelling] = useState<Bill | null>(null);
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());

  const history = useQuery({ queryKey: ['bills', term], queryFn: () => api.get<Bill[]>(`/bills${term ? `?q=${encodeURIComponent(term)}` : ''}`) });

  const lines = FEE_HEADS.map((head) => ({ head, amountMinor: minorOf(form.heads[head]) })).filter((l) => l.amountMinor !== 0);
  const total = lines.reduce((sum, l) => sum + l.amountMinor, 0);
  const valid = Number.isFinite(total) && total > 0 && form.payerName.trim().length > 0;

  const body = () => ({
    billDate: form.billDate,
    payerName: form.payerName,
    courseName: form.courseName || undefined,
    address: form.address || undefined,
    phone: form.phone || undefined,
    feeHeads: lines,
    method: form.method,
    referenceNumber: form.referenceNumber || undefined,
    notes: form.notes || undefined,
    terms: form.terms.trim() || undefined,
    ...(form.billNumber.trim() ? { billNumber: Number(form.billNumber) } : {}),
  });

  const reset = () => {
    setForm(blank(today, defaultTerms));
    setEditingDraft(null);
    setError(null);
    void queryClient.invalidateQueries({ queryKey: ['bills'] });
  };
  const fail = (e: unknown) => setError(e instanceof ApiRequestError ? (e.fields?.[0]?.message ?? e.message) : 'Could not save the bill.');

  const issue = useMutation({
    mutationFn: async () => {
      if (editingDraft) {
        await api.put(`/bills/${editingDraft}`, body());
        return await api.post<Bill>(`/bills/${editingDraft}/issue`, form.billNumber.trim() ? { billNumber: Number(form.billNumber) } : {});
      }
      return await api.post<Bill>('/bills', body());
    },
    onSuccess: async (bill) => {
      toast.success(`Bill ${bill.billNumber} issued`);
      reset();
      await download(bill);
    },
    onError: fail,
  });

  const saveDraft = useMutation({
    mutationFn: () => (editingDraft ? api.put<Bill>(`/bills/${editingDraft}`, body()) : api.post<Bill>('/bills/drafts', body())),
    onSuccess: () => {
      toast.success('Draft saved');
      reset();
    },
    onError: fail,
  });

  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post<Bill>(`/bills/${id}/cancel`, { reason }),
    onSuccess: (bill) => {
      toast.success(`Bill ${bill.billNumber} cancelled`);
      setCancelling(null);
      void queryClient.invalidateQueries({ queryKey: ['bills'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not cancel'),
  });

  const removeDraft = useMutation({
    mutationFn: (id: string) => api.delete(`/bills/${id}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['bills'] }),
  });

  const openDraft = (b: Bill) => {
    setMode('walk-in');
    setEditingDraft(b.id);
    setForm({
      billDate: b.billDate,
      billNumber: '',
      payerName: b.payerName,
      courseName: b.courseName ?? '',
      address: b.address ?? '',
      phone: b.phone ?? '',
      heads: Object.fromEntries(b.feeHeads.map((l) => [l.head, String(l.amountMinor / 100)])),
      method: b.method,
      referenceNumber: b.referenceNumber ?? '',
      notes: b.notes ?? '',
      terms: b.terms?.trim() || defaultTerms,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const words = useMemo(() => (Number.isFinite(total) && total > 0 ? amountInWords(total) : ''), [total]);
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="space-y-6">
      <PageHeader title="Bill generator" description="Write a receipt for a walk-in payer, or record a student's payment with its fee breakdown. Bills print with the institute's logo, signature and terms." />

      <SegmentedList label="Who is paying" className="inline-flex gap-1 rounded-control border bg-surface p-1">
        <SegmentedItem selected={mode === 'walk-in'} onClick={() => setMode('walk-in')}>Walk-in (no admission)</SegmentedItem>
        <SegmentedItem selected={mode === 'student'} onClick={() => setMode('student')}>Admitted student</SegmentedItem>
      </SegmentedList>

      {mode === 'student' ? (
        <Card>
          <CardContent className="space-y-3 py-6">
            <p className="text-sm text-fg-muted">A student's bill is a payment on their admission, so their balance and instalments update. Choose the admission, enter the amount and itemise the fee heads.</p>
            {auth.can('payments:write') ? (
              <Button onClick={() => setPaymentOpen(true)}><Plus aria-hidden className="size-4" /> Record a student payment</Button>
            ) : (
              <p className="text-sm text-danger">Recording student payments also needs the "Fees & payments: create" permission.</p>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(380px,500px)]">
          <Card>
            <CardHeader>
              <CardTitle>{editingDraft ? 'Draft bill' : 'New bill'}</CardTitle>
              <CardDescription>The bill number is given when it is issued: the next in the series, or one you type if it is free.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {error && <p role="alert" className="text-sm text-danger">{error}</p>}
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Date" required><Input type="date" max={today} value={form.billDate} onChange={(e) => set({ billDate: e.target.value })} /></Field>
                <Field label="Bill number" hint="Leave blank for the next number."><Input inputMode="numeric" value={form.billNumber} onChange={(e) => set({ billNumber: e.target.value.replace(/\D/g, '') })} /></Field>
                <Field label="Paid by" required>
                  <Select options={METHODS.map((m) => ({ value: m, label: humanize(m) }))} value={form.method} onChange={(e) => set({ method: e.target.value })} />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Received from" required><Input value={form.payerName} onChange={(e) => set({ payerName: e.target.value })} /></Field>
                <Field label="Course / for"><Input value={form.courseName} onChange={(e) => set({ courseName: e.target.value })} /></Field>
                <Field label="Phone"><Input type="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
                <Field label="Transaction reference"><Input value={form.referenceNumber} onChange={(e) => set({ referenceNumber: e.target.value })} /></Field>
              </div>
              <Field label="Address"><Textarea rows={2} value={form.address} onChange={(e) => set({ address: e.target.value })} /></Field>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-fg">Fees</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  {FEE_HEADS.map((head) => (
                    <Field key={head} label={FEE_HEAD_LABELS[head]}>
                      <MoneyInput value={form.heads[head] ?? ''} onChange={(e) => set({ heads: { ...form.heads, [head]: e.target.value } })} />
                    </Field>
                  ))}
                </div>
              </fieldset>
              <Field label="Note"><Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-fg">Terms &amp; conditions</span>
                  <button
                    type="button"
                    onClick={() => set({ terms: defaultTerms })}
                    className="inline-flex items-center gap-1 text-xs text-fg-muted transition-colors hover:text-primary"
                  >
                    <RotateCcw aria-hidden className="size-3" />
                    Reset default terms
                  </button>
                </div>
                <Textarea
                  aria-label="Terms & conditions"
                  rows={6}
                  value={form.terms}
                  onChange={(e) => set({ terms: e.target.value })}
                  placeholder="UPPERCASE lines print as headings; '1. ...' lines print as numbered clauses."
                />
                <p className="text-xs text-fg-subtle">Printed in two balanced columns on the receipt template (CAPITALISED lines become headings).</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button loading={issue.isPending} disabled={!valid} onClick={() => issue.mutate()}><Download aria-hidden className="size-4" /> Save & download</Button>
                <Button variant="secondary" loading={saveDraft.isPending} disabled={!valid} onClick={() => saveDraft.mutate()}>Save draft</Button>
                {(editingDraft || form.payerName) && <Button variant="ghost" onClick={reset}>Clear</Button>}
              </div>
            </CardContent>
          </Card>

          <Card aria-label="Bill preview" className="self-start">
            <CardHeader>
              <CardTitle>Receipt preview</CardTitle>
              <CardDescription>Live A4 template matching the digital receipt design.</CardDescription>
            </CardHeader>
            <CardContent>
              <ReceiptTemplatePreview
                institute={auth.institute}
                data={{
                  billNumber: form.billNumber.trim() || 'DRAFT',
                  billDate: form.billDate,
                  payerName: form.payerName,
                  courseName: form.courseName || null,
                  address: form.address || null,
                  feeHeads: lines.map((l) => ({ head: l.head, amountMinor: Number.isFinite(l.amountMinor) ? l.amountMinor : 0 })),
                  totalMinor: Number.isFinite(total) ? total : 0,
                  amountInWords: words || 'Rupees Zero Only',
                  method: form.method,
                  referenceNumber: form.referenceNumber || null,
                  notes: form.notes || null,
                  terms: form.terms,
                }}
              />
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Bill history</CardTitle>
          <CardDescription>Issued bills are never edited or deleted: cancel one with a reason and write a new one.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input aria-label="Search bills" placeholder="Bill number, name or course" value={q} onChange={(e) => setQ(e.target.value)} leading={<Search aria-hidden className="size-4" />} />
          {history.isPending ? (
            <LoadingBlock />
          ) : history.isError ? (
            <ErrorState error={history.error} onRetry={() => void history.refetch()} />
          ) : history.data.length === 0 ? (
            <EmptyState icon={FileText} title={term ? 'No bills match' : 'No bills yet'} description="Bills you issue or save as drafts appear here." compact />
          ) : (
            <div className="overflow-x-auto rounded-control border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-surface-raised text-left text-xs text-fg-subtle uppercase">
                    <th scope="col" className="px-3 py-2 font-medium">No.</th>
                    <th scope="col" className="px-3 py-2 font-medium">Date</th>
                    <th scope="col" className="px-3 py-2 font-medium">Received from</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.map((b) => (
                    <tr key={b.id} className="border-b last:border-b-0">
                      <td className="px-3 py-2 font-mono tabular-nums">{b.billNumber ?? '—'}</td>
                      <td className="px-3 py-2 tabular-nums">{date(b.billDate)}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium text-fg">{b.payerName}</span>
                        {b.courseName && <span className="block text-xs text-fg-muted">{b.courseName}</span>}
                        {b.status === 'cancelled' && b.cancelReason && <span className="block text-xs text-danger">Cancelled: {b.cancelReason}</span>}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{money(b.totalMinor)}</td>
                      <td className="px-3 py-2"><Badge tone={TONE[b.status]}>{b.status}</Badge></td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap justify-end gap-1">
                          {b.status === 'draft' ? (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => openDraft(b)}>Open</Button>
                              <Button size="sm" variant="ghost" onClick={() => removeDraft.mutate(b.id)}>Delete</Button>
                            </>
                          ) : (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => setPreviewBill(b)}><Eye aria-hidden className="size-3.5" /> View</Button>
                              <Button size="sm" variant="secondary" onClick={() => void download(b)}><Download aria-hidden className="size-3.5" /> PDF</Button>
                            </>
                          )}
                          {b.status === 'issued' && <Button size="sm" variant="ghost" onClick={() => setCancelling(b)}>Cancel</Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <RecordPaymentDialog open={paymentOpen} onOpenChange={setPaymentOpen} />
      <DialogRoot open={previewBill !== null} onOpenChange={(o) => !o && setPreviewBill(null)}>
        <DialogContent
          title={previewBill ? `Receipt ${previewBill.billNumber ?? 'Draft'}` : 'Receipt'}
          size="lg"
          footer={
            previewBill && (
              <>
                <Button variant="secondary" onClick={() => void download(previewBill, true)}>
                  <Printer aria-hidden className="size-4" /> Print PDF
                </Button>
                <Button onClick={() => void download(previewBill)}>
                  <Download aria-hidden className="size-4" /> Download PDF
                </Button>
              </>
            )
          }
        >
          {previewBill && (
            <div className="overflow-x-auto">
              <div className="mx-auto w-fit">
                <ReceiptTemplate
                  institute={auth.institute}
                  data={{
                    billNumber: previewBill.billNumber,
                    billDate: previewBill.billDate,
                    payerName: previewBill.payerName,
                    courseName: previewBill.courseName,
                    address: previewBill.address,
                    feeHeads: previewBill.feeHeads,
                    totalMinor: previewBill.totalMinor,
                    amountInWords: previewBill.amountInWords ?? amountInWords(previewBill.totalMinor),
                    method: previewBill.method,
                    referenceNumber: previewBill.referenceNumber,
                    notes: previewBill.notes,
                    terms: previewBill.terms,
                    status: previewBill.status,
                    verifyUrl: previewBill.verifyUrl,
                  }}
                />
              </div>
            </div>
          )}
        </DialogContent>
      </DialogRoot>
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={cancelling ? `Cancel bill ${cancelling.billNumber}?` : 'Cancel bill'}
        description="The bill stays in the history, marked cancelled. Give the reason for the audit trail."
        confirmLabel="Cancel bill"
        tone="danger"
        requireReason
        loading={cancel.isPending}
        onConfirm={(reason) => {
          if (cancelling) cancel.mutate({ id: cancelling.id, reason });
        }}
      />
    </div>
  );
}
