/**
 * The website admin wears the application's template (template.css). These
 * checks keep the wiring that makes that work from coming apart unnoticed.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(resolve(here, path), 'utf8');

describe('website admin template', () => {
  const template = read('template.css');

  it('is the only stylesheet the admin page imports', () => {
    const main = read('main.jsx');
    const imports = [...main.matchAll(/^import\s+['"]([^'"]+\.css)['"]/gm)].map((m) => m[1]);
    // Importing bootstrap, App.css or admin.css here as well would load them
    // unlayered, on top of the template.
    expect(imports).toEqual(['./template.css']);
  });

  it('puts Bootstrap, the site stylesheet and admin.css under the template, in a lower layer', () => {
    expect(template).toMatch(/^@layer overrides, legacy;$/m);
    for (const sheet of ['bootstrap/dist/css/bootstrap.min.css', '../App.css', './admin.css']) {
      expect(template).toContain(`@import '${sheet}' layer(legacy);`);
    }
    // The shared tokens and the icons stay unlayered, with the template.
    expect(template).toContain("@import '../../styles/tokens.css';");
    expect(template).toContain("@import './icons.css';");
  });

  it('uses the same design tokens file as the application', () => {
    expect(read('../../styles/index.css')).toContain("@import './tokens.css';");
    const tokens = read('../../styles/tokens.css');
    expect(tokens).toMatch(/:root,\s*\[data-theme='light'\]\s*\{/);
    expect(tokens).toContain("[data-theme='dark'] {");
  });

  it('has an application icon for every sidebar link', () => {
    const sidebar = read('components/Sidebar.jsx');
    const links = new Set([
      ...[...sidebar.matchAll(/\bto:\s*'([^']+)'/g)].map((m) => m[1]),
      ...[...sidebar.matchAll(/<a\s+href="([^"]+)"[^>]*className="admin-nav-link"/g)].map((m) => m[1]),
    ]);
    expect(links.size).toBeGreaterThan(5);
    const icons = read('icons.css');
    const missing = [...links].filter((to) => !icons.includes(`.admin-nav-link[href='${to}']`));
    // Add the address to scripts/site/admin-icons.mjs and run it.
    expect(missing).toEqual([]);
  });

  it('never reaches the public website', () => {
    const site = read('../main.jsx');
    expect(site).not.toMatch(/template\.css|tokens\.css|admin-theme/);
    expect(read('../../../index.html')).not.toContain('admin-theme.js');
    expect(read('../../../admin.html')).toContain('<script src="/admin-theme.js"></script>');
  });
});
