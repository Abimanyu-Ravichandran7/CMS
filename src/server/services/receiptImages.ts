/**
 * The logo and signature images printed on bills and receipts (uploaded in
 * Settings > Receipts). Kept in the private file store; only the PDF
 * renderers and the settings preview read them. PNG or JPEG only, checked by
 * content, at most 1 MB each.
 */

import { eq } from 'drizzle-orm';
import { db } from '../db';
import { INSTITUTE_SETTINGS_ID, instituteSettings } from '../db/schema';
import { ApiError } from '../utils/ApiError';
import type { RequestContext } from '../utils/context';
import { recordAudit } from './audit';
import { defaultSignature } from '../pdf/brandAssets';
import { getSettings, loadSettings } from './settings';
import { newKey, readStoredFile, saveFile } from './storage';

export const RECEIPT_IMAGE_KINDS = ['logo', 'signature'] as const;
export type ReceiptImageKind = (typeof RECEIPT_IMAGE_KINDS)[number];

const MAX_BYTES = 1024 * 1024;
const column = { logo: 'receiptLogoKey', signature: 'signatureKey' } as const;

function sniff(b: Buffer): { ext: string; mime: string } | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  return null;
}

/**
 * The uploaded image; for the signature, with nothing uploaded, the built-in
 * one: the authorised signatory's signature over the company stamp
 * (assets/branding/signature-seal.png). Removing an upload returns to it.
 */
export async function readReceiptImage(kind: ReceiptImageKind): Promise<{ buffer: Buffer; mime: string } | null> {
  const key = getSettings()[column[kind]];
  if (!key) {
    const fallback = kind === 'signature' ? defaultSignature() : null;
    return fallback ? { buffer: fallback, mime: 'image/png' } : null;
  }
  const buffer = await readStoredFile(key);
  if (!buffer) return null;
  const type = sniff(buffer);
  return type ? { buffer, mime: type.mime } : null;
}

/** Both images for a PDF (missing ones are null). */
export async function receiptImages(): Promise<{ logo: Buffer | null; signature: Buffer | null }> {
  const [logo, signature] = await Promise.all([readReceiptImage('logo'), readReceiptImage('signature')]);
  return { logo: logo?.buffer ?? null, signature: signature?.buffer ?? null };
}

export async function saveReceiptImage(ctx: RequestContext, kind: ReceiptImageKind, dataUrl: unknown): Promise<void> {
  const match = typeof dataUrl === 'string' ? /^data:image\/[a-z0-9.+-]+;base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl) : null;
  if (!match) throw ApiError.badRequest('Choose a PNG or JPEG image.');
  const buffer = Buffer.from(match[1]!.replace(/\s+/g, ''), 'base64');
  if (buffer.length === 0 || buffer.length > MAX_BYTES) throw ApiError.badRequest('The image must be under 1 MB.');
  const type = sniff(buffer);
  if (!type) throw ApiError.badRequest('Only PNG or JPEG images can be printed on bills.');
  const key = newKey('branding', type.ext);
  await saveFile(key, buffer);
  await db.update(instituteSettings).set({ [column[kind]]: key, updatedById: ctx.actorId || null }).where(eq(instituteSettings.id, INSTITUTE_SETTINGS_ID));
  await recordAudit(db, ctx, { action: 'update', entityType: 'settings', entityId: INSTITUTE_SETTINGS_ID, summary: `Uploaded the receipt ${kind} image` });
  await loadSettings();
}

export async function clearReceiptImage(ctx: RequestContext, kind: ReceiptImageKind): Promise<void> {
  await db.update(instituteSettings).set({ [column[kind]]: null, updatedById: ctx.actorId || null }).where(eq(instituteSettings.id, INSTITUTE_SETTINGS_ID));
  await recordAudit(db, ctx, { action: 'update', entityType: 'settings', entityId: INSTITUTE_SETTINGS_ID, summary: `Removed the receipt ${kind} image` });
  await loadSettings();
}
