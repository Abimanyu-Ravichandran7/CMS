/**
 * Images the server prints that are not uploaded by anyone:
 *   - the certificate artwork (assets/certificates/qaroo-certificate.jpg),
 *   - the default bill signature: the authorised signatory's signature over
 *     the round company stamp (assets/branding/signature-seal.png). An image
 *     uploaded in Settings > Receipts replaces it.
 *
 * Read from assets/ when running from source; scripts/build.mjs embeds both in
 * the production bundle, so a serverless function needs no files on disk.
 * Neither is in public/: both carry a real signature and seal.
 */

import { existsSync, readFileSync } from 'node:fs';
import { serverPath } from '../config/paths';

/** Base64 images and fonts, set by scripts/build.mjs; undefined when running from source. */
declare const __EMBEDDED_CERTIFICATE_ART__: string | undefined;
declare const __EMBEDDED_COURSE_CERT_ART__: string | undefined;
declare const __EMBEDDED_INTERNSHIP_CERT_ART__: string | undefined;
declare const __EMBEDDED_CERTGEN_FONTS__:
  | { sansRegular: string; sansBold: string; serifBold: string }
  | undefined;
declare const __EMBEDDED_SIGNATURE__: string | undefined;

function load(embedded: string | undefined, ...path: string[]): Buffer | null {
  if (embedded) return Buffer.from(embedded, 'base64');
  const file = serverPath('assets', ...path);
  return existsSync(file) ? readFileSync(file) : null;
}

let artwork: Buffer | null | undefined;
let courseArtwork: Buffer | null | undefined;
let internshipArtwork: Buffer | null | undefined;
let signature: Buffer | null | undefined;
let certFonts: { sansRegular: Buffer | null; sansBold: Buffer | null; serifBold: Buffer | null } | undefined;

export function certificateArtwork(): Buffer | null {
  artwork ??= load(typeof __EMBEDDED_CERTIFICATE_ART__ === 'undefined' ? undefined : __EMBEDDED_CERTIFICATE_ART__, 'certificates', 'qaroo-certificate.jpg');
  return artwork;
}

export function courseCertificateArtwork(): Buffer | null {
  courseArtwork ??= load(
    typeof __EMBEDDED_COURSE_CERT_ART__ === 'undefined' ? undefined : __EMBEDDED_COURSE_CERT_ART__,
    'certificates',
    'course-completion-template.jpg',
  );
  return courseArtwork;
}

export function internshipCertificateArtwork(): Buffer | null {
  internshipArtwork ??= load(
    typeof __EMBEDDED_INTERNSHIP_CERT_ART__ === 'undefined' ? undefined : __EMBEDDED_INTERNSHIP_CERT_ART__,
    'certificates',
    'internship-completion-template.jpg',
  );
  return internshipArtwork;
}

export function certgenFonts(): { sansRegular: Buffer | null; sansBold: Buffer | null; serifBold: Buffer | null } {
  if (certFonts) return certFonts;
  const embedded = typeof __EMBEDDED_CERTGEN_FONTS__ === 'undefined' ? undefined : __EMBEDDED_CERTGEN_FONTS__;
  certFonts = {
    sansRegular: load(embedded?.sansRegular, 'fonts', 'SourceSans3-Regular.ttf'),
    sansBold: load(embedded?.sansBold, 'fonts', 'SourceSans3-Bold.ttf'),
    serifBold: load(embedded?.serifBold, 'fonts', 'LiberationSerif-Bold.ttf'),
  };
  return certFonts;
}

export function defaultSignature(): Buffer | null {
  signature ??= load(typeof __EMBEDDED_SIGNATURE__ === 'undefined' ? undefined : __EMBEDDED_SIGNATURE__, 'branding', 'signature-seal.png');
  return signature;
}
