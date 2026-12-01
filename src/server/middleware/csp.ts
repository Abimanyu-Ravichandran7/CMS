/**
 * Content-Security-Policy and surface routing rules for standalone production
 * (mirrors vercel.json; verified against vercel.json by src/test/csp.test.ts).
 */

export const API_CSP = "default-src 'none'; frame-ancestors 'none'";

export const PAGE_CSP = {
  app: "default-src 'self'; script-src 'self' 'sha256-Ga8NTPH2XtGDWDxtreRuzJtSXYI5pzDatQR5BqWiUso='; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  admin: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self'; frame-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  site: "default-src 'self'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://firebase.googleapis.com https://firebaseinstallations.googleapis.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
} as const;

export const PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=()';

export function pageSurfaceForPath(path: string): 'app' | 'admin' | 'site' {
  if (/^\/app(?:\/|$)/.test(path)) return 'app';
  if (/^\/admin(?:\/|$)/.test(path)) return 'admin';
  return 'site';
}

const LEGACY_REDIRECTS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^\/about\.html$/, () => '/about'],
  [/^\/contact\.html$/, () => '/contact'],
  [/^\/(login|forgot-password|activate|reset-password|status|verify|portal)(\/.*)?$/, (m) => `/app/${m[1]}${m[2] ?? ''}`],
];

export function legacyRedirectTarget(path: string): string | null {
  for (const [pattern, target] of LEGACY_REDIRECTS) {
    const match = pattern.exec(path);
    if (match) return target(match);
  }
  return null;
}
