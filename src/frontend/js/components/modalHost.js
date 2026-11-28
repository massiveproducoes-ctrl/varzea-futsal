import { clearNode, el } from '../utils/dom.js';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

let activeSession = null;
let isClosingModalProgrammatically = false;
let programmaticCloseResetTimer = null;
let justClosedByPopState = false;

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

export function isModalClosingProgrammatically() {
  return isClosingModalProgrammatically;
}

export function consumeProgrammaticModalClose() {
  if (!isClosingModalProgrammatically) return false;
  isClosingModalProgrammatically = false;
  if (programmaticCloseResetTimer) {
    clearTimeout(programmaticCloseResetTimer);
    programmaticCloseResetTimer = null;
  }
  return true;
}

export function consumePopStateModalClose() {
  if (!justClosedByPopState) return false;
  justClosedByPopState = false;
  return true;
}

export function resetModalPopStateFlag() {
  justClosedByPopState = false;
}

export const wasModalJustClosedByPopState = consumePopStateModalClose;

export function closeModal({ fromPopState = false, skipHistoryBack = false } = {}) {
  if (!activeSession) return;
  const session = activeSession;
  activeSession = null;

  if (fromPopState) {
    justClosedByPopState = true;
    queueMicrotask(() => {
      justClosedByPopState = false;
    });
  }

  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', session.onKeyDown);
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('popstate', session.onPopState);
  }

  const root = typeof document !== 'undefined' ? document.getElementById('modal-root') : null;
  if (root) clearNode(root);

  if (typeof document !== 'undefined' && document.body) {
    document.body.style.overflow = session.prevOverflow;
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo(0, session.savedScrollY);
  }

  const shouldPopHistory =
    session.pushedHistory &&
    !fromPopState &&
    !skipHistoryBack &&
    typeof window !== 'undefined' &&
    (window.history?.state?.__modalHost === true ||
      window.history?.state?.__vfModalId === session.id);

  if (shouldPopHistory) {
    isClosingModalProgrammatically = true;
    if (programmaticCloseResetTimer) {
      clearTimeout(programmaticCloseResetTimer);
    }
    programmaticCloseResetTimer = setTimeout(() => {
      isClosingModalProgrammatically = false;
      programmaticCloseResetTimer = null;
    }, 350);

    if (typeof session.onAfterHistoryBack === 'function') {
      const runCleanup = () => {
        try {
          session.onAfterHistoryBack();
        } catch {
          // ignore cleanup errors
        }
      };
      window.addEventListener('popstate', runCleanup, { once: true });
    }

    try {
      window.history.back();
    } catch {
      consumeProgrammaticModalClose();
      if (typeof session.onAfterHistoryBack === 'function') {
        session.onAfterHistoryBack();
      }
    }
  } else if (typeof session.onAfterHistoryBack === 'function') {
    try {
      session.onAfterHistoryBack();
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
  onAfterHistoryBack = null,
  pushHistory = true,
  rawBackdropContent = false,
} = {}) {
  if (typeof document === 'undefined') return null;
  const root = document.getElementById('modal-root');
  if (!root) return null;

  // Enforce single modal at a time without firing an extra history.back()
  let reusedModalHistory = false;
  if (activeSession) {
    const prev = activeSession;
    reusedModalHistory = Boolean(prev.pushedHistory);
    activeSession = null;
    document.removeEventListener('keydown', prev.onKeyDown);
    if (typeof window !== 'undefined') {
      window.removeEventListener('popstate', prev.onPopState);
    }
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

  let pushedHistory = reusedModalHistory;
  if (pushHistory && typeof window !== 'undefined') {
    const nextState = {
      ...(window.history?.state || {}),
      __modalHost: true,
      __vfModalId: id,
    };
    try {
      if (reusedModalHistory && window.history?.replaceState) {
        window.history.replaceState(nextState, '', window.location.href);
        pushedHistory = true;
      } else if (window.history?.pushState) {
        window.history.pushState(nextState, '', window.location.href);
        pushedHistory = true;
      }
    } catch {
      pushedHistory = false;
    }
  }

  if (document.body) {
    document.body.style.overflow = 'hidden';
  }
  clearNode(root);
  root.appendChild(backdrop);

  document.addEventListener('keydown', onKeyDown);
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onPopState);
  }

  activeSession = {
    id,
    savedScrollY,
    prevOverflow,
    prevFocused,
    onKeyDown,
    onPopState,
    onClose,
    onAfterHistoryBack,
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
    close: (opts) => closeModal(opts),
    backdrop,
    dialogEl,
  };
}
