import { clearNode, el } from '../utils/dom.js';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeSession = null;

function isMobileViewport() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 640px)').matches
  );
}

function getFocusableElements(container) {
  if (!container) return [];
  return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
    (node) => node.offsetParent !== null || node === document.activeElement,
  );
}

export function isModalOpen() {
  return Boolean(activeSession);
}

export function closeModal({ fromPopState = false } = {}) {
  if (!activeSession) return;
  const session = activeSession;
  activeSession = null;

  document.removeEventListener('keydown', session.onKeyDown);
  window.removeEventListener('popstate', session.onPopState);

  const root = document.getElementById('modal-root');
  if (root) clearNode(root);

  document.body.style.overflow = session.prevOverflow;
  if (typeof window.scrollTo === 'function') {
    window.scrollTo(0, session.savedScrollY);
  }

  if (session.pushedHistory && !fromPopState) {
    try {
      if (window.history.state?.__vfModalId === session.id) {
        window.history.back();
      }
    } catch {
      // ignore history errors
    }
  }

  if (session.prevFocused && typeof session.prevFocused.focus === 'function') {
    try {
      session.prevFocused.focus({ preventScroll: true });
    } catch {
      // ignore focus restore failures
    }
  }

  if (typeof session.onClose === 'function') {
    session.onClose();
  }
}

export function openModal({
  id = 'modal',
  variant = 'center',
  ariaLabel = 'Janela modal',
  content = null,
  sheetClassName = '',
  showDefaultClose = false,
  onClose = null,
  pushHistory = true,
  rawBackdropContent = false,
} = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return null;

  // Enforce single modal at a time without double history pop
  if (activeSession) {
    const prev = activeSession;
    activeSession = null;
    document.removeEventListener('keydown', prev.onKeyDown);
    window.removeEventListener('popstate', prev.onPopState);
    if (typeof prev.onClose === 'function') prev.onClose();
    clearNode(root);
    document.body.style.overflow = prev.prevOverflow;
  }

  const savedScrollY = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
  const prevOverflow = document.body.style.overflow;
  const prevFocused = document.activeElement;

  const resolvedVariant =
    variant === 'center' && isMobileViewport() ? 'sheet' : variant;

  let backdrop;
  let dialogEl;

  if (rawBackdropContent && content) {
    backdrop = el(
      'div',
      {
        className: `modal-backdrop modal-host--${resolvedVariant}`,
        onClick: (event) => {
          if (event.target === backdrop) closeModal();
        },
      },
      Array.isArray(content) ? content : [content],
    );
    dialogEl = backdrop.querySelector('[role="dialog"]') || backdrop;
  } else {
    const closeBtn = showDefaultClose
      ? el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm modal-host__close',
          'aria-label': 'Fechar janela',
          text: '✕',
          onClick: () => closeModal(),
        })
      : null;

    dialogEl = el(
      'div',
      {
        className: `modal-host__panel modal-host__panel--${resolvedVariant} ${sheetClassName}`.trim(),
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': ariaLabel,
        tabindex: '-1',
      },
      [closeBtn, ...(Array.isArray(content) ? content : content ? [content] : [])],
    );

    backdrop = el(
      'div',
      {
        className: `modal-backdrop modal-host--${resolvedVariant}`,
        onClick: (event) => {
          if (event.target === backdrop) closeModal();
        },
      },
      [dialogEl],
    );
  }

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }
    if (event.key === 'Tab') {
      const focusables = getFocusableElements(dialogEl);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const onPopState = () => {
    if (activeSession && activeSession.id === id) {
      closeModal({ fromPopState: true });
    }
  };

  let pushedHistory = false;
  if (pushHistory && typeof window !== 'undefined' && window.history?.pushState) {
    try {
      window.history.pushState(
        { ...(window.history.state || {}), __vfModalId: id },
        '',
        window.location.href,
      );
      pushedHistory = true;
    } catch {
      pushedHistory = false;
    }
  }

  document.body.style.overflow = 'hidden';
  clearNode(root);
  root.appendChild(backdrop);

  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('popstate', onPopState);

  activeSession = {
    id,
    savedScrollY,
    prevOverflow,
    prevFocused,
    onKeyDown,
    onPopState,
    onClose,
    pushedHistory,
    backdrop,
    dialogEl,
  };

  const focusables = getFocusableElements(dialogEl);
  if (focusables[0]) {
    focusables[0].focus({ preventScroll: true });
  } else if (typeof dialogEl.focus === 'function') {
    dialogEl.focus({ preventScroll: true });
  }

  return {
    close: () => closeModal(),
    backdrop,
    dialogEl,
  };
}
