import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend');

test('Frontend CSS strictly obeys Design System prohibitions: zero gradients (C09) and zero shadows (C10)', () => {
  const cssDir = path.join(FRONTEND_DIR, 'css');
  const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length >= 4);

  const forbiddenPatterns = [
    /linear-gradient\s*\(/i,
    /radial-gradient\s*\(/i,
    /conic-gradient\s*\(/i,
    /repeating-(linear|radial|conic)-gradient\s*\(/i,
    /box-shadow\s*:/i,
    /text-shadow\s*:/i,
    /drop-shadow\s*\(/i,
  ];

  for (const file of cssFiles) {
    const raw = fs.readFileSync(path.join(cssDir, file), 'utf8');
    // Allow solely the documented media hover readability scrim in components.css
    const content =
      file === 'components.css'
        ? raw.replace(
            /\/\* Intentional readability scrim on media hover only \*\/[\s\S]*?;/,
            '',
          )
        : raw;
    for (const pattern of forbiddenPatterns) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden CSS pattern ${pattern} found in ${file}`,
      );
    }
  }
});

test('tokens.css defines immutable dark mode colors (#09090B, #121215, #242429, #BDFF06) and Geist typography (C07, C08, C11)', () => {
  const tokens = fs.readFileSync(path.join(FRONTEND_DIR, 'css/tokens.css'), 'utf8');

  assert.match(tokens, /--color-bg:\s*#09090B/i);
  assert.match(tokens, /--color-surface:\s*#121215/i);
  assert.match(tokens, /--color-border:\s*#242429/i);
  assert.match(tokens, /--color-accent:\s*#BDFF06/i);
  assert.match(tokens, /--font-sans:.*'Geist'/);
  assert.match(tokens, /--font-mono:.*'Geist Mono'/);
});

test('index.html loads Geist + Geist Mono with pt-BR/UTF-8, zero unapproved external JS scripts (C01, C06, C11)', () => {
  const html = fs.readFileSync(path.join(FRONTEND_DIR, 'index.html'), 'utf8');

  assert.match(html, /<html lang="pt-BR">/);
  assert.match(html, /<meta charset="UTF-8"/);
  assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/assets\/vf-monogram\.svg"/);
  assert.match(html, /Geist\+Mono/);
  assert.match(html, /family=Geist:/);
  assert.match(html, /<script type="module" src="\/js\/main\.js"><\/script>/);

  // Must NOT load any external JS scripts via CDN (C06)
  const externalScripts = html.match(/<script[^>]+src="https?:\/\//gi) || [];
  assert.equal(externalScripts.length, 0);
});

test('Official VF brand SVG assets exist, are pure flat vectors (no raster/gradients/shadows), and are wired in UI', () => {
  const monogramPath = path.join(FRONTEND_DIR, 'assets/vf-monogram.svg');
  const lockupPath = path.join(FRONTEND_DIR, 'assets/vf-lockup.svg');

  for (const svgPath of [monogramPath, lockupPath]) {
    assert.ok(fs.existsSync(svgPath), `Missing SVG asset: ${svgPath}`);
    const content = fs.readFileSync(svgPath, 'utf8');
    assert.match(content, /<svg\b[^>]*viewBox="0 0 /);
    assert.equal(/<image\b/i.test(content), false, `${svgPath} must not embed raster images`);
    assert.equal(/gradient/i.test(content), false, `${svgPath} must not use gradients (C09)`);
    assert.equal(/<filter\b|drop-shadow|feDropShadow/i.test(content), false, `${svgPath} must not use shadows (C10)`);
  }

  const appShellSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'js/components/appShell.js'), 'utf8');
  assert.ok(appShellSrc.includes('/assets/vf-monogram.svg'));
  assert.equal(appShellSrc.includes('brand-mark'), false);

  const adminLoginSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'js/pages/adminLoginPage.js'), 'utf8');
  assert.ok(adminLoginSrc.includes('/assets/vf-lockup.svg'));
});

test('Cloudflare Pages _redirects file configures SPA fallback (C01, D02)', () => {
  const redirects = fs.readFileSync(path.join(FRONTEND_DIR, '_redirects'), 'utf8').trim();
  assert.equal(redirects, '/* /index.html 200');
});
