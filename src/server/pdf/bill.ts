/**
 * A bill from the bill generator, laid out like the institute's printed
 * receipts: logo and issuer, bill number and date, the payer, the fee heads
 * with the total in words, payment details, the note, the signature image
 * and signatory, the terms, and the link to check it.
 */

import { FEE_HEAD_LABELS, formatDateOnly, formatMoney, type FeeHead, type InstituteInfo, type ReceiptIssuer } from '@ims/shared';
import type { BillDto } from '../modules/bills/bills.service';
import { createDocument, drawHeader, drawTable, PDF_COLORS, stampFooters, toBuffer } from './document';

const label = (value: string) => value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export async function renderBillPdf(
  bill: BillDto,
  issuer: ReceiptIssuer,
  institute: InstituteInfo,
  images: { logo: Buffer | null; signature: Buffer | null },
  generatedAt: Date,
  timeZone: string,
): Promise<Buffer> {
  const money = (minor: number) => formatMoney(minor, { currency: institute.currency, locale: institute.locale });
  const doc = createDocument(`Bill ${bill.billNumber}`);
  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;

  drawHeader(
    doc,
    {
      name: issuer.legalName || issuer.name,
      logo: images.logo,
      lines: [
        issuer.address,
        [issuer.phone, issuer.email, issuer.website].filter(Boolean).join(' · '),
        [issuer.cin ? `CIN ${issuer.cin}` : null, issuer.taxId ? `GSTIN ${issuer.taxId}` : null].filter(Boolean).join(' · '),
      ].filter((line): line is string => !!line),
    },
    'RECEIPT',
    [`No. ${bill.billNumber}`, `Date ${formatDateOnly(bill.billDate, institute.locale)}`],
  );

  if (bill.status === 'cancelled') {
    doc.save();
    doc.rotate(-30, { origin: [doc.page.width / 2, doc.page.height / 2] });
    doc.font('Inter-SemiBold').fontSize(80).fillColor(PDF_COLORS.danger).opacity(0.12);
    doc.text('CANCELLED', 0, doc.page.height / 2 - 60, { width: doc.page.width, align: 'center' });
    doc.restore();
    doc.opacity(1);
  }

  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.subtle).text('Received with thanks from', left, doc.y);
  doc.font('Inter-SemiBold').fontSize(13).fillColor(PDF_COLORS.ink).text(bill.payerName);
  const details = [bill.courseName, bill.address].filter(Boolean).join(' · ');
  if (details) doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(details, { width });
  doc.y += 12;

  drawTable(
    doc,
    [
      { header: 'Particulars', width: width * 0.7 },
      { header: 'Amount', width: width * 0.3, align: 'right' },
    ],
    [...bill.feeHeads.map((l) => [FEE_HEAD_LABELS[l.head as FeeHead] ?? l.head, money(l.amountMinor)]), ['Total', money(bill.totalMinor)]],
    { zebra: true, boldLastRow: true },
  );
  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(`Amount in words: ${bill.amountInWords}`, left, doc.y, { width });
  doc.y += 8;
  drawTable(
    doc,
    [
      { header: 'Paid by', width: width * 0.35 },
      { header: 'Reference', width: width * 0.65 },
    ],
    [[label(bill.method), bill.referenceNumber ?? '—']],
  );

  if (bill.status === 'cancelled') {
    doc.font('Inter-SemiBold').fontSize(9.5).fillColor(PDF_COLORS.danger).text(`This bill was cancelled: ${bill.cancelReason ?? ''}`, left, doc.y, { width });
    doc.y += 6;
  }
  if (bill.notes) doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(`Note: ${bill.notes}`, left, doc.y, { width });
  if (issuer.receiptNote) {
    doc.y += 4;
    doc.font('Inter-SemiBold').fontSize(9).fillColor(PDF_COLORS.ink).text(issuer.receiptNote, left, doc.y, { width });
  }

  // Signature block, right-aligned.
  doc.y += 16;
  const colX = left + width * 0.55;
  const colW = width * 0.45;
  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(`For ${issuer.legalName || issuer.name}`, colX, doc.y, { width: colW, align: 'right' });
  if (images.signature) {
    try {
      doc.image(images.signature, colX + colW - 140, doc.y + 4, { fit: [140, 46], align: 'right' });
    } catch {
      // An unreadable image is skipped; the signature line still prints.
    }
  }
  doc.y += 54;
  if (issuer.signatoryName) doc.font('Inter-SemiBold').fontSize(9.5).fillColor(PDF_COLORS.ink).text(issuer.signatoryName, colX, doc.y, { width: colW, align: 'right' });
  doc.font('Inter').fontSize(8.5).fillColor(PDF_COLORS.subtle).text('Authorised signatory', colX, doc.y, { width: colW, align: 'right' });
  doc.x = left;

  if (bill.verifyUrl) {
    doc.y += 12;
    doc.font('Inter').fontSize(8.5).fillColor(PDF_COLORS.muted).text(`Check this receipt is genuine: ${bill.verifyUrl}`, left, doc.y, { width });
  }

  if (issuer.receiptTerms) {
    doc.y += 16;
    for (const raw of issuer.receiptTerms.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const heading = line === line.toUpperCase() && /[A-Z]/.test(line) && !/^\d+[.)]/.test(line);
      doc.font(heading ? 'Inter-SemiBold' : 'Inter').fontSize(heading ? 8.5 : 7.5).fillColor(heading ? PDF_COLORS.ink : PDF_COLORS.muted).text(line, left, doc.y + (heading ? 4 : 0), { width });
    }
  }

  const stamp = new Intl.DateTimeFormat(institute.locale, { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(generatedAt);
  stampFooters(doc, `Computer-generated receipt. Generated ${stamp}.`);
  return await toBuffer(doc);
}
