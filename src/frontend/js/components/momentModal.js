import { OFFICIAL_GROUP_LABEL, OFFICIAL_GROUP_URL } from '../config.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { formatDuration, getCategoryLabel, getInitials } from '../utils/formatters.js';
import {
  formatLikesCount,
  isMomentLiked,
  likeMomentAction,
  openWhatsAppShare,
  shareMomentAction,
  subscribeMomentLiked,
} from '../utils/likes.js';
import {
  REACTION_KINDS,
  hasReactedMoment,
  reactMomentAction,
  subscribeMomentReacted,
} from '../utils/reactions.js';
import { resolveEmbedConfig } from '../utils/videoEmbed.js';
import { closeModal, openModal } from './modalHost.js';
import {
  createExternalIcon,
  createHeartIcon,
  createShareIcon,
  createWhatsAppIcon,
} from './momentCard.js';

let activeCleanup = null;

function syncMomentUrlParam(momentId) {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    if (momentId) {
      url.searchParams.set('moment', String(momentId));
    } else {
      url.searchParams.delete('moment');
    }
    const qs = url.searchParams.toString();
    // replaceState only (never pushState) so no duplicate history entries are stacked
    window.history.replaceState(
      null,
      '',
      `${url.pathname}${qs ? `?${qs}` : ''}${url.hash || ''}`,
    );
  } catch {
    // ignore URL errors
  }
}

export function closeMomentModal() {
  if (typeof activeCleanup === 'function') {
    const cleanup = activeCleanup;
    activeCleanup = null;
    cleanup();
  }
  closeModal();
}

function handleCloseButtonClick(event) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  closeMomentModal();
}

// Related links navigate through the router's delegated document click handler,
// so propagation must NOT be stopped here — just dismiss the modal first.
function handleRelatedLinkClick() {
  closeMomentModal();
}

export function openMomentModal(initialMoment, { moments = null } = {}) {
  if (!initialMoment) return;

  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  const navigableList = (
    Array.isArray(moments) && moments.length > 0 ? moments : [initialMoment]
  ).filter(
    (item) =>
      item && !item.is_live && item.content_type !== 'live' && item.content_type !== 'promo',
  );
  const playlist = navigableList.length > 0 ? navigableList : [initialMoment];

  let currentIndex = playlist.findIndex((item) => String(item.id) === String(initialMoment.id));
  if (currentIndex < 0) currentIndex = 0;

  let unsubscribeLike = null;
  let unsubscribeReaction = null;

  const contentHost = el('div', { className: 'ig-modal-host-wrap' });

  function buildMomentView() {
    if (typeof unsubscribeLike === 'function') {
      unsubscribeLike();
      unsubscribeLike = null;
    }
    if (typeof unsubscribeReaction === 'function') {
      unsubscribeReaction();
      unsubscribeReaction = null;
    }

    const moment = playlist[currentIndex];
    if (!moment) return;

    syncMomentUrlParam(moment.id);

    const hasNavigation = playlist.length > 1;
    const { canEmbed, iframeSrc, externalUrl } = resolveEmbedConfig(moment);
    const previewSrc = safeUrl(moment.preview_url);
    const thumbSrc = safeUrl(moment.thumbnail_url);
    const creatorProfileUrl = safeUrl(moment.creator?.external_url) || externalUrl;
    const isPhotoLike = moment.content_type === 'photo' || moment.content_type === 'carousel';

    // Left column: Media stage
    const mediaStage = el('div', { className: 'ig-modal__stage' });

    function renderFallbackMedia(reasonText) {
      clearNode(mediaStage);
      if (thumbSrc) {
        const img = el('img', {
          src: thumbSrc,
          alt: moment.title || 'Mídia do lance',
          className: 'ig-modal__img',
        });
        img.addEventListener('error', () => img.remove());
        mediaStage.appendChild(img);
      }
      mediaStage.appendChild(
        el('div', { className: 'ig-modal__stage-fallback' }, [
          el('span', { className: 'badge', text: 'Reprodução externa' }),
          el('p', { className: 'text-xs text-muted', text: reasonText }),
          externalUrl
            ? el('a', {
                href: externalUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                className: 'btn btn--primary btn--sm',
                text: 'Assistir no canal original',
              })
            : null,
        ]),
      );
    }

    if (isPhotoLike && (thumbSrc || externalUrl)) {
      const highResSrc = thumbSrc || externalUrl;
      const img = el('img', {
        src: highResSrc,
        alt: moment.title || 'Imagem do lance',
        className: 'ig-modal__img',
      });
      img.addEventListener('error', () =>
        renderFallbackMedia('Abra a publicação original para visualizar em alta resolução.'),
      );
      mediaStage.appendChild(img);
    } else if (canEmbed && iframeSrc) {
      const iframe = el('iframe', {
        src: iframeSrc,
        title: moment.title || 'Player oficial do lance',
        className: 'ig-modal__iframe',
        allow:
          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
        allowfullscreen: true,
        referrerpolicy: 'strict-origin-when-cross-origin',
      });
      iframe.addEventListener('error', () =>
        renderFallbackMedia('A plataforma de origem restringiu a exibição incorporada.'),
      );
      mediaStage.appendChild(iframe);
    } else if (previewSrc) {
      const video = el('video', {
        src: previewSrc,
        poster: thumbSrc || undefined,
        autoplay: true,
        loop: true,
        muted: true,
        playsinline: true,
        controls: false,
        className: 'ig-modal__video',
      });
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;

      const muteBtn = el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm ig-modal__mute-btn',
        text: 'Mudo · Ativar som',
        onClick: () => {
          video.muted = !video.muted;
          muteBtn.textContent = video.muted ? 'Mudo · Ativar som' : 'Som ligado · Silenciar';
        },
      });

      video.addEventListener('error', () =>
        renderFallbackMedia('Abra a publicação original para assistir com áudio completo.'),
      );

      mediaStage.appendChild(video);
      mediaStage.appendChild(muteBtn);
    } else {
      renderFallbackMedia(
        'Esta plataforma exibe o vídeo diretamente no canal original para preservar os créditos.',
      );
    }

    // Right column: Details sidebar
    const creatorName = moment.creator?.name || moment.creator_name || 'Canal independente';
    const creatorHandle = moment.creator?.handle
      ? `@${String(moment.creator.handle).replace(/^@/, '')}`
      : creatorName;
    const creatorAvatarSrc = safeUrl(moment.creator?.avatar_url);

    const authorAvatar = creatorAvatarSrc
      ? el('img', { src: creatorAvatarSrc, alt: creatorName, className: 'avatar' })
      : el('span', { className: 'avatar', text: getInitials(creatorName) });

    const authorHeader = el('div', { className: 'ig-modal__author' }, [
      el('div', { className: 'ig-modal__author-info' }, [
        authorAvatar,
        el('div', { style: 'min-width:0;' }, [
          el('strong', { className: 'text-sm truncate', style: 'display:block;', text: creatorHandle }),
          el('span', { className: 'text-xs text-muted truncate', style: 'display:block;', text: creatorName }),
        ]),
      ]),
      el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-shrink:0;' }, [
        creatorProfileUrl
          ? el('a', {
              href: creatorProfileUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn--secondary btn--sm',
              text: 'Perfil original',
            })
          : null,
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm ig-modal__close-btn',
          'aria-label': 'Fechar modal',
          text: '✕',
          onClick: handleCloseButtonClick,
        }),
      ]),
    ]);

    const relatedLinks = el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.45rem;' });
    if (moment.creator?.slug) {
      relatedLinks.appendChild(
        el('a', {
          href: `/creators/${moment.creator.slug}`,
          className: 'badge',
          dataset: { link: 'true' },
          text: `Canal: ${moment.creator.name}`,
          onClick: handleRelatedLinkClick,
        }),
      );
    }
    if (moment.tournament?.slug) {
      relatedLinks.appendChild(
        el('a', {
          href: `/tournaments/${moment.tournament.slug}`,
          className: 'badge',
          dataset: { link: 'true' },
          text: `Torneio: ${moment.tournament.name}`,
          onClick: handleRelatedLinkClick,
        }),
      );
    }
    if (moment.match_id) {
      relatedLinks.appendChild(
        el('a', {
          href: `/matches/${moment.match_id}`,
          className: 'badge',
          dataset: { link: 'true' },
          text: 'Ver partida',
          onClick: handleRelatedLinkClick,
        }),
      );
    }
    if (moment.player?.slug) {
      relatedLinks.appendChild(
        el('a', {
          href: `/players/${moment.player.slug}`,
          className: 'badge',
          dataset: { link: 'true' },
          text: `Jogador: ${moment.player.nickname}`,
          onClick: handleRelatedLinkClick,
        }),
      );
    }

    // Quick Reactions (Modal only — never on Bento cards)
    const reactionButtons = new Map();
    const reactionsRow = el(
      'div',
      { className: 'ig-modal__reactions', role: 'group', 'aria-label': 'Reações rápidas' },
      REACTION_KINDS.map((rx) => {
        const active = hasReactedMoment(moment.id, rx.id);
        const countEl = el('span', {
          className: 'mono text-xs',
          text: String(Number(moment.reactions?.[rx.id]) || 0),
        });
        const btn = el(
          'button',
          {
            type: 'button',
            className: `reaction-pill ${active ? 'reaction-pill--active' : ''}`.trim(),
            'aria-pressed': String(active),
            onClick: () => reactMomentAction(moment, rx.id),
          },
          [el('span', { text: `${rx.emoji} ${rx.label}` }), countEl],
        );
        reactionButtons.set(rx.id, { btn, countEl });
        return btn;
      }),
    );

    unsubscribeReaction = subscribeMomentReacted((detail) => {
      if (String(detail.id) !== String(moment.id)) return;
      for (const rx of REACTION_KINDS) {
        const entry = reactionButtons.get(rx.id);
        if (!entry) continue;
        const reacted = hasReactedMoment(moment.id, rx.id);
        entry.btn.classList.toggle('reaction-pill--active', reacted);
        entry.btn.setAttribute('aria-pressed', String(reacted));
        entry.countEl.textContent = String(Number(detail.reactions?.[rx.id]) || 0);
      }
    });

    // Like, WhatsApp & Share actions
    let liked = isMomentLiked(moment.id);
    const modalLikeCount = el('span', {
      className: 'mono',
      text: formatLikesCount(moment.likes_count),
    });
    const modalHeartSlot = el('span', { style: 'display:inline-flex;' }, [
      createHeartIcon(liked),
    ]);

    const modalLikeBtn = el(
      'button',
      {
        type: 'button',
        className: `btn btn--secondary btn--sm ${liked ? 'btn--liked' : ''}`.trim(),
        'aria-pressed': String(liked),
        onClick: async () => {
          await likeMomentAction(moment);
        },
      },
      [modalHeartSlot, el('span', { text: 'Curtir' }), modalLikeCount],
    );

    unsubscribeLike = subscribeMomentLiked((detail) => {
      if (String(detail.id) === String(moment.id)) {
        liked = Boolean(detail.liked);
        modalLikeBtn.classList.toggle('btn--liked', liked);
        modalLikeBtn.setAttribute('aria-pressed', String(liked));
        modalLikeCount.textContent = formatLikesCount(detail.likes_count);
        modalHeartSlot.replaceChildren(createHeartIcon(liked));
      }
    });

    const whatsappShareBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn--primary btn--sm ig-modal__wa-btn',
        onClick: () => openWhatsAppShare(moment),
      },
      [createWhatsAppIcon(), el('span', { text: 'WhatsApp' })],
    );

    const modalShareBtn = el(
      'button',
      {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        onClick: () => shareMomentAction(moment),
      },
      [createShareIcon(), el('span', { text: 'Link' })],
    );

    const originalPostBtn = externalUrl
      ? el(
          'a',
          {
            href: externalUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'btn btn--secondary btn--sm',
          },
          [createExternalIcon(), el('span', { text: 'Original' })],
        )
      : null;

    const hasDuration =
      moment.duration_seconds !== null &&
      moment.duration_seconds !== undefined &&
      Number(moment.duration_seconds) > 0;

    const detailsBody = el('div', { className: 'ig-modal__body' }, [
      el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;' }, [
        el('span', { className: 'badge', text: getCategoryLabel(moment.category) }),
        moment.is_hot ? el('span', { className: 'bento-hot-badge', text: '🔥 Em alta' }) : null,
        hasDuration
          ? el('span', {
              className: 'mono text-xs text-muted',
              text: formatDuration(moment.duration_seconds),
            })
          : null,
        hasNavigation
          ? el('span', {
              className: 'mono text-xs text-subtle',
              style: 'margin-left:auto;',
              text: `${currentIndex + 1} / ${playlist.length}`,
            })
          : null,
      ]),
      el('h3', { className: 'ig-modal__title', text: moment.title }),
      moment.context
        ? el('p', { className: 'text-sm text-muted', text: moment.context })
        : null,
      relatedLinks.childNodes.length > 0 ? relatedLinks : null,
    ]);

    const actionsFooter = el('div', { className: 'ig-modal__footer' }, [
      reactionsRow,
      el('div', { className: 'ig-modal__actions' }, [
        modalLikeBtn,
        whatsappShareBtn,
        modalShareBtn,
        originalPostBtn,
      ]),
      el('div', { className: 'ig-modal__group-cta' }, [
        el('span', {
          className: 'text-xs text-muted',
          text: 'Mande lances e acompanhe a várzea em tempo real.',
        }),
        el('a', {
          href: OFFICIAL_GROUP_URL,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn--secondary btn--sm',
          text: OFFICIAL_GROUP_LABEL,
        }),
      ]),
    ]);

    const detailsCol = el('div', { className: 'ig-modal__details' }, [
      authorHeader,
      detailsBody,
      actionsFooter,
    ]);

    const sheet = el(
      'div',
      {
        className: 'ig-modal__sheet',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': moment.title || 'Detalhes do lance',
      },
      [mediaStage, detailsCol],
    );

    const prevBtn = hasNavigation
      ? el('button', {
          type: 'button',
          className: 'ig-modal__nav ig-modal__nav--prev',
          'aria-label': 'Lance anterior',
          text: '‹',
          onClick: () => goDelta(-1),
        })
      : null;

    const nextBtn = hasNavigation
      ? el('button', {
          type: 'button',
          className: 'ig-modal__nav ig-modal__nav--next',
          'aria-label': 'Próximo lance',
          text: '›',
          onClick: () => goDelta(1),
        })
      : null;

    clearNode(contentHost);
    if (prevBtn) contentHost.appendChild(prevBtn);
    contentHost.appendChild(sheet);
    if (nextBtn) contentHost.appendChild(nextBtn);
  }

  function goDelta(delta) {
    if (playlist.length <= 1) return;
    currentIndex = (currentIndex + delta + playlist.length) % playlist.length;
    buildMomentView();
  }

  const handleArrows = (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      goDelta(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goDelta(-1);
    }
  };

  document.addEventListener('keydown', handleArrows);
  activeCleanup = () => {
    document.removeEventListener('keydown', handleArrows);
    if (typeof unsubscribeLike === 'function') {
      unsubscribeLike();
      unsubscribeLike = null;
    }
    if (typeof unsubscribeReaction === 'function') {
      unsubscribeReaction();
      unsubscribeReaction = null;
    }
  };

  openModal({
    id: `moment-${initialMoment.id}`,
    variant: 'center',
    ariaLabel: initialMoment.title || 'Detalhes do lance',
    content: contentHost,
    rawBackdropContent: true,
    onAfterClose: () => {
      syncMomentUrlParam(null);
    },
    onClose: () => {
      if (typeof activeCleanup === 'function') {
        const cleanup = activeCleanup;
        activeCleanup = null;
        cleanup();
      }
    },
  });

  buildMomentView();
}
