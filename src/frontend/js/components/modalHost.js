import { clearNode, el } from '../utils/dom.js';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// History policy: modalHost NEVER calls history.pushState on open nor
// history.back() on close. Closing via X / Esc / backdrop therefore never fires
// popstate, which previously re-rendered the page (flash) or bounced the user
// off-site when the modal was opened from a fresh deep-link load.
// Browser Back while a modal is open is handled by router.js (it calls closeModal()).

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

function swallowEvent(event) {
  if (!event) return;
  if (typeof event.preventDefault === 'function') event.preventDefault();
  if (typeof event.stopPropagation === 'function') event.stopPropagation();
}

export function isModalOpen() {
  return Boolean(activeSession);
}

export function closeModal() {
  if (!activeSession) return;
  const session = activeSession;
  activeSession = null;

  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', session.onKeyDown);
  }

  const root = typeof document !== 'undefined' ? document.getElementById('modal-root') : null;
  if (root) clearNode(root);

  if (typeof document !== 'undefined' && document.body) {
    document.body.style.overflow = session.prevOverflow;
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, session.savedScrollY);
  }

  if (typeof session.onAfterClose === 'function') {
    try {
      session.onAfterClose();
    } catch {
      // ignore cleanup errors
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
  onAfterClose = null,
  rawBackdropContent = false,
} = {}) {
  if (typeof document === 'undefined') return null;
  const root = document.getElementById('modal-root');
  if (!root) return null;

  // Enforce single modal at a time
  if (activeSession) {
    const prev = activeSession;
    activeSession = null;
    document.removeEventListener('keydown', prev.onKeyDown);
    if (typeof prev.onClose === 'function') prev.onClose();
    clearNode(root);
    if (document.body) {
      document.body.style.overflow = prev.prevOverflow;
    }
  }

  const savedScrollY = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
  const prevOverflow = document.body ? document.body.style.overflow : '';
  const prevFocused = document.activeElement;

  const resolvedVariant =
    variant === 'center' && isMobileViewport() ? 'sheet' : variant;

  let backdrop;
  let dialogEl;

  const onBackdropClick = (event) => {
    if (event.target !== backdrop) return;
    swallowEvent(event);
    closeModal();
  };

  if (rawBackdropContent && content) {
    backdrop = el(
      'div',
      {
        className: `modal-backdrop modal-host--${resolvedVariant}`,
        onClick: onBackdropClick,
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
          onClick: (event) => {
            swallowEvent(event);
            closeModal();
          },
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
        onClick: onBackdropClick,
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

  if (document.body) {
    document.body.style.overflow = 'hidden';
  }
  clearNode(root);
  root.appendChild(backdrop);

  document.addEventListener('keydown', onKeyDown);

  activeSession = {
    id,
    savedScrollY,
    prevOverflow,
    prevFocused,
    onKeyDown,
    onClose,
    onAfterClose,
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
