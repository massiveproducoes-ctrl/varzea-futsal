import { el, safeUrl } from '../utils/dom.js';
import { formatDuration, getCategoryLabel } from '../utils/formatters.js';

export function createMomentCard(moment, { onSelect } = {}) {
  const mediaContainer = el('div', { className: 'moment-card__media' });
  const thumbSrc = safeUrl(moment.thumbnail_url);

  function renderUnavailablePlaceholder() {
    mediaContainer.replaceChildren(
      el('div', { className: 'moment-card__unavailable' }, [
        el('span', { className: 'badge', text: 'Prévia indisponível' }),
        el('span', { text: 'Toque para abrir o vídeo no canal original.' }),
      ]),
    );
  }

  if (thumbSrc) {
    const img = el('img', {
      src: thumbSrc,
      alt: moment.title || 'Vídeo 9:16',
      className: 'moment-card__img',
      loading: 'lazy',
    });
    // CB01: Graceful card fallback if remote thumbnail fails to load
    img.addEventListener('error', renderUnavailablePlaceholder);
    mediaContainer.appendChild(img);
  } else {
    renderUnavailablePlaceholder();
  }

  mediaContainer.appendChild(
    el('div', { className: 'moment-card__top-tags' }, [
      el('span', { className: 'badge', text: getCategoryLabel(moment.category) }),
      el('span', {
        className: 'moment-card__duration',
        text: formatDuration(moment.duration_seconds),
      }),
    ]),
  );

  const contextParts = [];
  if (moment.tournament?.name) contextParts.push(moment.tournament.name);
  if (moment.player?.nickname) contextParts.push(moment.player.nickname);
  const contextLine = contextParts.join(' · ');

  return el(
    'button',
    {
      type: 'button',
      className: 'card card--interactive moment-card',
      onClick: () => {
        if (typeof onSelect === 'function') onSelect(moment);
      },
    },
    [
      mediaContainer,
      el('div', { className: 'moment-card__body' }, [
        el('span', { className: 'moment-card__title', text: moment.title }),
        contextLine
          ? el('span', { className: 'text-xs text-subtle truncate', text: contextLine })
          : null,
        el('span', {
          className: 'text-xs text-muted truncate',
          text: moment.creator?.name
            ? `Crédito: ${moment.creator.name}`
            : 'Crédito: Canal independente',
        }),
      ]),
    ],
  );
}
