/**
 * The certificate QR codes, module for module against the python `qrcode`
 * package (byte mode, level M), which the old certificate generator used.
 * tests/fixtures/qr-python.json was generated with it.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encodeQr } from '../src/server/pdf/qr';

interface Case {
  text: string;
  mask: number;
  forced: boolean;
  version: number;
  rows: string[];
}

const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'qr-python.json'), 'utf8')) as { cases: Case[] };
const rows = (modules: boolean[][]) => modules.map((row) => row.map((v) => (v ? '1' : '0')).join(''));

describe('QR codes on certificates', () => {
  it.each(fixture.cases.map((c) => [`${c.forced ? `mask ${c.mask}` : 'best mask'}, version ${c.version}: ${c.text.slice(0, 40)}`, c] as const))(
    '%s',
    (_name, c) => {
      const qr = encodeQr(c.text, c.forced ? { mask: c.mask } : {});
      expect(qr.version).toBe(c.version);
      expect(qr.mask).toBe(c.mask);
      expect(qr.size).toBe(c.version * 4 + 17);
      expect(rows(qr.modules)).toEqual(c.rows);
    },
  );

  it('refuses text too long for any QR code', () => {
    expect(() => encodeQr('x'.repeat(3000))).toThrow(/Too much data/);
  });
});
