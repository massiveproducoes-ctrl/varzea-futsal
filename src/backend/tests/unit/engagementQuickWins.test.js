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
import { createRouter } from '../../../frontend/js/router.js';
import { closeModal, isModalOpen, openModal } from '../../../frontend/js/components/modalHost.js';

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

test('router popstate never re-renders Home when closing any modal or when pathname is unchanged', async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevNode = globalThis.Node;

  try {
    class MockNode {}
    globalThis.Node = MockNode;

    const winListeners = new Map();
    const docListeners = new Map();
    const historyStack = [{ state: {}, url: 'https://varzeafutsal.pages.dev/' }];
    let historyIdx = 0;

    function createMockNode(tag = 'div') {
      const node = Object.assign(new MockNode(), {
        tagName: tag.toUpperCase(),
        className: '',
        style: {},
        dataset: {},
        childNodes: [],
        attributes: {},
        addEventListener() {},
        removeEventListener() {},
        setAttribute(k, v) {
          this.attributes[k] = v;
        },
        appendChild(child) {
          this.childNodes.push(child);
          return child;
        },
        removeChild(child) {
          const i = this.childNodes.indexOf(child);
          if (i >= 0) this.childNodes.splice(i, 1);
        },
        querySelector() {
          return null;
        },
        querySelectorAll() {
          return [];
        },
        focus() {},
        get firstChild() {
          return this.childNodes[0] || null;
        },
      });
      return node;
    }

    const modalRoot = createMockNode('div');

    function dispatchWinEvent(type, eventObj = {}) {
      const handlers = [...(winListeners.get(type) || [])];
      for (const h of handlers) {
        if (h.once) {
          const list = winListeners.get(type);
          const idx = list.indexOf(h);
          if (idx >= 0) list.splice(idx, 1);
        }
        h.fn(eventObj);
      }
    }

    const locationObj = {
      pathname: '/',
      search: '',
      href: 'https://varzeafutsal.pages.dev/',
    };

    function syncLocationFromHistory() {
      const current = historyStack[historyIdx];
      const parsed = new URL(current.url);
      locationObj.pathname = parsed.pathname;
      locationObj.search = parsed.search;
      locationObj.href = parsed.href;
    }

    let scrollRestoredTo = null;
    globalThis.window = {
      location: locationObj,
      scrollY: 420,
      scrollTo(_x, y) {
        scrollRestoredTo = y;
      },
      matchMedia: () => ({ matches: false }),
      addEventListener(type, fn, opts = {}) {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push({ fn, once: Boolean(opts?.once) });
      },
      removeEventListener(type, fn) {
        const list = winListeners.get(type) || [];
        const idx = list.findIndex((entry) => entry.fn === fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      history: {
        get state() {
          return historyStack[historyIdx].state;
        },
        pushState(state, _title, url) {
          historyStack.splice(historyIdx + 1);
          const resolved = new URL(url || locationObj.href, 'https://varzeafutsal.pages.dev').href;
          historyStack.push({ state, url: resolved });
          historyIdx = historyStack.length - 1;
          syncLocationFromHistory();
        },
        replaceState(state, _title, url) {
          const resolved = new URL(url || locationObj.href, 'https://varzeafutsal.pages.dev').href;
          historyStack[historyIdx] = { state, url: resolved };
          syncLocationFromHistory();
        },
        back() {
          if (historyIdx > 0) {
            historyIdx -= 1;
            syncLocationFromHistory();
            dispatchWinEvent('popstate', { state: historyStack[historyIdx].state });
          }
        },
      },
    };

    globalThis.document = {
      body: { style: { overflow: '' } },
      activeElement: null,
      getElementById(id) {
        return id === 'modal-root' ? modalRoot : null;
      },
      createElement(tag) {
        return createMockNode(tag);
      },
      createTextNode(text) {
        return { textContent: text };
      },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = docListeners.get(type) || [];
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
    };

    const renderedPaths = [];
    const router = createRouter(
      [
        { path: '/', title: 'Home' },
        { path: '/tournaments', title: 'Torneios' },
      ],
      {
        onRouteChange({ pathname }) {
          renderedPaths.push(pathname);
        },
      },
    );

    router.start();
    assert.deepEqual(renderedPaths, ['/']);

    // 1. Open and close modal programmatically (X / Esc / backdrop) -> 0 Home re-renders + scroll preserved!
    openModal({ id: 'fan-badges', ariaLabel: 'Torcedor', content: createMockNode('div') });
    assert.equal(historyStack.length, 1, 'opening a modal must not push history');
    closeModal();
    assert.equal(historyIdx, 0, 'closing a modal must not go back in history');
    assert.deepEqual(renderedPaths, ['/']);
    assert.equal(scrollRestoredTo, 420);

    // 2. Browser Back (popstate) while a modal is open -> router dismisses it, 0 re-renders
    openModal({ id: 'match-quick', ariaLabel: 'Placar', content: createMockNode('div') });
    dispatchWinEvent('popstate', { state: null });
    assert.equal(isModalOpen(), false, 'popstate closes the open modal');
    assert.deepEqual(renderedPaths, ['/']);

    // 3. Same-pathname popstate (e.g. ?moment= cleared) -> 0 Home re-renders!
    dispatchWinEvent('popstate', { state: {} });
    assert.deepEqual(renderedPaths, ['/']);

    // 4. Genuine pathname change via popstate (/ -> /tournaments -> /) DOES re-render!
    router.navigate('/tournaments');
    assert.deepEqual(renderedPaths, ['/', '/tournaments']);
    window.history.back();
    assert.deepEqual(renderedPaths, ['/', '/tournaments', '/']);
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.Node = prevNode;
  }
});
