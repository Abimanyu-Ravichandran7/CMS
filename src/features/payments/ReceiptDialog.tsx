import type { InstituteInfo, ReceiptDto } from '@ims/shared';
import { Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { DialogContent, DialogRoot } from '@/components/ui/Dialog';
import { ErrorState, LoadingBlock } from '@/components/ui/Feedback';
import { fetchFile, saveBlob } from '@/lib/api';
import { money } from '@/utils/format';
import { ReceiptTemplatePreview, type ReceiptTemplateData } from '../bills/ReceiptTemplate';
import { useReceipt } from './api';

function buildTemplateInput(r: ReceiptDto): { data: ReceiptTemplateData; institute: InstituteInfo } {
  const isRefund = r.payment.direction === 'refund';
  const feeHeads = r.payment.feeHeads?.length
    ? r.payment.feeHeads
    : [{ head: r.payment.paymentType === 'admission_fee' ? 'registration' : 'tuition', amountMinor: r.payment.amountMinor }];
  const summaryNote = [
    r.payment.status === 'reversed' ? `Reversed: ${r.payment.reversalReason ?? ''}` : null,
    r.payment.notes,
    `Student ${r.payment.studentCode} · Admission ${r.payment.admissionNumber} · Agreed ${money(r.agreedFeeMinor)} · Paid ${money(r.totalReceivedMinor)} · Balance ${money(r.balanceAfterMinor)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    data: {
      title: isRefund ? 'REFUND VOUCHER' : 'RECEIPT',
      watermark: r.payment.status === 'reversed' ? 'REVERSED' : undefined,
      billNumber: r.payment.receiptNumber,
      billDate: r.payment.paymentDate,
      payerName: r.payment.studentName,
      courseName: r.payment.courseName,
      address: r.studentAddress ?? null,
      feeHeads,
      totalMinor: r.payment.amountMinor,
      amountInWords: r.amountInWords,
      method: r.payment.method,
      referenceNumber: r.payment.referenceNumber,
      notes: summaryNote,
      terms: r.issuer.receiptTerms,
      hideTerms: isRefund,
      verifyUrl: r.verifyUrl,
    },
    institute: {
      ...r.institute,
      name: r.issuer.name,
      legalName: r.issuer.legalName,
      address: r.issuer.address,
      phone: r.issuer.phone,
      email: r.issuer.email,
      website: r.issuer.website,
      taxId: r.issuer.taxId,
      cin: r.issuer.cin,
      receiptNote: r.issuer.receiptNote,
      receiptTerms: r.issuer.receiptTerms,
      signatoryName: r.issuer.signatoryName,
    },
  };
}

/** On-screen receipt preview, using the same official crimson A4 template as the Bill Generator. */
export function ReceiptDialog({ paymentId, onOpenChange }: { paymentId: string | null; onOpenChange: (open: boolean) => void }) {
  const receipt = useReceipt(paymentId);
  const r = receipt.data;

  const download = async (print: boolean) => {
    if (!paymentId) return;
    try {
      const file = await fetchFile(`/payments/${paymentId}/receipt.pdf`, { fallbackName: `${r?.payment.receiptNumber || 'receipt'}.pdf` });
      if (print) {
        const url = URL.createObjectURL(file.blob);
        const win = window.open(url, '_blank', 'noopener');
        if (!win) saveBlob(file);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        saveBlob(file);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not download the receipt');
    }
  };

  const rendered = r ? buildTemplateInput(r) : null;

  return (
    <DialogRoot open={!!paymentId} onOpenChange={onOpenChange}>
      <DialogContent
        title={r ? `${r.payment.direction === 'refund' ? 'Refund voucher' : 'Receipt'} ${r.payment.receiptNumber}` : 'Receipt'}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => void download(true)} disabled={!r}><Printer aria-hidden className="size-4" /> Print PDF</Button>
            <Button onClick={() => void download(false)} disabled={!r}><Download aria-hidden className="size-4" /> Download PDF</Button>
          </>
        }
      >
        {receipt.isPending ? (
          <LoadingBlock />
        ) : receipt.isError ? (
          <ErrorState error={receipt.error} onRetry={() => void receipt.refetch()} />
        ) : rendered ? (
          <ReceiptTemplatePreview data={rendered.data} institute={rendered.institute} />
        ) : null}
      </DialogContent>
    </DialogRoot>
  );
}
