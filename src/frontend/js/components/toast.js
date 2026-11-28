import { el } from '../utils/dom.js';

export function showToast(message, type = 'info', durationMs = 4000) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const variantClass =
    type === 'error'
      ? 'toast--error'
      : type === 'success'
        ? 'toast--success'
        : '';

  const toastNode = el('div', {
    className: `toast ${variantClass}`.trim(),
    role: type === 'error' ? 'alert' : 'status',
    text: message,
  });

  root.appendChild(toastNode);

  window.setTimeout(() => {
    toastNode.remove();
  }, durationMs);
}
