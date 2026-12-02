/**
 * Formal A4 receipt PDF modeled on digital-receipt-generator/ReceiptDocument.tsx:
 * crimson frame (#8b0000), centered institute header, RECEIPT pill, dotted
 * payer fields, 6-row fee schedule, amount in words, payment details, 2-column
 * Terms & Conditions / Refund of Fee, dual signatures, and crimson footer note.
 */

import {
  DEFAULT_RECEIPT_NOTE,
  DEFAULT_RECEIPT_TERMS,
  FEE_HEAD_LABELS,
  FEE_HEADS,
  formatDateOnly,
  formatMoney,
  parseTerms,
  splitTermsIntoColumns,
  type FeeHead,
  type InstituteInfo,
  type ReceiptIssuer,
  type TermsEntry,
} from '@ims/shared';
import PDFDocument from 'pdfkit';
import type { BillDto } from '../modules/bills/bills.service';
import { createDocument, getLogoBuffer, PDF_COLORS, toBuffer, type Doc } from './document';

const CRIMSON = '#8b0000';
const CRIMSON_SOFT = '#fbeeee';
const CRIMSON_TINT = '#fdf7f7';
const CRIMSON_RULE = '#e5d6d6';
const GRID_RULE = '#9ca3af';

const label = (value: string) => value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

function drawDottedField(doc: Doc, x: number, width: number, y: number, fieldLabel: string, value: string): number {
  doc.font('Inter-SemiBold').fontSize(9.5).fillColor('#000000').text(`${fieldLabel}:`, x, y, { continued: false });
  const labelW = doc.widthOfString(`${fieldLabel}:`) + 8;
  const lineX = x + labelW;
  const lineW = Math.max(40, width - labelW);
  doc.font('Inter').fontSize(9.5).fillColor('#000000').text(value || '—', lineX + 3, y, { width: lineW - 6 });
  const baseline = Math.max(y + 13, doc.y + 1);
  doc.save().strokeColor('#000000').lineWidth(0.6).dash(1.5, { space: 2 }).moveTo(lineX, baseline).lineTo(x + width, baseline).stroke().undash().restore();
  return baseline + 7;
}

function measureTermsColumn(doc: Doc, entries: TermsEntry[], colWidth: number): number {
  let h = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry.kind === 'heading') {
      if (i > 0) h += 4;
      doc.font('Inter-SemiBold').fontSize(7.2);
      h += doc.heightOfString(entry.text, { width: colWidth }) + 2;
    } else {
      doc.font('Inter').fontSize(6.6);
      h += doc.heightOfString(entry.text, { width: colWidth - 13 }) + 1.5;
    }
  }
  return h;
}

function drawTermsColumn(doc: Doc, entries: TermsEntry[], x: number, y: number, colWidth: number): void {
  let cy = y;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry.kind === 'heading') {
      if (i > 0) cy += 4;
      doc.font('Inter-SemiBold').fontSize(7.2).fillColor(CRIMSON).text(entry.text, x, cy, { width: colWidth });
      cy = doc.y + 1.5;
    } else {
      doc.font('Inter-SemiBold').fontSize(6.6).fillColor('#000000').text(entry.number ? `${entry.number}.` : '', x, cy, { width: 12 });
      doc.font('Inter').fontSize(6.6).fillColor('#000000').text(entry.text, x + 12, cy, { width: colWidth - 12 });
      cy = doc.y + 1.5;
    }
  }
}

export interface FormalReceiptPdfInput {
  documentTitle: string;
  badgeTitle?: string;
  receiptNumber: string;
  receiptDate: string;
  payerName: string;
  courseName?: string | null;
  address?: string | null;
  feeHeads: { head: string; amountMinor: number }[];
  totalMinor: number;
  amountInWords: string;
  method: string;
  referenceNumber?: string | null;
  notes?: string | null;
  watermark?: string | null;
  statusNotice?: string | null;
  hideTerms?: boolean;
  verifyUrl?: string | null;
}

export async function renderFormalReceiptPdf(
  input: FormalReceiptPdfInput,
  issuer: ReceiptIssuer,
  institute: InstituteInfo,
  images: { logo: Buffer | null; signature: Buffer | null },
): Promise<Buffer> {
  const money = (minor: number) => formatMoney(minor, { currency: institute.currency, locale: institute.locale });
  const doc = createDocument(input.documentTitle);
  doc.page.margins = { top: 20, bottom: 20, left: 20, right: 20 };

  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const frameX = 20;
  const frameY = 20;
  const frameW = pageW - 40;
  const frameH = pageH - 40;
  const innerX = frameX + 24;
  const innerW = frameW - 48;

  // Outer formal border + 5pt crimson top accent matching .rd-frame
  doc.save().lineWidth(1.2).strokeColor(CRIMSON).rect(frameX, frameY, frameW, frameH).stroke().restore();
  doc.save().fillColor(CRIMSON).rect(frameX, frameY, frameW, 5).fill().restore();

  let y = frameY + 14;

  const logo = images.logo ?? getLogoBuffer();
  if (logo) {
    try {
      doc.image(logo, innerX + (innerW - 110) / 2, y, { fit: [110, 38], align: 'center' });
      y += 42;
    } catch {
      // Skip unreadable logo buffer
    }
  }

  const companyName = (issuer.legalName || issuer.name).toUpperCase();
  doc.font('Inter-SemiBold').fontSize(15).fillColor(CRIMSON).text(companyName, innerX, y, { width: innerW, align: 'center' });
  y = doc.y + 4;

  // Solid crimson RECEIPT / REFUND VOUCHER badge
  const badgeText = input.badgeTitle || 'RECEIPT';
  const badgeW = Math.max(104, doc.font('Inter-SemiBold').fontSize(10).widthOfString(badgeText) + 32);
  const badgeH = 18;
  const badgeX = innerX + (innerW - badgeW) / 2;
  doc.save().fillColor(CRIMSON).rect(badgeX, y, badgeW, badgeH).fill().restore();
  doc.font('Inter-SemiBold').fontSize(10).fillColor('#ffffff').text(badgeText, badgeX, y + 3.5, { width: badgeW, align: 'center' });
  y += badgeH + 5;

  if (issuer.address) {
    doc.font('Inter').fontSize(8.2).fillColor('#000000').text(issuer.address.toUpperCase(), innerX, y, { width: innerW, align: 'center' });
    y = doc.y + 2;
  }
  const registration = [issuer.cin ? `CIN: ${issuer.cin}` : null, issuer.taxId ? `GSTIN: ${issuer.taxId}` : null].filter(Boolean).join('   |   ');
  if (registration) {
    doc.font('Inter-SemiBold').fontSize(8).fillColor('#000000').text(registration, innerX, y, { width: innerW, align: 'center' });
    y = doc.y + 2;
  }
  const contact = [issuer.phone ? `Ph: ${issuer.phone}` : null, issuer.email, issuer.website].filter(Boolean).join('  |  ');
  if (contact) {
    doc.font('Inter').fontSize(7.8).fillColor('#000000').text(contact, innerX, y, { width: innerW, align: 'center' });
    y = doc.y + 3;
  }

  y += 4;
  doc.save().lineWidth(1.5).strokeColor(CRIMSON).moveTo(innerX, y).lineTo(innerX + innerW, y).stroke().restore();
  y += 10;

  if (input.watermark) {
    doc.save();
    doc.rotate(-30, { origin: [pageW / 2, pageH / 2] });
    doc.font('Inter-SemiBold').fontSize(76).fillColor(PDF_COLORS.danger).opacity(0.12);
    doc.text(input.watermark, 0, pageH / 2 - 55, { width: pageW, align: 'center' });
    doc.restore();
    doc.opacity(1);
  }

  // Receipt No & Date row
  const noW = Math.max(92, doc.font('Inter-SemiBold').fontSize(11).widthOfString(input.receiptNumber) + 16);
  doc.font('Inter-SemiBold').fontSize(9.5).fillColor('#000000').text('Receipt No:', innerX, y);
  doc.font('Inter-SemiBold').fontSize(11).fillColor(CRIMSON).text(input.receiptNumber, innerX + 60, y - 1.5, { width: noW, align: 'center' });
  doc.save().strokeColor('#000000').lineWidth(0.6).dash(1.5, { space: 2 }).moveTo(innerX + 60, y + 13).lineTo(innerX + 60 + noW, y + 13).stroke().undash().restore();

  const dateRightX = innerX + innerW - 140;
  doc.font('Inter-SemiBold').fontSize(9.5).fillColor('#000000').text('Date:', dateRightX, y);
  doc.font('Inter-SemiBold').fontSize(9.5).fillColor('#000000').text(formatDateOnly(input.receiptDate, institute.locale), dateRightX + 34, y, { width: 104, align: 'center' });
  doc.save().strokeColor('#000000').lineWidth(0.6).dash(1.5, { space: 2 }).moveTo(dateRightX + 34, y + 13).lineTo(innerX + innerW, y + 13).stroke().undash().restore();
  y += 22;

  y = drawDottedField(doc, innerX, innerW, y, 'Name of Student', input.payerName);
  y = drawDottedField(doc, innerX, innerW, y, 'Name of Course', input.courseName ?? '—');
  y = drawDottedField(doc, innerX, innerW, y, 'Address', input.address ?? '—');
  y += 4;

  // 6-row fee schedule table matching ReceiptDocument.tsx
  const snoW = 44;
  const amtW = 132;
  const partW = innerW - snoW - amtW;
  const sym = institute.currency === 'INR' ? '₹' : institute.currency;

  const thH = 20;
  doc.save().fillColor(CRIMSON).rect(innerX, y, innerW, thH).fill().restore();
  doc.font('Inter-SemiBold').fontSize(8.8).fillColor('#ffffff');
  doc.text('S.No.', innerX + 6, y + 5, { width: snoW - 12, align: 'center' });
  doc.text('Particulars', innerX + snoW + 8, y + 5, { width: partW - 16 });
  doc.text(`Amount (${sym})`, innerX + snoW + partW + 8, y + 5, { width: amtW - 16, align: 'right' });
  y += thH;

  const headAmounts = new Map(input.feeHeads.map((l) => [l.head, l.amountMinor]));
  const rowH = 17;
  FEE_HEADS.forEach((head, idx) => {
    doc.save().strokeColor(GRID_RULE).lineWidth(0.5);
    doc.moveTo(innerX, y).lineTo(innerX, y + rowH);
    doc.moveTo(innerX + snoW, y).lineTo(innerX + snoW, y + rowH);
    doc.moveTo(innerX + snoW + partW, y).lineTo(innerX + snoW + partW, y + rowH);
    doc.moveTo(innerX + innerW, y).lineTo(innerX + innerW, y + rowH);
    doc.moveTo(innerX, y + rowH).lineTo(innerX + innerW, y + rowH).stroke().restore();

    doc.font('Inter').fontSize(8.8).fillColor('#000000');
    doc.text(String(idx + 1), innerX + 6, y + 4, { width: snoW - 12, align: 'center' });
    doc.text(FEE_HEAD_LABELS[head as FeeHead] ?? head, innerX + snoW + 8, y + 4, { width: partW - 16 });
    doc.text(money(headAmounts.get(head) ?? 0), innerX + snoW + partW + 8, y + 4, { width: amtW - 16, align: 'right' });
    y += rowH;
  });

  // TOTAL row
  const totH = 21;
  doc.save().fillColor(CRIMSON_SOFT).rect(innerX, y, innerW, totH).fill().restore();
  doc.save().strokeColor(CRIMSON).lineWidth(1.4).moveTo(innerX, y).lineTo(innerX + innerW, y).stroke().restore();
  doc.save().strokeColor(GRID_RULE).lineWidth(0.5);
  doc.moveTo(innerX, y).lineTo(innerX, y + totH);
  doc.moveTo(innerX + snoW + partW, y).lineTo(innerX + snoW + partW, y + totH);
  doc.moveTo(innerX + innerW, y).lineTo(innerX + innerW, y + totH);
  doc.moveTo(innerX, y + totH).lineTo(innerX + innerW, y + totH).stroke().restore();

  doc.font('Inter-SemiBold').fontSize(9.5).fillColor(CRIMSON);
  doc.text('TOTAL', innerX + 8, y + 5, { width: snoW + partW - 18, align: 'right' });
  doc.text(money(input.totalMinor), innerX + snoW + partW + 8, y + 5, { width: amtW - 16, align: 'right' });
  y += totH + 8;

  // Total Amount in Words shaded box
  const wordsH = 30;
  doc.save().fillColor(CRIMSON_TINT).strokeColor('#d6c4c4').lineWidth(0.8).rect(innerX, y, innerW, wordsH).fillAndStroke().restore();
  doc.font('Inter-SemiBold').fontSize(7).fillColor('#000000').text('TOTAL AMOUNT IN WORDS', innerX + 10, y + 4);
  doc.font('Inter-SemiBold').fontSize(9).fillColor('#000000').text(input.amountInWords, innerX + 10, y + 14, { width: innerW - 20 });
  y += wordsH + 7;

  // Payment Method & Transaction Reference boxes
  const payGap = 12;
  const payBoxW = (innerW - payGap) / 2;
  const payBoxH = 30;
  doc.save().strokeColor(CRIMSON_RULE).lineWidth(0.8).rect(innerX, y, payBoxW, payBoxH).stroke().restore();
  doc.font('Inter-SemiBold').fontSize(7).fillColor('#000000').text('PAYMENT METHOD', innerX + 10, y + 4);
  doc.font('Inter-SemiBold').fontSize(9).fillColor('#000000').text(label(input.method), innerX + 10, y + 14, { width: payBoxW - 20 });

  const refBoxX = innerX + payBoxW + payGap;
  doc.save().strokeColor(CRIMSON_RULE).lineWidth(0.8).rect(refBoxX, y, payBoxW, payBoxH).stroke().restore();
  doc.font('Inter-SemiBold').fontSize(7).fillColor('#000000').text('TRANSACTION REFERENCE', refBoxX + 10, y + 4);
  doc.font('Inter-SemiBold').fontSize(9).fillColor('#000000').text(input.referenceNumber ?? '—', refBoxX + 10, y + 14, { width: payBoxW - 20 });
  y += payBoxH + 8;

  if (input.statusNotice) {
    doc.font('Inter-SemiBold').fontSize(8.5).fillColor(PDF_COLORS.danger).text(input.statusNotice, innerX, y, { width: innerW });
    y = doc.y + 4;
  }
  if (input.notes) {
    doc.font('Inter').fontSize(8).fillColor('#000000').text(`Note: ${input.notes}`, innerX, y, { width: innerW });
    y = doc.y + 4;
  }

  // 2-column Terms & Conditions / Refund of Fee bordered box
  if (!input.hideTerms) {
    const rawTerms = issuer.receiptTerms?.trim() || DEFAULT_RECEIPT_TERMS;
    const [termsLeft, termsRight] = splitTermsIntoColumns(parseTerms(rawTerms));
    if (termsLeft.length + termsRight.length > 0) {
      const colGap = 14;
      const colW = (innerW - 18 - colGap) / 2;
      const hL = measureTermsColumn(doc, termsLeft, colW);
      const hR = measureTermsColumn(doc, termsRight, colW);
      const boxH = Math.max(hL, hR) + 12;
      doc.save().strokeColor(CRIMSON_RULE).lineWidth(0.8).rect(innerX, y, innerW, boxH).stroke().restore();
      drawTermsColumn(doc, termsLeft, innerX + 9, y + 6, colW);
      drawTermsColumn(doc, termsRight, innerX + 9 + colW + colGap, y + 6, colW);
      y += boxH + 10;
    }
  }

  // Push signature & footer toward the bottom of the frame while never overflowing past it.
  // The signature with the company stamp needs height to stay legible: it stands on the
  // signatory line, with "FOR ..." above it (SIGN_RISE above the block top).
  const SIGN_RISE = 30;
  const signBlockTop = Math.max(y + 6 + SIGN_RISE, frameY + frameH - 108);
  const sigW = 175;
  const leftSigX = innerX;
  const rightSigX = innerX + innerW - sigW;

  // Left signature (Candidate/Parents)
  doc.save().strokeColor('#000000').lineWidth(0.8).moveTo(leftSigX, signBlockTop + 42).lineTo(leftSigX + sigW, signBlockTop + 42).stroke().restore();
  doc.font('Inter-SemiBold').fontSize(8.5).fillColor('#000000').text('Candidate/Parents Signature', leftSigX, signBlockTop + 46, { width: sigW, align: 'center' });

  // Right signature (For Institute / Authorized Signatory)
  doc.font('Inter-SemiBold').fontSize(7.8).fillColor('#000000').text(`FOR ${companyName}`, rightSigX, signBlockTop - SIGN_RISE, { width: sigW, align: 'center' });
  if (images.signature) {
    try {
      const boxTop = signBlockTop - SIGN_RISE + 11;
      const boxH = signBlockTop + 41 - boxTop;
      doc.image(images.signature, rightSigX + (sigW - 150) / 2, boxTop, { fit: [150, boxH], align: 'center', valign: 'bottom' });
    } catch {
      // Skip unreadable signature buffer
    }
  }
  doc.save().strokeColor('#000000').lineWidth(0.8).moveTo(rightSigX, signBlockTop + 42).lineTo(rightSigX + sigW, signBlockTop + 42).stroke().restore();
  doc.font('Inter-SemiBold').fontSize(8.5).fillColor('#000000').text('Authorized Signatory', rightSigX, signBlockTop + 46, { width: sigW, align: 'center' });
  if (issuer.signatoryName) {
    doc.font('Inter').fontSize(7.8).fillColor('#000000').text(issuer.signatoryName, rightSigX, signBlockTop + 57, { width: sigW, align: 'center' });
  }

  // Footer
  const footY = frameY + frameH - 34;
  doc.save().strokeColor('#d6c4c4').lineWidth(0.7).moveTo(innerX, footY).lineTo(innerX + innerW, footY).stroke().restore();
  const note = issuer.receiptNote?.trim() || DEFAULT_RECEIPT_NOTE;
  doc.font('Inter-SemiBold').fontSize(8.5).fillColor(CRIMSON).text(note, innerX, footY + 4, { width: innerW, align: 'center' });
  const verifySuffix = input.verifyUrl ? `   |   Verify: ${input.verifyUrl}` : '';
  doc.font('Inter').fontSize(7.2).fillColor('#000000').text(`This is a computer-generated receipt.${verifySuffix}`, innerX, footY + 16, { width: innerW, align: 'center' });

  return await toBuffer(doc);
}

export async function renderBillPdf(
  bill: BillDto,
  issuer: ReceiptIssuer,
  institute: InstituteInfo,
  images: { logo: Buffer | null; signature: Buffer | null },
  _generatedAt: Date,
  _timeZone: string,
): Promise<Buffer> {
  return await renderFormalReceiptPdf(
    {
      documentTitle: `Receipt ${bill.billNumber}`,
      badgeTitle: 'RECEIPT',
      receiptNumber: String(bill.billNumber ?? 'DRAFT'),
      receiptDate: bill.billDate,
      payerName: bill.payerName,
      courseName: bill.courseName,
      address: bill.address,
      feeHeads: bill.feeHeads,
      totalMinor: bill.totalMinor,
      amountInWords: bill.amountInWords,
      method: bill.method,
      referenceNumber: bill.referenceNumber,
      notes: bill.notes,
      watermark: bill.status === 'cancelled' ? 'CANCELLED' : null,
      statusNotice: bill.status === 'cancelled' ? `Cancelled: ${bill.cancelReason ?? ''}` : null,
      verifyUrl: bill.verifyUrl,
    },
    issuer,
    institute,
    images,
  );
}

// Keep unused PDFDocument import referenced only for type satisfaction
void PDFDocument;
