import {
  consumePopStateModalClose,
  consumeProgrammaticModalClose,
  isModalOpen,
  resetModalPopStateFlag,
} from './components/modalHost.js';

export function compileRoutePattern(pattern) {
  const paramNames = [];
  const escaped = pattern
    .replace(/\/+$/, '')
    .replace(/:([A-Za-z0-9_]+)/g, (_match, name) => {
      paramNames.push(name);
      return '([^/]+)';
    });

  const regexStr = escaped === '' ? '^/$' : `^${escaped}/?$`;
  return {
    pattern,
    regex: new RegExp(regexStr),
    paramNames,
  };
}

export function matchRoute(pathname, routes) {
  const cleanPath = (pathname || '/').split('?')[0] || '/';

  for (const route of routes) {
    const compiled = route._compiled || compileRoutePattern(route.path);
    const match = cleanPath.match(compiled.regex);
    if (!match) continue;

    const params = {};
    compiled.paramNames.forEach((name, idx) => {
      params[name] = decodeURIComponent(match[idx + 1]);
    });

    return { route, params };
  }

  return null;
}

export function createRouter(routes, { onRouteChange, notFoundHandler } = {}) {
  const compiledRoutes = routes.map((route) => ({
    ...route,
    _compiled: compileRoutePattern(route.path),
  }));

  let lastPathname = null;

  async function resolveCurrent() {
    const pathname = window.location.pathname || '/';
    const searchParams = new URLSearchParams(window.location.search || '');
    const matched = matchRoute(pathname, compiledRoutes);

    lastPathname = pathname;

    if (onRouteChange) {
      await onRouteChange({
        pathname,
        searchParams,
        matched,
        notFoundHandler,
      });
    }
  }

  function handlePopState(event) {
    // 1. Ignore popstate triggered programmatically when closing any modal (X, Esc, backdrop)
    if (consumeProgrammaticModalClose()) {
      return;
    }

    // 2. Ignore popstate when modalHost is open or just closed via browser Back button
    if (consumePopStateModalClose() || isModalOpen()) {
      return;
    }

    // 3. Ignore pure modal history states
    if (event?.state?.__modalHost === true) {
      return;
    }

    // 4. If pathname did not change (e.g. cleaning ?moment= or closing a modal on Home), never re-render
    const currentPathname = window.location.pathname || '/';
    if (lastPathname !== null && currentPathname === lastPathname) {
      return;
    }

    resolveCurrent();
  }

  function navigate(targetPath, { replace = false } = {}) {
    if (!targetPath) return;
    resetModalPopStateFlag();
    if (replace) {
      window.history.replaceState({}, '', targetPath);
    } else {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    resolveCurrent();
  }

  function handleLinkClick(event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const anchor = event.target.closest('a[data-link]');
    if (!anchor) return;

    const href = anchor.getAttribute('href');
    if (!href || href.startsWith('http://') || href.startsWith('https://')) return;

    event.preventDefault();
    navigate(href);
  }

  function start() {
    document.addEventListener('click', handleLinkClick);
    window.addEventListener('popstate', handlePopState);
    resolveCurrent();
  }

  return {
    navigate,
    resolveCurrent,
    start,
  };
}
