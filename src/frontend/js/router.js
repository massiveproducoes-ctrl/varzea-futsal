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

  async function resolveCurrent() {
    const pathname = window.location.pathname || '/';
    const searchParams = new URLSearchParams(window.location.search || '');
    const matched = matchRoute(pathname, compiledRoutes);

    if (onRouteChange) {
      await onRouteChange({
        pathname,
        searchParams,
        matched,
        notFoundHandler,
      });
    }
  }

  function navigate(targetPath, { replace = false } = {}) {
    if (!targetPath) return;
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
    window.addEventListener('popstate', resolveCurrent);
    resolveCurrent();
  }

  return {
    navigate,
    resolveCurrent,
    start,
  };
}
