import { clearNode, el, safeUrl } from '../utils/dom.js';
import { formatDuration, getCategoryLabel } from '../utils/formatters.js';
import { resolveEmbedConfig } from '../utils/videoEmbed.js';

export function closeMomentModal() {
  const root = document.getElementById('modal-root');
  if (root) clearNode(root);
}

export function openMomentModal(moment) {
  const root = document.getElementById('modal-root');
  if (!root || !moment) return;

  closeMomentModal();

  const { canEmbed, iframeSrc, externalUrl } = resolveEmbedConfig(moment);
  const thumbSrc = safeUrl(moment.thumbnail_url);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      close();
    }
  };

  function close() {
    document.removeEventListener('keydown', handleKeyDown);
    closeMomentModal();
  }

  document.addEventListener('keydown', handleKeyDown);

  const frameBox = el('div', { className: 'video-frame-9x16' });

  function renderExternalFallback(reasonText) {
    clearNode(frameBox);
    if (thumbSrc) {
      const img = el('img', {
        src: thumbSrc,
        alt: moment.title || 'Capa do vídeo',
        style: 'width:100%;height:70%;object-fit:cover;border-bottom:1px solid #242429;',
      });
      img.addEventListener('error', () => img.remove());
      frameBox.appendChild(img);
    }
    frameBox.appendChild(
      el('div', { className: 'moment-card__unavailable', style: 'height:auto;flex:1;' }, [
        el('span', { className: 'badge', text: 'Reprodução externa' }),
        el('p', { text: reasonText }),
        externalUrl
          ? el('a', {
              href: externalUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn--primary btn--sm',
              text: 'Assistir no canal original',
            })
          : el('span', {
              className: 'text-xs text-subtle',
              text: 'Link de origem temporariamente indisponível.',
            }),
      ]),
    );
  }

  // D08 & C06: Native <iframe> only; graceful fallback if blocked or unsupported (CB01)
  if (canEmbed && iframeSrc) {
    const iframe = el('iframe', {
      src: iframeSrc,
      title: moment.title || 'Vídeo vertical 9:16',
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    iframe.addEventListener('error', () => {
      renderExternalFallback(
        'A plataforma de origem restringiu a exibição interna deste vídeo.',
      );
    });
    frameBox.appendChild(iframe);
  } else {
    renderExternalFallback(
      'Esta plataforma exibe o vídeo diretamente no canal original para preservar os créditos.',
    );
  }

  const relatedLinks = el('div', {
    style: 'display:flex;flex-wrap:wrap;gap:0.5rem;',
  });

  if (moment.creator?.slug) {
    relatedLinks.appendChild(
      el('a', {
        href: `/creators/${moment.creator.slug}`,
        className: 'badge',
        dataset: { link: 'true' },
        text: `Canal: ${moment.creator.name}`,
        onClick: close,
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
        onClick: close,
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
        onClick: close,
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
        onClick: close,
      }),
    );
  }

  const sheet = el('div', { className: 'modal-sheet', role: 'dialog', 'aria-modal': 'true' }, [
    el('div', { className: 'modal-sheet__header' }, [
      el('div', { style: 'display:flex;align-items:center;gap:0.5rem;' }, [
        el('span', { className: 'badge', text: getCategoryLabel(moment.category) }),
        el('span', {
          className: 'mono text-xs text-muted',
          text: formatDuration(moment.duration_seconds),
        }),
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        text: 'Fechar',
        onClick: close,
      }),
    ]),
    frameBox,
    el('h3', { text: moment.title }),
    relatedLinks,
    externalUrl
      ? el('a', {
          href: externalUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn--secondary btn--sm',
          text: 'Abrir publicação original',
        })
      : null,
  ]);

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      onClick: (event) => {
        if (event.target === backdrop) close();
      },
    },
    [sheet],
  );

  root.appendChild(backdrop);
}
