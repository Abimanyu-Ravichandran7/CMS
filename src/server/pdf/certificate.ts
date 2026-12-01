/**
 * Certificates on the QAROO certificate design (A4 landscape): the artwork
 * (assets/certificates, with the QAROO logo at the top, the title, the badge,
 * the signature and the company seal) as the page, and the certificate's own
 * text written on it, the way the old certificate generator (certgen) did:
 *
 *        CERTIFICATE
 *     ----- OF INTERNSHIP -----
 *          ABIMANYU K
 *   ____________________________
 *   Student of (PSG College of Technology), has completed an Internship in
 *   the field of (Web Development) from 01/06/2026 to 30/06/2026 under
 *   guidance of QAROO India Pvt.Ltd.
 *
 *   [QR]     ISSUANCE DATE      SIGNATURE         (seal)
 *   CERT-…    18/08/2026
 *
 * One design for both kinds the CRM issues: course completion (students who
 * finished a course) and activity certificates (internships, workshops,
 * webinars, seminars). The reference and its QR code let anyone check the
 * certificate at the public verification page.
 *
 * Positions are millimetres on the 297 x 210 mm page, measured on the artwork
 * (the title rules at 68.1 mm, the name rule at 98.9 mm from 91.3 to 259.6 mm,
 * the ISSUANCE DATE label centred at 112.1 mm, the band edge left of 45 mm).
 */

import { ACTIVITY_CERTIFICATE_LABELS, type ActivityCertificateKind, type InstituteInfo } from '@ims/shared';
import { certificateArtwork } from './brandAssets';
import { createDocument, toBuffer, type Doc } from './document';
import { encodeQr } from './qr';

/** The issuer name as the design prints it. */
const ISSUER = 'QAROO India Pvt.Ltd.';

const MM = 72 / 25.4;
const PAGE = { width: 297 * MM, height: 210 * MM };
const CENTRE_X = 175.45 * MM;
const INK = '#111111';
const TEXT = '#222222';
const QUIET = '#6b7280';

/** What a designed certificate says. Dates are 'YYYY-MM-DD'. */
export interface DesignedCertificate {
  /** "OF COMPLETION", "OF INTERNSHIP"... */
  typeLine: string;
  name: string;
  /** The sentence under the name; bold parts are the facts. */
  body: BodySegment[];
  issuedOn: string;
  referenceNumber: string;
  /** Printed small under the reference, e.g. a student ID. */
  footnote?: string | null;
  /** What the QR code opens: the public verification page for this certificate. */
  verifyUrl: string;
}

export interface BodySegment {
  text: string;
  bold?: boolean;
}

/** 2026-08-18 -> 18/08/2026, as Indian certificates write dates. */
export function certificateDate(day: string): string {
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
}

/** Course completion: what the certificate of a student who finished a course says. */
export function courseCompletionText(input: { courseName: string; from: string | null; to: string | null }): BodySegment[] {
  const parts: BodySegment[] = [{ text: 'has successfully completed the course (' }, { text: input.courseName, bold: true }, { text: ')' }];
  if (input.from && input.to) parts.push({ text: ' from ' }, { text: certificateDate(input.from), bold: true }, { text: ' to ' }, { text: certificateDate(input.to), bold: true });
  else if (input.to) parts.push({ text: ' on ' }, { text: certificateDate(input.to), bold: true });
  parts.push({ text: ' under guidance of ' }, { text: ISSUER, bold: true });
  return parts;
}

/**
 * Internships are completed, workshops, webinars and seminars attended. The
 * college, the field and an end date appear only when known.
 */
export function activityText(input: {
  kind: ActivityCertificateKind;
  institution: string | null;
  field: string | null;
  startDate: string;
  endDate: string | null;
}): BodySegment[] {
  const label = ACTIVITY_CERTIFICATE_LABELS[input.kind];
  const parts: BodySegment[] = [];
  if (input.institution) parts.push({ text: 'Student of (' }, { text: input.institution, bold: true }, { text: '), ' });
  parts.push({ text: input.kind === 'internship' ? `has completed an ${label}` : `has attended a ${label}` });
  if (input.field) parts.push({ text: ' in the field of (' }, { text: input.field, bold: true }, { text: ')' });
  if (input.endDate && input.endDate !== input.startDate) {
    parts.push({ text: ' from ' }, { text: certificateDate(input.startDate), bold: true }, { text: ' to ' }, { text: certificateDate(input.endDate), bold: true });
  } else parts.push({ text: ' on ' }, { text: certificateDate(input.startDate), bold: true });
  parts.push({ text: ' under guidance of ' }, { text: ISSUER, bold: true });
  return parts;
}

/* ------------------------------------------------------------------ *
 * Drawing
 * ------------------------------------------------------------------ */

/**
 * The PDF standard fonts (Times, Helvetica) match the design; they cover
 * Western European letters only. A name in another script, or a "₹", is
 * written in the embedded Inter instead, so nothing prints as a box.
 */
const STANDARD_ONLY = /^[ -~ -ÿ–—‘’“”•…]*$/;
function font(text: string, kind: 'name' | 'regular' | 'bold'): string {
  if (!STANDARD_ONLY.test(text)) return kind === 'regular' ? 'Inter' : 'Inter-SemiBold';
  return kind === 'name' ? 'Times-Bold' : kind === 'bold' ? 'Helvetica-Bold' : 'Helvetica';
}

function centred(doc: Doc, text: string, baselineMm: number, fontName: string, size: number, color: string, options: { characterSpacing?: number } = {}) {
  doc.font(fontName).fontSize(size);
  const width = doc.widthOfString(text, options);
  doc.fillColor(color).text(text, CENTRE_X - width / 2, baselineMm * MM, { lineBreak: false, baseline: 'alphabetic', ...options });
}

/** The name on one line: 27 pt, smaller for long names, never wider than the rule. */
function drawName(doc: Doc, name: string) {
  const text = name.trim().toUpperCase();
  const fontName = font(text, 'name');
  const maxWidth = 160 * MM;
  let size = 27;
  doc.font(fontName);
  while (size > 14 && doc.fontSize(size).widthOfString(text) > maxWidth) size -= 0.5;
  centred(doc, text, 92.6, fontName, size, INK);
}

interface Word {
  text: string;
  bold: boolean;
  width: number;
  space: boolean;
}

/** The sentence: wrapped by hand so each centred line can mix regular and bold. */
function drawBody(doc: Doc, body: BodySegment[]) {
  const size = 12;
  const lineHeight = 18;
  const maxWidth = 186 * MM;
  const words: Word[] = [];
  for (const segment of body) {
    for (const piece of segment.text.split(/(\s+)/)) {
      if (!piece) continue;
      const space = /^\s+$/.test(piece);
      const text = space ? ' ' : piece;
      const fontName = font(text, segment.bold ? 'bold' : 'regular');
      words.push({ text, bold: Boolean(segment.bold), space, width: doc.font(fontName).fontSize(size).widthOfString(text) });
    }
  }

  const lines: Word[][] = [];
  let line: Word[] = [];
  let width = 0;
  for (const word of words) {
    if (word.space && line.length === 0) continue;
    if (!word.space && line.length > 0 && width + word.width > maxWidth) {
      while (line.length > 0 && line[line.length - 1]!.space) line.pop();
      lines.push(line);
      line = [];
      width = 0;
    }
    line.push(word);
    width += word.width;
  }
  while (line.length > 0 && line[line.length - 1]!.space) line.pop();
  if (line.length > 0) lines.push(line);

  const firstBaseline = 110.3 * MM;
  lines.forEach((words, index) => {
    const total = words.reduce((sum, w) => sum + w.width, 0);
    let x = CENTRE_X - total / 2;
    const y = firstBaseline + index * lineHeight;
    for (const word of words) {
      if (!word.space) {
        doc
          .font(font(word.text, word.bold ? 'bold' : 'regular'))
          .fontSize(size)
          .fillColor(word.bold ? INK : TEXT)
          .text(word.text, x, y, { lineBreak: false, baseline: 'alphabetic' });
      }
      x += word.width;
    }
  });
}

/** QR code as vector squares on a white field (the quiet zone), dark runs merged per row. */
function drawQr(doc: Doc, url: string, xMm: number, yMm: number, sizeMm: number) {
  const qr = encodeQr(url);
  const quiet = 4; // the standard quiet zone, so phones find the code on the patterned paper
  const cells = qr.size + quiet * 2;
  const unit = (sizeMm * MM) / cells;
  const x0 = xMm * MM;
  const y0 = yMm * MM;
  doc.save();
  doc.rect(x0, y0, sizeMm * MM, sizeMm * MM).fill('#ffffff');
  for (let r = 0; r < qr.size; r++) {
    let c = 0;
    while (c < qr.size) {
      if (!qr.modules[r]![c]) {
        c++;
        continue;
      }
      let end = c;
      while (end < qr.size && qr.modules[r]![end]) end++;
      // A hair of overlap so adjacent squares never show a seam when printed.
      doc.rect(x0 + (c + quiet) * unit, y0 + (r + quiet) * unit, (end - c) * unit + 0.05, unit + 0.05);
      c = end;
    }
  }
  doc.fill(INK);
  doc.restore();
}

/**
 * An image opened once per document and drawn on every page: PDFKit embeds it
 * a single time (doc.image reuses an opened image). openImage is part of
 * PDFKit but missing from its type definitions.
 */
type Artwork = { width: number; height: number };
const openImage = (doc: Doc, buffer: Buffer): Artwork => (doc as unknown as { openImage(src: Buffer): Artwork }).openImage(buffer);

function drawPage(doc: Doc, art: Artwork | null, cert: DesignedCertificate) {
  // The cast: PDFKit draws an opened image as well as a buffer; its types only list buffers.
  if (art) doc.image(art as unknown as Buffer, 0, 0, { width: PAGE.width, height: PAGE.height });

  centred(doc, cert.typeLine.toUpperCase(), 69.2, font(cert.typeLine, 'regular'), 13, TEXT, { characterSpacing: 1.5 });
  drawName(doc, cert.name);
  drawBody(doc, cert.body);

  // Under the design's ISSUANCE DATE label.
  doc.font('Helvetica').fontSize(14);
  const date = certificateDate(cert.issuedOn);
  doc.fillColor(INK).text(date, 112.1 * MM - doc.widthOfString(date) / 2, 181.5 * MM, { lineBreak: false, baseline: 'alphabetic' });

  // Bottom left, clear of the coloured band: the QR code and the reference.
  const qrX = 52;
  const qrSize = 22;
  drawQr(doc, cert.verifyUrl, qrX, 171, qrSize);
  const below = (text: string, baselineMm: number, fontName: string, size: number, color: string) => {
    doc.font(fontName).fontSize(size);
    doc.fillColor(color).text(text, (qrX + qrSize / 2) * MM - doc.widthOfString(text) / 2, baselineMm * MM, { lineBreak: false, baseline: 'alphabetic' });
  };
  below(cert.referenceNumber, 196.2, 'Helvetica-Bold', 7.5, INK);
  below('Scan to verify', 199.6, 'Helvetica', 6.5, QUIET);
  if (cert.footnote) below(cert.footnote, 203, font(cert.footnote, 'regular'), 6.5, QUIET);
}

function newDocument(title: string): Doc {
  const doc = createDocument(title, { landscape: true });
  // Everything is placed absolutely; no margin may push text onto a new page.
  doc.page.margins = { top: 0, bottom: 0, left: 0, right: 0 };
  return doc;
}

/** One or more certificates in one PDF, one page each; the artwork is embedded once. */
export async function renderDesignedCertificates(certs: DesignedCertificate[], title: string): Promise<Buffer> {
  if (certs.length === 0) throw new Error('No certificates to render');
  const doc = newDocument(title);
  const artBuffer = certificateArtwork();
  const art = artBuffer ? openImage(doc, artBuffer) : null;
  certs.forEach((cert, index) => {
    if (index > 0) doc.addPage({ size: 'A4', layout: 'landscape', margin: 0 });
    drawPage(doc, art, cert);
  });
  return await toBuffer(doc);
}

/* ------------------------------------------------------------------ *
 * Course completion (the admission workflow in certificates.service)
 * ------------------------------------------------------------------ */

export interface CertificateData {
  referenceNumber: string;
  studentName: string;
  studentCode: string;
  courseName: string;
  admissionDate: string;
  completedOn: string | null;
  issuedOn: string;
  verifyUrl: string;
}

export async function renderCertificatePdf(data: CertificateData, _institute: InstituteInfo): Promise<Buffer> {
  return await renderDesignedCertificates(
    [
      {
        typeLine: 'Of Completion',
        name: data.studentName,
        body: courseCompletionText({ courseName: data.courseName, from: data.admissionDate, to: data.completedOn }),
        issuedOn: data.issuedOn,
        referenceNumber: data.referenceNumber,
        footnote: `Student ID ${data.studentCode}`,
        verifyUrl: data.verifyUrl,
      },
    ],
    `Certificate ${data.referenceNumber}`,
  );
}
