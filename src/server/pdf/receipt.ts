/**
 * Printable payment receipt / refund voucher.
 */

import { FEE_HEAD_LABELS, formatDateOnly, formatMoney, type FeeHead, type ReceiptDto } from '@ims/shared';
import { createDocument, drawHeader, drawTable, PDF_COLORS, stampFooters, toBuffer, type Doc } from './document';

const label = (value: string) => value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export async function renderReceiptPdf(
  receipt: ReceiptDto,
  generatedAt: Date,
  timeZone: string,
  images: { logo: Buffer | null; signature: Buffer | null } = { logo: null, signature: null },
): Promise<Buffer> {
  const { payment, institute, issuer } = receipt;
  const money = (minor: number) => formatMoney(minor, { currency: institute.currency, locale: institute.locale });
  const isRefund = payment.direction === 'refund';
  const doc = createDocument(`${isRefund ? 'Refund voucher' : 'Receipt'} ${payment.receiptNumber}`);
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
    isRefund ? 'REFUND VOUCHER' : 'PAYMENT RECEIPT',
    [`No. ${payment.receiptNumber}`, `Date ${formatDateOnly(payment.paymentDate, institute.locale)}`],
  );

  if (payment.status === 'reversed') {
    doc.save();
    doc.rotate(-30, { origin: [doc.page.width / 2, doc.page.height / 2] });
    doc.font('Inter-SemiBold').fontSize(80).fillColor(PDF_COLORS.danger).opacity(0.12);
    doc.text('REVERSED', 0, doc.page.height / 2 - 60, { width: doc.page.width, align: 'center' });
    doc.restore();
    doc.opacity(1);
  }

  // Party block
  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.subtle).text(isRefund ? 'Refunded to' : 'Received with thanks from', left, doc.y);
  doc.font('Inter-SemiBold').fontSize(13).fillColor(PDF_COLORS.ink).text(payment.studentName);
  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(`Student ${payment.studentCode} · Admission ${payment.admissionNumber} · ${payment.courseName}`);
  doc.y += 12;

  // Amount box
  const boxTop = doc.y;
  doc.roundedRect(left, boxTop, width, 62, 6).fillAndStroke(PDF_COLORS.band, PDF_COLORS.rule);
  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.subtle).text('Amount', left + 14, boxTop + 10);
  doc.font('Inter-SemiBold').fontSize(20).fillColor(PDF_COLORS.ink).text(money(payment.amountMinor), left + 14, boxTop + 22);
  doc.font('Inter').fontSize(8.5).fillColor(PDF_COLORS.muted).text(receipt.amountInWords, left + width * 0.42, boxTop + 26, { width: width * 0.55, align: 'right' });
  doc.y = boxTop + 76;
  doc.x = left;

  if (payment.feeHeads?.length) {
    doc.font('Inter-SemiBold').fontSize(10).fillColor(PDF_COLORS.ink).text('Particulars', left, doc.y);
    doc.y += 4;
    drawTable(
      doc,
      [
        { header: 'Fee', width: width * 0.7 },
        { header: 'Amount', width: width * 0.3, align: 'right' },
      ],
      [
        ...payment.feeHeads.map((l) => [FEE_HEAD_LABELS[l.head as FeeHead] ?? l.head, money(l.amountMinor)]),
        ['Total', money(payment.amountMinor)],
      ],
      { zebra: true, boldLastRow: true },
    );
  }

  drawTable(
    doc,
    [
      { header: 'Method', width: width * 0.25 },
      { header: 'Reference', width: width * 0.3 },
      { header: 'Type', width: width * 0.2 },
      { header: 'Recorded by', width: width * 0.25 },
    ],
    [[label(payment.method), payment.referenceNumber ?? '—', label(payment.paymentType), payment.recordedByName ?? '—']],
  );

  if (!isRefund && payment.allocations.length) {
    doc.font('Inter-SemiBold').fontSize(10).fillColor(PDF_COLORS.ink).text('Applied to', left, doc.y);
    doc.y += 4;
    drawTable(
      doc,
      [
        { header: 'Instalment', width: width * 0.4 },
        { header: 'Due date', width: width * 0.3 },
        { header: 'Amount', width: width * 0.3, align: 'right' },
      ],
      payment.allocations.map((a) => [
        a.instalmentSequence ? `Instalment ${a.instalmentSequence}` : 'Course fee (unscheduled)',
        a.instalmentDueDate ? formatDateOnly(a.instalmentDueDate, institute.locale) : '—',
        money(a.amountMinor),
      ]),
      { zebra: true },
    );
  }

  drawTable(
    doc,
    [
      { header: 'Agreed fee', width: width / 3, align: 'right' },
      { header: 'Received to date', width: width / 3, align: 'right' },
      { header: 'Balance due', width: width / 3, align: 'right' },
    ],
    [[money(receipt.agreedFeeMinor), money(receipt.totalReceivedMinor), money(receipt.balanceAfterMinor)]],
    { boldLastRow: true },
  );

  if (payment.status === 'reversed') {
    doc.font('Inter-SemiBold').fontSize(9.5).fillColor(PDF_COLORS.danger).text(`This receipt was reversed: ${payment.reversalReason ?? ''}`, left, doc.y);
    doc.y += 6;
  }
  if (payment.notes) {
    doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(`Note: ${payment.notes}`, left, doc.y, { width });
  }
  if (issuer.receiptNote && !isRefund) {
    doc.y += 4;
    doc.font('Inter-SemiBold').fontSize(9).fillColor(PDF_COLORS.ink).text(issuer.receiptNote, left, doc.y, { width });
  }

  // Signatory, right-aligned, as on the institute's printed receipts.
  doc.y += 18;
  const signTop = doc.y;
  doc.font('Inter').fontSize(9).fillColor(PDF_COLORS.muted).text(`For ${issuer.legalName || issuer.name}`, left + width * 0.5, signTop, { width: width * 0.5, align: 'right' });
  if (images.signature) {
    try {
      doc.image(images.signature, left + width - 140, doc.y + 4, { fit: [140, 46], align: 'right' });
      doc.y += 32;
    } catch {
      // An unreadable image is skipped; the signature line still prints.
    }
  }
  doc.y += 22;
  if (issuer.signatoryName) doc.font('Inter-SemiBold').fontSize(9.5).fillColor(PDF_COLORS.ink).text(issuer.signatoryName, left + width * 0.5, doc.y, { width: width * 0.5, align: 'right' });
  doc.font('Inter').fontSize(8.5).fillColor(PDF_COLORS.subtle).text('Authorised signatory', left + width * 0.5, doc.y, { width: width * 0.5, align: 'right' });
  doc.x = left;

  if (receipt.verifyUrl) {
    doc.y += 12;
    doc.font('Inter').fontSize(8.5).fillColor(PDF_COLORS.muted).text(`Check this ${isRefund ? 'voucher' : 'receipt'} is genuine: ${receipt.verifyUrl}`, left, doc.y, { width });
  }

  if (issuer.receiptTerms && !isRefund) drawTerms(doc, issuer.receiptTerms, left, width);

  const stamp = new Intl.DateTimeFormat(institute.locale, { timeZone, dateStyle: 'medium', timeStyle: 'short' }).format(generatedAt);
  stampFooters(doc, `Computer-generated ${isRefund ? 'voucher' : 'receipt'}. Generated ${stamp}.`);
  return await toBuffer(doc);
}

/** Terms: CAPITALISED lines are headings, everything else a term (as written in settings). */
function drawTerms(doc: Doc, terms: string, left: number, width: number): void {
  doc.y += 16;
  for (const raw of terms.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line === line.toUpperCase() && /[A-Z]/.test(line) && !/^\d+[.)]/.test(line);
    if (heading) {
      doc.y += 4;
      doc.font('Inter-SemiBold').fontSize(8.5).fillColor(PDF_COLORS.ink).text(line, left, doc.y, { width });
    } else {
      doc.font('Inter').fontSize(7.5).fillColor(PDF_COLORS.muted).text(line, left, doc.y, { width });
    }
  }
}
