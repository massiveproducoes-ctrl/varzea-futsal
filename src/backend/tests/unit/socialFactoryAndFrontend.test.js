import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const CONTENT_FACTORY_DIR = path.join(REPO_ROOT, 'content-factory');
const FRONTEND_DIR = path.join(REPO_ROOT, 'src/frontend');

test('content-factory render-cards.js and render-reel.js pass --dry-run smoke checks cleanly', () => {
  const cardsOut = execFileSync(
    process.execPath,
    [path.join(CONTENT_FACTORY_DIR, 'render-cards.js'), '--dry-run'],
    { cwd: REPO_ROOT, encoding: 'utf8' },
  );
  const cardsJson = JSON.parse(cardsOut);
  assert.equal(cardsJson.dryRun, true);
  assert.equal(cardsJson.script, 'render-cards.js');
  assert.equal(cardsJson.carouselSlides.length, 4);

  const reelOut = execFileSync(
    process.execPath,
    [path.join(CONTENT_FACTORY_DIR, 'render-reel.js'), '--dry-run'],
    { cwd: REPO_ROOT, encoding: 'utf8' },
  );
  const reelJson = JSON.parse(reelOut);
  assert.equal(reelJson.dryRun, true);
  assert.equal(reelJson.script, 'render-reel.js');
  assert.equal(reelJson.composition, 'VarzeaReel');

  const assetsReadme = fs.readFileSync(
    path.join(CONTENT_FACTORY_DIR, 'assets/README.md'),
    'utf8',
  );
  assert.match(assetsReadme, /gerar_imagem_tcs/);
  assert.match(assetsReadme, /photos\/<torneio>\/<ano>/);
});

test('Frontend UX invariants: zero live iframes, strict pointer-fine hover guard and >= 72px creator logos', () => {
  const matchQuickSrc = fs.readFileSync(
    path.join(FRONTEND_DIR, 'js/components/matchQuickModal.js'),
    'utf8',
  );
  assert.equal(/<iframe|['"]iframe['"]/i.test(matchQuickSrc), false, 'matchQuickModal must never embed iframes');

  const momentCardSrc = fs.readFileSync(
    path.join(FRONTEND_DIR, 'js/components/momentCard.js'),
    'utf8',
  );
  assert.equal(/<iframe|['"]iframe['"]/i.test(momentCardSrc), false, 'momentCard must never embed iframes');

  const componentsCss = fs.readFileSync(
    path.join(FRONTEND_DIR, 'css/components.css'),
    'utf8',
  );
  assert.match(componentsCss, /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/);

  const pagesCss = fs.readFileSync(
    path.join(FRONTEND_DIR, 'css/pages.css'),
    'utf8',
  );
  const logoWidthMatch = pagesCss.match(/\.creator-spotlight__logo\s*\{[\s\S]*?width:\s*(\d+)px/);
  assert.ok(logoWidthMatch, '.creator-spotlight__logo width must be defined');
  assert.ok(Number(logoWidthMatch[1]) >= 72, 'Creator spotlight logo must be >= 72px');
});
