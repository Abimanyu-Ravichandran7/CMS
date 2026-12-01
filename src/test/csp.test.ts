/**
 * Production Content-Security-Policy (vercel.json), one per page:
 *
 * - The application (/app, app.html) allows exactly one inline script: the
 *   pre-paint theme snippet, by its SHA-256. Editing that snippet without
 *   updating the hash would silently break the theme in production, so this
 *   test keeps them in step.
 * - The public website (index.html) allows no inline script at all; only
 *   JSON-LD data blocks (not executed, so not subject to script-src) may be
 *   inline there.
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { legacyRedirectTarget, PAGE_CSP, pageSurfaceForPath } from '../server/middleware/csp';

const root = resolve(__dirname, '../..');

interface HeaderBlock {
  source: string;
  headers: { key: string; value: string }[];
}

const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8')) as { headers: HeaderBlock[] };
const cspFor = (source: (s: string) => boolean) =>
  vercel.headers.filter((h) => source(h.source)).flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')!.value;
const directive = (csp: string, name: string) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(name))!;

describe('content security policy', () => {
  it('lets the application run its inline theme script by hash, and nothing else inline', () => {
    const html = readFileSync(resolve(root, 'app.html'), 'utf8');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    expect(inline).toHaveLength(1);
    const hash = `'sha256-${createHash('sha256').update(inline[0]!).digest('base64')}'`;

    const csp = cspFor((s) => s.startsWith('/app'));
    expect(directive(csp, 'script-src')).toBe(`script-src 'self' ${hash}`);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self'");
  });

  it('runs the website admin with no inline script and only this site to talk to', () => {
    const html = readFileSync(resolve(root, 'admin.html'), 'utf8');
    for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      expect(/\bsrc=/.test(attrs!) || body!.trim() === '').toBe(true);
    }
    const csp = cspFor((s) => s.startsWith('/admin'));
    expect(directive(csp, 'script-src')).toBe("script-src 'self'");
    expect(directive(csp, 'connect-src')).toBe("connect-src 'self'");
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'");
  });

  it('keeps the public website free of inline scripts', () => {
    const html = readFileSync(resolve(root, 'index.html'), 'utf8');
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    for (const [, attrs, body] of scripts) {
      const external = /\bsrc=/.test(attrs!);
      const dataBlock = /type="application\/ld\+json"/.test(attrs!);
      expect(external || dataBlock || body!.trim() === '').toBe(true);
    }

    const csp = cspFor((s) => s.startsWith('/((?!app'));
    expect(directive(csp, 'script-src')).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'");
  });

  it('keeps standalone Express page CSPs and routing helpers aligned with vercel.json', () => {
    expect(PAGE_CSP.app).toBe(cspFor((s) => s.startsWith('/app')));
    expect(PAGE_CSP.admin).toBe(cspFor((s) => s.startsWith('/admin')));
    expect(PAGE_CSP.site).toBe(cspFor((s) => s.startsWith('/((?!app')));

    expect(pageSurfaceForPath('/app')).toBe('app');
    expect(pageSurfaceForPath('/app/login')).toBe('app');
    expect(pageSurfaceForPath('/admin')).toBe('admin');
    expect(pageSurfaceForPath('/admin/learning')).toBe('admin');
    expect(pageSurfaceForPath('/')).toBe('site');
    expect(pageSurfaceForPath('/courses/python')).toBe('site');

    expect(legacyRedirectTarget('/login')).toBe('/app/login');
    expect(legacyRedirectTarget('/verify/CERT-1')).toBe('/app/verify/CERT-1');
    expect(legacyRedirectTarget('/portal/fees')).toBe('/app/portal/fees');
    expect(legacyRedirectTarget('/about.html')).toBe('/about');
    expect(legacyRedirectTarget('/contact.html')).toBe('/contact');
    expect(legacyRedirectTarget('/courses/python')).toBeNull();
  });
});
