import { el, safeUrl } from '../utils/dom.js';
import { getCategoryLabel } from '../utils/formatters.js';
import {
  formatLikesCount,
  isMomentLiked,
  likeMomentAction,
  shareMomentAction,
  subscribeMomentLiked,
} from '../utils/likes.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgIcon(paths, { viewBox = '0 0 24 24', filled = false } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('fill', filled ? 'currentColor' : 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

export function createHeartIcon(filled = false) {
  return createSvgIcon(
    [
      'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z',
    ],
    { filled },
  );
}

export function createShareIcon() {
  return createSvgIcon([
    'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8',
    'M16 6l-4-4-4 4',
    'M12 2v13',
  ]);
}

export function createExternalIcon() {
  return createSvgIcon([
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
    'M15 3h6v6',
    'M10 14L21 3',
  ]);
}

function getCardSizeClass(cardSize, isBento) {
  if (!isBento) return 'bento-card--9x16';
  switch (cardSize) {
    case '16:9':
      return 'bento-card--16x9';
    case '1:1':
      return 'bento-card--1x1';
    case '3:4':
      return 'bento-card--3x4';
    case '9:16':
    default:
      return 'bento-card--9x16';
  }
}

function buildSubtitle(moment) {
  const parts = [];
  if (moment.tournament?.name) parts.push(moment.tournament.name);
  if (moment.player?.nickname) parts.push(moment.player.nickname);
  if (!parts.length && moment.context) parts.push(moment.context);
  const creatorLabel = moment.creator?.handle
    ? `@${String(moment.creator.handle).replace(/^@/, '')}`
    : moment.creator?.name || moment.creator_name;
  if (creatorLabel) parts.push(creatorLabel);
  return parts.join(' · ');
}

function buildTagLabel(moment) {
  if (moment.is_live || moment.content_type === 'live') return 'AO VIVO';
  if (moment.content_type === 'promo') return 'Destaque';
  if (moment.content_type === 'photo') return 'Foto';
  if (moment.content_type === 'carousel') return 'Carrossel';
  return getCategoryLabel(moment.category);
}

export function createPromoBentoCard(promoConfig) {
  if (!promoConfig?.enabled) return null;

  const targetHref = promoConfig.href || '/submit';
  const isExternal = targetHref.startsWith('http://') || targetHref.startsWith('https://');
  const mediaSrc = safeUrl(promoConfig.imageUrl);
  const sizeClass = getCardSizeClass(promoConfig.cardSize || '1:1', true);

  const attrs = {
    href: targetHref,
    className: `bento-card bento-card--promo ${sizeClass}`,
  };

  if (isExternal) {
    attrs.target = '_blank';
    attrs.rel = 'noopener noreferrer';
  } else {
    attrs.dataset = { link: 'true' };
  }

  return el('a', attrs, [
    mediaSrc
      ? el('img', {
          src: mediaSrc,
          alt: promoConfig.title || 'Destaque parceiro',
          className: 'bento-card__media-el',
          loading: 'lazy',
        })
      : el('div', { className: 'bento-promo-surface' }, [
          el('span', { className: 'badge', text: promoConfig.badge || 'Parceiro' }),
          el('strong', { className: 'bento-promo-surface__title', text: promoConfig.title }),
          promoConfig.subtitle
            ? el('p', { className: 'text-xs text-muted', text: promoConfig.subtitle })
            : null,
          promoConfig.ctaLabel
            ? el('span', { className: 'btn btn--primary btn--sm', text: promoConfig.ctaLabel })
            : null,
        ]),
    mediaSrc
      ? el('div', { className: 'bento-card__top-tag' }, [
          el('span', { className: 'bento-tag', text: promoConfig.badge || 'Parceiro' }),
        ])
      : null,
  ]);
}

export function createMomentCard(
  moment,
  { onSelect, bento = false, deferVideoPlay = false } = {},
) {
  const isLiveCard = Boolean(moment.is_live) || moment.content_type === 'live';
  const isPromoCard = moment.content_type === 'promo';
  const externalHref = safeUrl(moment.external_url);
  const previewSrc = safeUrl(moment.preview_url);
  const thumbSrc = safeUrl(moment.thumbnail_url);
  const sizeClass = getCardSizeClass(moment.card_size, bento);

  const mediaSlot = el('div', { className: 'bento-card__media' });

  function renderUnavailablePlaceholder() {
    mediaSlot.replaceChildren(
      el('div', { className: 'moment-card__unavailable' }, [
        el('span', {
          className: isLiveCard ? 'badge badge--live' : 'badge',
          text: isLiveCard ? 'AO VIVO' : 'Prévia indisponível',
        }),
        el('span', {
          text: isLiveCard
            ? 'Toque para abrir a transmissão no canal oficial.'
            : 'Toque para abrir o lance no canal original.',
        }),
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
      alt: moment.title || 'Lance de futsal',
      className: 'bento-card__media-el',
      loading: 'lazy',
    });
    img.addEventListener('error', renderUnavailablePlaceholder);
    mediaSlot.replaceChildren(img);
  }

  if (previewSrc && !isLiveCard && moment.content_type !== 'photo') {
    const videoAttrs = {
      src: previewSrc,
      poster: thumbSrc || undefined,
      loop: true,
      muted: true,
      playsinline: true,
      preload: 'metadata',
      className: 'bento-card__media-el',
      'aria-label': moment.title || 'Prévia do lance',
    };
    if (!deferVideoPlay) {
      videoAttrs.autoplay = true;
    } else {
      videoAttrs.dataset = { bentoLoop: 'true' };
    }

    const video = el('video', videoAttrs);
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.addEventListener('error', renderThumbnailFallback);
    mediaSlot.replaceChildren(video);
  } else {
    renderThumbnailFallback();
  }

  const topTag = el('div', { className: 'bento-card__top-tag' }, [
    el('span', {
      className: isLiveCard ? 'badge badge--live' : 'bento-tag',
      text: buildTagLabel(moment),
    }),
  ]);

  // Conditional LIVE card opens the official broadcast channel directly in a new tab (never embeds player)
  if (isLiveCard || isPromoCard) {
    const liveOverlay = el('div', { className: 'bento-card__overlay bento-card__overlay--always-subtle' }, [
      el('div', { className: 'bento-card__meta' }, [
        el('span', { className: 'bento-card__title', text: moment.title }),
        el('span', {
          className: 'bento-card__subtitle',
          text: isLiveCard
            ? `Assistir no canal oficial${moment.creator?.name ? ` · ${moment.creator.name}` : ''}`
            : buildSubtitle(moment),
        }),
      ]),
      el('div', { className: 'bento-card__rail' }, [
        el('span', { className: 'bento-rail-btn', 'aria-hidden': 'true' }, [
          createExternalIcon(),
        ]),
      ]),
    ]);

    return el(
      'a',
      {
        href: externalHref || '#',
        target: externalHref ? '_blank' : undefined,
        rel: externalHref ? 'noopener noreferrer' : undefined,
        className: `bento-card ${sizeClass} ${isLiveCard ? 'bento-card--live' : 'bento-card--promo'}`.trim(),
        'aria-label': `${isLiveCard ? 'Assistir ao vivo: ' : ''}${moment.title}`,
      },
      [mediaSlot, topTag, liveOverlay],
    );
  }

  // Hover Overlay (Desktop): dark bottom gradient + Title/Subtitle left + TikTok/Shorts vertical rail right
  let liked = isMomentLiked(moment.id);
  const likeCountEl = el('span', {
    className: 'bento-rail-btn__count mono',
    text: formatLikesCount(moment.likes_count),
  });
  const likeIconSlot = el('span', { className: 'bento-rail-btn__icon' }, [
    createHeartIcon(liked),
  ]);

  const likeBtn = el(
    'button',
    {
      type: 'button',
      className: `bento-rail-btn ${liked ? 'bento-rail-btn--liked' : ''}`.trim(),
      'aria-label': 'Curtir lance',
      'aria-pressed': String(liked),
      title: 'Curtir',
      onClick: async (event) => {
        event.stopPropagation();
        await likeMomentAction(moment);
      },
    },
    [likeIconSlot, likeCountEl],
  );

  // Keep counter synced if liked inside the Instagram modal
  const unsubscribe = subscribeMomentLiked((detail) => {
    if (!likeBtn.isConnected) {
      unsubscribe();
      return;
    }
    if (String(detail.id) === String(moment.id)) {
      liked = Boolean(detail.liked);
      likeBtn.classList.toggle('bento-rail-btn--liked', liked);
      likeBtn.setAttribute('aria-pressed', String(liked));
      likeCountEl.textContent = formatLikesCount(detail.likes_count);
      likeIconSlot.replaceChildren(createHeartIcon(liked));
    }
  });

  const shareBtn = el(
    'button',
    {
      type: 'button',
      className: 'bento-rail-btn',
      'aria-label': 'Compartilhar lance',
      title: 'Compartilhar',
      onClick: async (event) => {
        event.stopPropagation();
        await shareMomentAction(moment);
      },
    },
    [createShareIcon()],
  );

  const originalLink = externalHref
    ? el(
        'a',
        {
          href: externalHref,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'bento-rail-btn',
          'aria-label': 'Abrir publicação original',
          title: 'Abrir original',
          onClick: (event) => event.stopPropagation(),
        },
        [createExternalIcon()],
      )
    : null;

  const subtitleText = buildSubtitle(moment);

  const hoverOverlay = el('div', { className: 'bento-card__overlay' }, [
    el('div', { className: 'bento-card__meta' }, [
      el('span', { className: 'bento-card__title', text: moment.title }),
      subtitleText
        ? el('span', { className: 'bento-card__subtitle', text: subtitleText })
        : null,
    ]),
    el('div', { className: 'bento-card__rail' }, [likeBtn, shareBtn, originalLink]),
  ]);

  const card = el(
    'article',
    {
      className: `bento-card ${sizeClass}`,
      role: 'button',
      tabindex: '0',
      'aria-label': moment.title || 'Abrir lance',
      onClick: () => {
        if (typeof onSelect === 'function') onSelect(moment);
      },
      onKeydown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (typeof onSelect === 'function') onSelect(moment);
        }
      },
    },
    [mediaSlot, topTag, hoverOverlay],
  );

  return card;
}
