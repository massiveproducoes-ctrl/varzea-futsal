import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeHotFlags } from '../../src/services/engagementScoring.js';
import {
  buildMomentShareUrl,
  buildWhatsAppText,
} from '../../../frontend/js/utils/share.js';
import {
  FAN_BADGES,
  FAN_LEVELS,
  createFanProgress,
} from '../../../frontend/js/utils/fanProgress.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_JS_DIR = path.resolve(__dirname, '../../../frontend/js');

test('computeHotFlags marks top 15% eligible moments (max 3, min 5 interactions) and excludes live/promo', () => {
  const now = new Date('2026-11-28T20:00:00Z');
  const moments = [
    // Live moment with huge likes -> NEVER is_hot
    {
      id: 'm-live',
      is_live: true,
      content_type: 'live',
      likes_count: 500,
      reactions: { brabo: 100, absurdo: 50, respeito: 50 },
      published_at: '2026-11-28T19:50:00Z',
    },
    // Promo card -> NEVER is_hot
    {
      id: 'm-promo',
      is_live: false,
      content_type: 'promo',
      likes_count: 200,
      published_at: '2026-11-28T19:50:00Z',
    },
    // Under threshold (< 5 interactions) -> NEVER is_hot
    {
      id: 'm-low',
      is_live: false,
      content_type: 'reel',
      likes_count: 4,
      reactions: { brabo: 0, absurdo: 0, respeito: 0 },
      published_at: '2026-11-28T19:55:00Z',
    },
    // 25 eligible moments -> top 15% = ceil(25*0.15) = 4, capped at max 3!
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `m-${i + 1}`,
      is_live: false,
      content_type: 'reel',
      likes_count: i < 3 ? 40 - i : 6,
      reactions: i < 3 ? { brabo: 10, absurdo: 5, respeito: 2 } : { brabo: 1, absurdo: 0, respeito: 0 },
      published_at: i < 3 ? '2026-11-28T19:30:00Z' : '2026-11-26T12:00:00Z',
    })),
  ];

  const scored = computeHotFlags(moments, now);
  const byId = new Map(scored.map((m) => [m.id, m]));

  assert.equal(byId.get('m-live').is_hot, false);
  assert.equal(byId.get('m-promo').is_hot, false);
  assert.equal(byId.get('m-low').is_hot, false);

  const hotItems = scored.filter((m) => m.is_hot);
  assert.equal(hotItems.length, 3);
  assert.deepEqual(
    hotItems.map((m) => m.id),
    ['m-1', 'm-2', 'm-3'],
  );
});

test('buildWhatsAppText formats <= 280 chars with category emoji, ?moment= deep-link and #VarzeaFutsal', () => {
  const momentId = '11111111-1111-4111-8111-111111111111';
  const baseUrl = 'https://varzeafutsal.pages.dev';
  const longTitle = 'Golaço de cavadinha no último segundo da final '.repeat(8);

  const shareUrl = buildMomentShareUrl({ id: momentId }, baseUrl);
  assert.equal(shareUrl, `${baseUrl}/?moment=${momentId}`);

  const text = buildWhatsAppText(
    {
      id: momentId,
      category: 'goals',
      title: longTitle,
      tournament: { name: 'Série A de Benevides 2026' },
    },
    baseUrl,
  );

  assert.ok(text.length <= 280, `WhatsApp text exceeded 280 chars: ${text.length}`);
  assert.ok(text.startsWith('⚽ '));
  assert.ok(text.includes(`?moment=${momentId}`));
  assert.ok(text.includes('#VarzeaFutsal'));
});

test('createFanProgress tracks levels, 7 badges, 3-day streak and survives throwing localStorage', () => {
  const backingStore = new Map();
  const fakeStorage = {
    getItem: (k) => (backingStore.has(k) ? backingStore.get(k) : null),
    setItem: (k, v) => backingStore.set(k, v),
    removeItem: (k) => backingStore.delete(k),
  };

  let currentDay = new Date('2026-11-26T15:00:00Z');
  const fan = createFanProgress({
    storage: fakeStorage,
    now: () => currentDay,
  });

  assert.equal(FAN_LEVELS.length, 4);
  assert.equal(FAN_BADGES.length, 7);
  assert.equal(fan.getProgress().level.name, 'Torcedor');

  // Day 1: like, react x3, share x3, submit, view_archive x2, view_match x3
  fan.recordAction('like');
  fan.recordAction('react');
  fan.recordAction('react');
  fan.recordAction('react');
  fan.recordAction('share');
  fan.recordAction('share');
  fan.recordAction('share');
  fan.recordAction('submit');
  fan.recordAction('view_archive');
  fan.recordAction('view_archive');
  fan.recordAction('view_match');
  fan.recordAction('view_match');
  fan.recordAction('view_match');

  // Day 2 & Day 3 for 3-day streak badge
  currentDay = new Date('2026-11-27T15:00:00Z');
  fan.recordAction('like');
  currentDay = new Date('2026-11-28T15:00:00Z');
  fan.recordAction('like');

  // Push to 150+ points -> Lenda da Várzea
  for (let i = 0; i < 4; i += 1) {
    fan.recordAction('submit');
  }

  const snap = fan.getProgress();
  assert.equal(snap.level.name, 'Lenda da Várzea');
  assert.equal(snap.streakDays, 3);
  assert.equal(snap.unlockedBadges.length, 7);

  fan.resetProgress();
  assert.equal(fan.getProgress().points, 0);
  assert.equal(fan.getProgress().unlockedBadges.length, 0);

  // Throwing storage resilience (e.g., private browsing)
  const throwingStorage = {
    getItem() {
      throw new Error('QuotaExceededError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
    removeItem() {
      throw new Error('QuotaExceededError');
    },
  };

  const resilientFan = createFanProgress({ storage: throwingStorage });
  assert.doesNotThrow(() => {
    resilientFan.recordAction('like');
    resilientFan.getProgress();
    resilientFan.resetProgress();
  });
});

test('Wave 8 zero-new-pages invariant: src/frontend/js/pages/ has exact 11 original pages and modals use modalHost', () => {
  const pagesDir = path.join(FRONTEND_JS_DIR, 'pages');
  const pageFiles = fs.readdirSync(pagesDir).sort();

  assert.deepEqual(pageFiles, [
    'adminDashboardPage.js',
    'adminLoginPage.js',
    'creatorDetailPage.js',
    'homePage.js',
    'matchDetailPage.js',
    'playerPassportPage.js',
    'radarPage.js',
    'submitPage.js',
    'tournamentDetailPage.js',
    'tournamentsPage.js',
    'venueDetailPage.js',
  ]);

  const modalConsumers = [
    'components/momentModal.js',
    'components/matchQuickModal.js',
    'components/submitModal.js',
    'components/fanBadgeModal.js',
    'components/archiveGallery.js',
  ];

  for (const rel of modalConsumers) {
    const src = fs.readFileSync(path.join(FRONTEND_JS_DIR, rel), 'utf8');
    assert.ok(src.includes('./modalHost.js'), `${rel} must mount through modalHost.js`);
  }
});
