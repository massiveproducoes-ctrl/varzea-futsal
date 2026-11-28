import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatTournamentPeriod,
  getCreatorRoleLabel,
  getInitials,
  getTournamentStatusLabel,
} from '../utils/formatters.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

export async function renderCreatorDetailPage({ container, params }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  pageWrap.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:140px;' }),
      el('div', { className: 'skeleton', style: 'min-height:200px;' }),
    ]),
  );

  try {
    const { data: creator } = await api.get(
      `/creators/${encodeURIComponent(params.slug)}`,
    );
    clearNode(pageWrap);

    document.title = `${creator.name} · ${PORTAL_NAME}`;

    const avatarSrc = safeUrl(creator.avatar_url);
    const externalHref = safeUrl(creator.external_url);

    pageWrap.appendChild(
      el('div', { style: 'margin-bottom:0.75rem;' }, [
        el('a', {
          href: '/radar?tab=creators',
          className: 'section-link',
          dataset: { link: 'true' },
          text: '← Radar · Mídias e Influenciadores',
        }),
      ]),
    );

    pageWrap.appendChild(
      el('section', { className: 'card passport-header' }, [
        el('div', { style: 'display:flex;align-items:center;gap:1rem;' }, [
          avatarSrc
            ? el('img', {
                src: avatarSrc,
                alt: creator.name,
                className: 'avatar avatar--lg',
                loading: 'lazy',
              })
            : el('span', {
                className: 'avatar avatar--lg',
                text: getInitials(creator.name),
              }),
          el('div', { style: 'display:flex;flex-direction:column;gap:0.25rem;' }, [
            el('h1', { style: 'font-size:1.5rem;font-weight:700;', text: creator.name }),
            creator.handle
              ? el('span', { className: 'mono text-xs text-muted', text: creator.handle })
              : null,
            el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.2rem;' }, [
              el('span', { className: 'badge', text: getCreatorRoleLabel(creator.role) }),
              creator.state_code
                ? el('span', {
                    className: 'badge mono',
                    text: [creator.city, creator.state_code].filter(Boolean).join('/'),
                  })
                : null,
            ]),
            creator.bio
              ? el('p', { className: 'text-sm text-muted', style: 'margin-top:0.4rem;', text: creator.bio })
              : null,
          ]),
        ]),
        externalHref
          ? el('a', {
              href: externalHref,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn--primary btn--sm',
              text: 'Acessar canal original',
            })
          : null,
      ]),
    );

    // Covered/broadcasted tournaments
    const tournaments = creator.tournaments || [];
    if (tournaments.length > 0) {
      pageWrap.appendChild(
        el('section', { className: 'section' }, [
          el('div', { className: 'section-header' }, [
            el('h2', { className: 'section-title', text: 'Torneios Transmitidos' }),
          ]),
          el(
            'div',
            { className: 'cards-grid' },
            tournaments.map((t) =>
              el(
                'a',
                {
                  href: `/tournaments/${t.slug}`,
                  className: 'card card--interactive',
                  dataset: { link: 'true' },
                  style: 'padding:0.9rem 1rem;display:flex;flex-direction:column;gap:0.3rem;',
                },
                [
                  el('div', { style: 'display:flex;justify-content:space-between;gap:0.5rem;' }, [
                    el('span', { className: 'badge', text: getTournamentStatusLabel(t.status) }),
                    el('span', { className: 'mono text-xs text-muted', text: `${t.city}/${t.state_code}` }),
                  ]),
                  el('span', { style: 'font-weight:600;', text: `${t.name} (${t.edition})` }),
                  el('span', {
                    className: 'mono text-xs text-subtle',
                    text: formatTournamentPeriod(t.start_date, t.end_date),
                  }),
                ],
              ),
            ),
          ),
        ]),
      );
    }

    // Credited 9:16 videos
    const moments = creator.moments || [];
    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Vídeos 9:16 Creditados' }),
          el('span', { className: 'mono text-xs text-muted', text: `${moments.length} vídeos` }),
        ]),
        moments.length > 0
          ? el(
              'div',
              { className: 'moments-grid' },
              moments.map((mom) =>
                createMomentCard(mom, { onSelect: (selected) => openMomentModal(selected) }),
              ),
            )
          : createEmptyState({
              title: 'Nenhum vídeo creditado ainda',
              description: `Envie lances 9:16 publicados por ${creator.name} com link de prova.`,
              ctaLabel: 'Enviar vídeo deste canal',
              ctaHref: '/submit',
            }),
      ]),
    );
  } catch (error) {
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar criador.', 'error');
    pageWrap.appendChild(
      createEmptyState({
        title: error.status === 404 ? 'Criador ou canal não encontrado' : 'Erro ao carregar canal',
        description: error.message || 'Não foi possível localizar este canal.',
        ctaLabel: 'Voltar para o Radar',
        ctaHref: '/radar?tab=creators',
      }),
    );
  }
}
