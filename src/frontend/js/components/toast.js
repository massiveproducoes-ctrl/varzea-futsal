import { el, safeUrl } from '../utils/dom.js';

export function showToast(
  message,
  type = 'info',
  durationMs = 4000,
  { actionLabel = null, actionHref = null, actionOnClick = null } = {},
) {
  if (typeof document === 'undefined') return;
  const root = document.getElementById('toast-root');
  if (!root) return;

  const variantClass =
    type === 'error'
      ? 'toast--error'
      : type === 'success'
        ? 'toast--success'
        : type === 'invite'
          ? 'toast--invite'
          : type === 'celebrate'
            ? 'toast--celebrate'
            : '';

  const safeActionHref = safeUrl(actionHref);
  const children = [el('span', { className: 'toast__message', text: message })];

  if (actionLabel && typeof actionOnClick === 'function') {
    children.push(
      el('div', { className: 'toast__actions' }, [
        el('button', {
          type: 'button',
          className: 'btn btn--primary btn--sm',
          text: actionLabel,
          onClick: () => {
            actionOnClick();
            toastNode.remove();
          },
        }),
      ]),
    );
  } else if (actionLabel && safeActionHref) {
    children.push(
      el('div', { className: 'toast__actions' }, [
        el('a', {
          href: safeActionHref,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn--primary btn--sm',
          text: actionLabel,
        }),
      ]),
    );
  }

  const toastNode = el(
    'div',
    {
      className: `toast ${variantClass}`.trim(),
      role: type === 'error' ? 'alert' : 'status',
    },
    children,
  );

  root.appendChild(toastNode);

  window.setTimeout(() => {
    toastNode.remove();
  }, durationMs);
}
