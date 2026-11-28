import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getApiBaseUrl,
  LOCAL_API_BASE_URL,
  MOMENT_CATEGORY_OPTIONS,
  PORTAL_NAME,
  PRODUCTION_API_BASE_URL,
  REGION_OPTIONS,
} from '../../../frontend/js/config.js';
import { matchRoute } from '../../../frontend/js/router.js';
import { escapeHtml, safeUrl } from '../../../frontend/js/utils/dom.js';
import {
  formatDuration,
  formatPlayerIdentity,
  getCategoryLabel,
  getPositionLabel,
  getRejectionReasonLabel,
} from '../../../frontend/js/utils/formatters.js';
import { resolveEmbedConfig } from '../../../frontend/js/utils/videoEmbed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_JS_DIR = path.resolve(__dirname, '../../../frontend/js');

test('Frontend router resolves all 11 English routes and extracts params (C12, D02)', () => {
  const routes = [
    { path: '/' },
    { path: '/tournaments' },
    { path: '/tournaments/:slug' },
    { path: '/matches/:id' },
    { path: '/players/:slug' },
    { path: '/creators/:slug' },
    { path: '/venues/:slug' },
    { path: '/radar' },
    { path: '/submit' },
    { path: '/admin/login' },
    { path: '/admin' },
  ];

  assert.equal(matchRoute('/', routes)?.route.path, '/');
  assert.equal(matchRoute('/tournaments', routes)?.route.path, '/tournaments');

  const tour = matchRoute('/tournaments/copa-belem-de-varzea-2026', routes);
  assert.equal(tour?.route.path, '/tournaments/:slug');
  assert.equal(tour?.params.slug, 'copa-belem-de-varzea-2026');

  const match = matchRoute('/matches/70000000-0000-4000-8000-000000000001', routes);
  assert.equal(match?.route.path, '/matches/:id');
  assert.equal(match?.params.id, '70000000-0000-4000-8000-000000000001');

  const player = matchRoute('/players/bielzinho-belem-pa', routes);
  assert.equal(player?.params.slug, 'bielzinho-belem-pa');

  const creator = matchRoute('/creators/para-futsal-tv', routes);
  assert.equal(creator?.params.slug, 'para-futsal-tv');

  const venue = matchRoute('/venues/arena-mangueirinho-belem-pa', routes);
  assert.equal(venue?.params.slug, 'arena-mangueirinho-belem-pa');

  assert.equal(matchRoute('/radar?tab=venues', routes)?.route.path, '/radar');
  assert.equal(matchRoute('/submit', routes)?.route.path, '/submit');
  assert.equal(matchRoute('/admin/login', routes)?.route.path, '/admin/login');
  assert.equal(matchRoute('/admin', routes)?.route.path, '/admin');
  assert.equal(matchRoute('/does-not-exist', routes), null);
});

test('dom.js escapes XSS payloads and blocks unsafe javascript: URLs', () => {
  assert.equal(
    escapeHtml('<script>alert("xss")</script> & \'test\''),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;',
  );
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(safeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://www.youtube.com/shorts/dQw4w9WgXcQ');
});

test('config.js and formatters.js expose centralized portal name and accurate PT-BR labels (C13, CB04)', () => {
  assert.equal(PORTAL_NAME, 'Varzea Futsal');
  assert.equal(REGION_OPTIONS.length, 6);
  assert.equal(MOMENT_CATEGORY_OPTIONS.length, 8);
  assert.equal(formatDuration(95), '01:35');
  assert.equal(getPositionLabel('goalkeeper'), 'Goleiro');
  assert.equal(getPositionLabel('defender'), 'Fixo');
  assert.equal(getPositionLabel('winger'), 'Ala');
  assert.equal(getPositionLabel('pivot'), 'Pivô');
  assert.equal(getCategoryLabel('memes'), 'Memes');
  assert.equal(getRejectionReasonLabel('duplicate_submission'), 'Submissão duplicada');
  assert.equal(
    formatPlayerIdentity({
      nickname: 'Bielzinho',
      full_name: 'Gabriel Souza',
      city: 'Belém',
      state_code: 'PA',
    }),
    'Bielzinho (Gabriel Souza) · Belém/PA',
  );
});

test('videoEmbed.js allows only native iframe origins and falls back cleanly for Instagram Reels (D08, C06, CB01)', () => {
  const yt = resolveEmbedConfig({
    external_url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
  });
  assert.equal(yt.canEmbed, true);
  assert.equal(yt.iframeSrc, 'https://www.youtube.com/embed/dQw4w9WgXcQ');

  const tt = resolveEmbedConfig({
    external_url: 'https://www.tiktok.com/@canal/video/7300000000000000001',
  });
  assert.equal(tt.canEmbed, true);
  assert.equal(tt.iframeSrc, 'https://www.tiktok.com/embed/v2/7300000000000000001');

  const ig = resolveEmbedConfig({
    external_url: 'https://www.instagram.com/reel/C0Varzea01/',
  });
  assert.equal(ig.canEmbed, false);
  assert.equal(ig.iframeSrc, null);
  assert.equal(ig.externalUrl, 'https://www.instagram.com/reel/C0Varzea01/');

  const hostile = resolveEmbedConfig({
    embed_url: 'https://evil.example.com/embed/123',
    external_url: 'https://evil.example.com/video/123',
  });
  assert.equal(hostile.canEmbed, false);
  assert.equal(hostile.iframeSrc, null);
});

test('Frontend JS uses zero external CDN scripts (C06) and emptyState links to /submit (CA11)', () => {
  function walk(dir) {
    let files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) files = files.concat(walk(full));
      else if (entry.name.endsWith('.js')) files.push(full);
    }
    return files;
  }

  for (const file of walk(FRONTEND_JS_DIR)) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('embed.js'), false, `${file} must not load third-party embed.js`);
    assert.equal(content.includes('cdn.jsdelivr.net'), false, `${file} must not load unapproved CDN`);
  }

  const emptyStateSrc = fs.readFileSync(
    path.join(FRONTEND_JS_DIR, 'components/emptyState.js'),
    'utf8',
  );
  assert.ok(emptyStateSrc.includes('/submit'));
});

test('getApiBaseUrl() uses localhost:3001 only on localhost/127.0.0.1 and Railway API in production/preview', () => {
  const originalWindow = globalThis.window;
  try {
    globalThis.window = { location: { hostname: 'localhost' } };
    assert.equal(getApiBaseUrl(), LOCAL_API_BASE_URL);
    assert.equal(getApiBaseUrl(), 'http://localhost:3001/api/v1');

    globalThis.window = { location: { hostname: '127.0.0.1' } };
    assert.equal(getApiBaseUrl(), 'http://localhost:3001/api/v1');

    globalThis.window = { location: { hostname: 'varzea-futsal.pages.dev' } };
    assert.equal(getApiBaseUrl(), PRODUCTION_API_BASE_URL);
    assert.equal(
      getApiBaseUrl(),
      'https://varzea-futsal-production.up.railway.app/api/v1',
    );

    globalThis.window = { location: { hostname: 'varzeafutsal.com.br' } };
    assert.equal(
      getApiBaseUrl(),
      'https://varzea-futsal-production.up.railway.app/api/v1',
    );
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});
