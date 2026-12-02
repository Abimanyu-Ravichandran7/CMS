/**
 * Printable payment receipt / refund voucher using the official formal crimson A4
 * receipt template shared with the Bill Generator.
 */

import { formatMoney, type ReceiptDto } from '@ims/shared';
import { renderFormalReceiptPdf } from './bill';

export async function renderReceiptPdf(
  receipt: ReceiptDto,
  _generatedAt: Date,
  _timeZone: string,
  images: { logo: Buffer | null; signature: Buffer | null } = { logo: null, signature: null },
): Promise<Buffer> {
  const { payment, institute, issuer } = receipt;
  const isRefund = payment.direction === 'refund';
  const money = (minor: number) => formatMoney(minor, { currency: institute.currency, locale: institute.locale });
  const feeHeads = payment.feeHeads?.length
    ? payment.feeHeads
    : [{ head: payment.paymentType === 'admission_fee' ? 'registration' : 'tuition', amountMinor: payment.amountMinor }];
  const summaryNote = [
    payment.notes,
    `Student ${payment.studentCode} · Admission ${payment.admissionNumber} · Agreed ${money(receipt.agreedFeeMinor)} · Paid ${money(receipt.totalReceivedMinor)} · Balance ${money(receipt.balanceAfterMinor)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return await renderFormalReceiptPdf(
    {
      documentTitle: `${isRefund ? 'Refund voucher' : 'Receipt'} ${payment.receiptNumber}`,
      badgeTitle: isRefund ? 'REFUND VOUCHER' : 'RECEIPT',
      receiptNumber: payment.receiptNumber,
      receiptDate: payment.paymentDate,
      payerName: payment.studentName,
      courseName: payment.courseName,
      address: receipt.studentAddress ?? null,
      feeHeads,
      totalMinor: payment.amountMinor,
      amountInWords: receipt.amountInWords,
      method: payment.method,
      referenceNumber: payment.referenceNumber,
      notes: summaryNote,
      watermark: payment.status === 'reversed' ? 'REVERSED' : null,
      statusNotice: payment.status === 'reversed' ? `Reversed: ${payment.reversalReason ?? ''}` : null,
      hideTerms: isRefund,
      verifyUrl: receipt.verifyUrl,
    },
    issuer,
    institute,
    images,
  );
}
