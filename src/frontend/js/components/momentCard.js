import { el, safeUrl } from '../utils/dom.js';
import { formatDuration, getCategoryLabel } from '../utils/formatters.js';

export function createMomentCard(moment, { onSelect } = {}) {
  const mediaContainer = el('div', { className: 'moment-card__media' });
  const mediaSlot = el('div', { className: 'moment-card__slot' });
  const previewSrc = safeUrl(moment.preview_url);
  const thumbSrc = safeUrl(moment.thumbnail_url);

  function renderUnavailablePlaceholder() {
    mediaSlot.replaceChildren(
      el('div', { className: 'moment-card__unavailable' }, [
        el('span', { className: 'badge', text: 'Prévia indisponível' }),
        el('span', { text: 'Toque para abrir o vídeo no canal original.' }),
      ]),
    );
  }

  function renderThumbnailFallback() {
    if (!thumbSrc) {
      renderUnavailablePlaceholder();
      return;
    }

    const img = el('img', {
      src: thumbSrc,
      alt: moment.title || 'Vídeo 9:16',
      className: 'moment-card__img',
      loading: 'lazy',
    });
    // CB01: Graceful card fallback if remote thumbnail fails to load
    img.addEventListener('error', renderUnavailablePlaceholder);
    mediaSlot.replaceChildren(img);
  }

  if (previewSrc) {
    const video = el('video', {
      src: previewSrc,
      poster: thumbSrc || undefined,
      autoplay: true,
      loop: true,
      muted: true,
      playsinline: true,
      preload: 'metadata',
      className: 'moment-card__video',
      'aria-label': moment.title || 'Prévia do vídeo 9:16',
    });
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.addEventListener('error', renderThumbnailFallback);
    mediaSlot.replaceChildren(video);
  } else {
    renderThumbnailFallback();
  }

  mediaContainer.appendChild(mediaSlot);

  const hasDuration =
    moment.duration_seconds !== null &&
    moment.duration_seconds !== undefined &&
    Number(moment.duration_seconds) > 0;

  mediaContainer.appendChild(
    el('div', { className: 'moment-card__top-tags' }, [
      el('span', { className: 'badge', text: getCategoryLabel(moment.category) }),
      hasDuration
        ? el('span', {
            className: 'moment-card__duration',
            text: formatDuration(moment.duration_seconds),
          })
        : null,
    ]),
  );

  const contextParts = [];
  if (moment.tournament?.name) contextParts.push(moment.tournament.name);
  if (moment.player?.nickname) contextParts.push(moment.player.nickname);
  if (!contextParts.length && moment.context) contextParts.push(moment.context);
  const contextLine = contextParts.join(' · ');

  const creatorDisplayName = moment.creator?.name || moment.creator_name;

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
          text: creatorDisplayName
            ? `Crédito: ${creatorDisplayName}`
            : 'Crédito: Canal independente',
        }),
      ]),
    ],
  );
}
