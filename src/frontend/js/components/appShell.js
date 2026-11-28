import { PORTAL_NAME } from '../config.js';
import { clearNode, el } from '../utils/dom.js';
import { getProgress, subscribeFanProgress } from '../utils/fanProgress.js';
import { openFanBadgeModal, wireFanCelebrationToasts } from './fanBadgeModal.js';
import { openSubmitModal } from './submitModal.js';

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

function handleSubmitNavClick(event, currentPath) {
  if (currentPath === '/submit') return;
  if (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    event.preventDefault();
    event.stopPropagation();
    openSubmitModal({ type: 'moment' });
  }
}

export function renderAppShell(mountNode, { currentPath = '/' } = {}) {
  clearNode(mountNode);
  wireFanCelebrationToasts();

  const fanChipSlot = el('div', { className: 'fan-chip-slot' });

  function renderFanChip(snapshot = getProgress()) {
    clearNode(fanChipSlot);
    if (!snapshot || (snapshot.totalActions || 0) < 1) return;
    fanChipSlot.appendChild(
      el('button', {
        type: 'button',
        className: 'fan-chip',
        title: `Suas conquistas (${snapshot.points} pts)`,
        text: `${snapshot.level.icon} ${snapshot.level.name}`,
        onClick: () => openFanBadgeModal(),
      }),
    );
  }

  renderFanChip();
  const unsubscribeFan = subscribeFanProgress((detail) => {
    if (!fanChipSlot.isConnected) {
      unsubscribeFan();
      return;
    }
    renderFanChip(detail?.snapshot || getProgress());
  });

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
      el('div', { className: 'app-header__right' }, [
        fanChipSlot,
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
                onClick:
                  item.path === '/submit'
                    ? (e) => handleSubmitNavClick(e, currentPath)
                    : undefined,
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
          onClick:
            item.path === '/submit'
              ? (e) => handleSubmitNavClick(e, currentPath)
              : undefined,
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
