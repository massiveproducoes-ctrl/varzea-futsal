import { PORTAL_NAME } from '../config.js';
import { clearNode, el } from '../utils/dom.js';

const PRIMARY_NAV_ITEMS = Object.freeze([
  { path: '/', label: 'Início' },
  { path: '/tournaments', label: 'Torneios' },
  { path: '/radar', label: 'Radar' },
  { path: '/submit', label: 'Enviar' },
]);

function isNavItemActive(currentPath, itemPath) {
  if (itemPath === '/') return currentPath === '/';
  return currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
}

export function renderAppShell(mountNode, { currentPath = '/' } = {}) {
  clearNode(mountNode);

  const header = el('header', { className: 'app-header' }, [
    el('div', { className: 'container app-header__inner' }, [
      el(
        'a',
        { href: '/', className: 'brand-link', dataset: { link: 'true' } },
        [
          el('img', {
            src: '/assets/vf-monogram.svg',
            alt: '',
            'aria-hidden': 'true',
            className: 'brand-logo',
            width: '37',
            height: '28',
          }),
          el('span', { text: PORTAL_NAME }),
        ],
      ),
      el(
        'nav',
        { className: 'desktop-nav', 'aria-label': 'Navegação principal' },
        [
          ...PRIMARY_NAV_ITEMS.map((item) =>
            el('a', {
              href: item.path,
              className: `desktop-nav__link ${
                isNavItemActive(currentPath, item.path)
                  ? 'desktop-nav__link--active'
                  : ''
              }`.trim(),
              dataset: { link: 'true' },
              text: item.label,
            }),
          ),
          el('a', {
            href: '/admin',
            className: `desktop-nav__link ${
              currentPath.startsWith('/admin') ? 'desktop-nav__link--active' : ''
            }`.trim(),
            dataset: { link: 'true' },
            text: 'Admin',
          }),
        ],
      ),
    ]),
  ]);

  const pageContent = el('main', {
    id: 'page-content',
    className: 'app-main',
  });

  const bottomNav = el(
    'nav',
    { className: 'bottom-nav', 'aria-label': 'Navegação mobile' },
    PRIMARY_NAV_ITEMS.map((item) =>
      el(
        'a',
        {
          href: item.path,
          className: `bottom-nav__item ${
            isNavItemActive(currentPath, item.path) ? 'bottom-nav__item--active' : ''
          }`.trim(),
          dataset: { link: 'true' },
        },
        [el('span', { text: item.label })],
      ),
    ),
  );

  mountNode.appendChild(header);
  mountNode.appendChild(pageContent);
  mountNode.appendChild(bottomNav);

  return pageContent;
}
