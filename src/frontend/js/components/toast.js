import { el, safeUrl } from '../utils/dom.js';

export function showToast(
  message,
  type = 'info',
  durationMs = 4000,
  { actionLabel = null, actionHref = null } = {},
) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const variantClass =
    type === 'error'
      ? 'toast--error'
      : type === 'success'
        ? 'toast--success'
        : type === 'invite'
          ? 'toast--invite'
          : '';

  const safeActionHref = safeUrl(actionHref);
  const children = [el('span', { className: 'toast__message', text: message })];

  if (actionLabel && safeActionHref) {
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
