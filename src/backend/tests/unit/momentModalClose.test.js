import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const FRONTEND_JS_DIR = path.resolve(path.dirname(__filename), '../../../frontend/js');

const MOMENT_ID = '11111111-2222-4333-8444-555555555555';

function installMockDom() {
  const saved = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    localStorage: globalThis.localStorage,
  };

  class MockNode {}
  globalThis.Node = MockNode;

  function createMockNode(tag = 'div') {
    const listeners = new Map();
    const node = Object.assign(new MockNode(), {
      tagName: String(tag).toUpperCase(),
      className: '',
      textContent: '',
      style: {},
      dataset: {},
      childNodes: [],
      attributes: {},
      parentNode: null,
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        const list = listeners.get(type) || [];
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
      },
      dispatch(type, event) {
        for (const fn of [...(listeners.get(type) || [])]) fn(event);
      },
      setAttribute(k, v) {
        this.attributes[k] = v;
      },
      getAttribute(k) {
        return this.attributes[k] ?? null;
      },
      removeAttribute(k) {
        delete this.attributes[k];
      },
      append(...children) {
        children.forEach((c) => this.appendChild(c));
      },
      appendChild(child) {
        if (child && typeof child === 'object') child.parentNode = this;
        this.childNodes.push(child);
        return child;
      },
      removeChild(child) {
        const i = this.childNodes.indexOf(child);
        if (i >= 0) this.childNodes.splice(i, 1);
        return child;
      },
      replaceChildren(...children) {
        this.childNodes = [];
        children.forEach((c) => this.appendChild(c));
      },
      querySelector(selector) {
        if (selector === '[role="dialog"]') {
          return findNode(this, (n) => n.attributes?.role === 'dialog');
        }
        return null;
      },
      querySelectorAll() {
        return [];
      },
      closest() {
        return null;
      },
      focus() {},
      play() {
        return Promise.resolve();
      },
      pause() {},
      load() {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    });
    // Getters must be defined after Object.assign (which would snapshot them)
    Object.defineProperty(node, 'firstChild', { get: () => node.childNodes[0] || null });
    Object.defineProperty(node, 'children', {
      get: () => node.childNodes.filter((c) => c instanceof MockNode),
    });
    return node;
  }

  function findNode(root, predicate) {
    if (!root || !(root instanceof MockNode)) return null;
    if (predicate(root)) return root;
    for (const child of root.childNodes) {
      const hit = findNode(child, predicate);
      if (hit) return hit;
    }
    return null;
  }

  const modalRoot = createMockNode('div');
  const calls = { pushState: 0, back: 0, reload: 0, assign: 0 };
  const locationObj = {
    pathname: '/',
    search: '',
    hash: '',
    origin: 'https://varzeafutsal.pages.dev',
    href: 'https://varzeafutsal.pages.dev/?region=PA',
    reload() {
      calls.reload += 1;
    },
    assign() {
      calls.assign += 1;
    },
  };
  function setUrl(url) {
    const parsed = new URL(url, locationObj.origin);
    locationObj.pathname = parsed.pathname;
    locationObj.search = parsed.search;
    locationObj.hash = parsed.hash;
    locationObj.href = parsed.href;
  }
  setUrl('/?region=PA');

  let historyState = null;
  const docListeners = new Map();
  let scrollRestoredTo = null;

  globalThis.window = {
    location: locationObj,
    scrollY: 640,
    scrollTo(_x, y) {
      scrollRestoredTo = y;
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {},
    removeEventListener() {},
    open() {},
    history: {
      get state() {
        return historyState;
      },
      pushState(state, _t, url) {
        calls.pushState += 1;
        historyState = state;
        setUrl(url || locationObj.href);
      },
      replaceState(state, _t, url) {
        historyState = state;
        setUrl(url || locationObj.href);
      },
      back() {
        calls.back += 1;
      },
    },
  };

  const memoryStore = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memoryStore.has(k) ? memoryStore.get(k) : null),
    setItem: (k, v) => memoryStore.set(k, String(v)),
    removeItem: (k) => memoryStore.delete(k),
  };

  globalThis.document = {
    body: createMockNode('body'),
    activeElement: null,
    getElementById(id) {
      return id === 'modal-root' ? modalRoot : null;
    },
    createElement(tag) {
      return createMockNode(tag);
    },
    createElementNS(_ns, tag) {
      return createMockNode(tag);
    },
    createTextNode(text) {
      return { textContent: String(text) };
    },
    createDocumentFragment() {
      return createMockNode('#fragment');
    },
    querySelector() {
      return null;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type) || [];
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
  };

  return {
    modalRoot,
    calls,
    findNode,
    get scrollRestoredTo() {
      return scrollRestoredTo;
    },
    dispatchDocKey(key) {
      const event = { key, preventDefault() {}, shiftKey: false };
      for (const fn of [...(docListeners.get('keydown') || [])]) fn(event);
    },
    restore() {
      globalThis.window = saved.window;
      globalThis.document = saved.document;
      globalThis.Node = saved.Node;
      globalThis.localStorage = saved.localStorage;
    },
  };
}

function makeClickEvent(target) {
  const event = {
    target,
    button: 0,
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
  };
  return event;
}

const sampleMoment = {
  id: MOMENT_ID,
  title: 'Golaço de bicicleta na Série A de Benevides',
  category: 'goal',
  content_type: 'video',
  is_live: false,
  likes_count: 3,
  reactions: { brabo: 1, absurdo: 0, respeito: 0 },
  source_url: 'https://www.youtube.com/shorts/abc123',
  thumbnail_url: 'https://example.com/thumb.jpg',
};

test('momentModal: X button / Esc / backdrop close unmounts, clears ?moment= and never reloads or calls history.back()', async () => {
  const dom = installMockDom();
  try {
    const { openMomentModal } = await import('../../../frontend/js/components/momentModal.js');
    const { isModalOpen } = await import('../../../frontend/js/components/modalHost.js');

    // --- 1. Close via X button
    openMomentModal(sampleMoment);
    assert.equal(isModalOpen(), true);
    assert.equal(dom.modalRoot.childNodes.length, 1, 'modal mounted in #modal-root');
    assert.equal(
      new URL(window.location.href).searchParams.get('moment'),
      MOMENT_ID,
      'open sets ?moment=<id> via replaceState',
    );
    assert.equal(new URL(window.location.href).searchParams.get('region'), 'PA');
    assert.equal(dom.calls.pushState, 0, 'opening must never pushState');

    const closeBtn = dom.findNode(dom.modalRoot, (n) =>
      String(n.className || '').includes('ig-modal__close-btn'),
    );
    assert.ok(closeBtn, 'X close button rendered');
    const clickEvent = makeClickEvent(closeBtn);
    closeBtn.dispatch('click', clickEvent);

    assert.equal(clickEvent.defaultPrevented, true, 'X click must preventDefault');
    assert.equal(clickEvent.propagationStopped, true, 'X click must stopPropagation');
    assert.equal(isModalOpen(), false);
    assert.equal(dom.modalRoot.childNodes.length, 0, 'modal removed from DOM');
    assert.equal(new URL(window.location.href).searchParams.get('moment'), null, '?moment= cleared');
    assert.equal(new URL(window.location.href).searchParams.get('region'), 'PA', 'other params kept');
    assert.equal(window.location.pathname, '/');
    assert.equal(dom.scrollRestoredTo, 640, 'scroll restored');

    // --- 2. Close via Escape
    openMomentModal(sampleMoment);
    assert.equal(isModalOpen(), true);
    dom.dispatchDocKey('Escape');
    assert.equal(isModalOpen(), false);
    assert.equal(dom.modalRoot.childNodes.length, 0);
    assert.equal(new URL(window.location.href).searchParams.get('moment'), null);

    // --- 3. Close via backdrop click
    openMomentModal(sampleMoment);
    const backdrop = dom.modalRoot.childNodes[0];
    const backdropEvent = makeClickEvent(backdrop);
    backdrop.dispatch('click', backdropEvent);
    assert.equal(backdropEvent.defaultPrevented, true);
    assert.equal(isModalOpen(), false);
    assert.equal(dom.modalRoot.childNodes.length, 0);
    assert.equal(new URL(window.location.href).searchParams.get('moment'), null);

    // --- Never navigated / reloaded / went back
    assert.equal(dom.calls.back, 0, 'history.back() must never be called');
    assert.equal(dom.calls.pushState, 0, 'pushState must never be called');
    assert.equal(dom.calls.reload, 0, 'location.reload() must never be called');
    assert.equal(dom.calls.assign, 0, 'location.assign() must never be called');
  } finally {
    dom.restore();
  }
});

test('frontend source contains no history.back() / location.reload() and homePage consumes deep-link once', () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        const code = fs
          .readFileSync(full, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, '');
        if (/history\.back\s*\(|location\.reload\s*\(/.test(code)) {
          offenders.push(path.relative(FRONTEND_JS_DIR, full));
        }
      }
    }
  };
  walk(FRONTEND_JS_DIR);
  assert.deepEqual(offenders, [], `history.back()/location.reload() found in: ${offenders.join(', ')}`);

  const modalHost = fs.readFileSync(path.join(FRONTEND_JS_DIR, 'components/modalHost.js'), 'utf8');
  assert.ok(!/pushState\s*\(/.test(modalHost), 'modalHost must not pushState');

  const home = fs.readFileSync(path.join(FRONTEND_JS_DIR, 'pages/homePage.js'), 'utf8');
  assert.ok(home.includes('initialDeepLinkHandled'), 'homePage guards deep-link to first load only');
});
