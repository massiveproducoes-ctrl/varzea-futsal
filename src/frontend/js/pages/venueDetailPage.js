import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatTournamentPeriod,
  getTournamentStatusLabel,
} from '../utils/formatters.js';
import { createMatchCard } from '../components/matchCard.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

export async function renderVenueDetailPage({ container, params }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  pageWrap.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:140px;' }),
      el('div', { className: 'skeleton', style: 'min-height:180px;' }),
    ]),
  );

  try {
    const { data: venue } = await api.get(
      `/venues/${encodeURIComponent(params.slug)}`,
    );
    clearNode(pageWrap);

    document.title = `${venue.name} · ${PORTAL_NAME}`;
    const photoSrc = safeUrl(venue.photo_url);

    pageWrap.appendChild(
      el('div', { style: 'margin-bottom:0.75rem;' }, [
        el('a', {
          href: '/radar?tab=venues',
          className: 'section-link',
          dataset: { link: 'true' },
          text: '← Radar · Ginásios',
        }),
      ]),
    );

    pageWrap.appendChild(
      el('section', { className: 'card hero-card' }, [
        photoSrc
          ? el('img', {
              src: photoSrc,
              alt: venue.name,
              style:
                'width:100%;max-height:220px;object-fit:cover;border-radius:10px;border:1px solid #242429;',
              loading: 'lazy',
            })
          : null,
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
          el('h1', { style: 'font-size:1.5rem;font-weight:700;', text: venue.name }),
          el('span', { className: 'badge mono', text: `${venue.city}/${venue.state_code}` }),
        ]),
        venue.neighborhood
          ? el('p', { className: 'text-sm text-muted', text: `Bairro: ${venue.neighborhood}` })
          : null,
        venue.address_reference
          ? el('p', { className: 'text-xs text-subtle', text: `Referência: ${venue.address_reference}` })
          : null,
      ]),
    );

    // Hosted Tournaments
    const tournaments = venue.tournaments || [];
    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Torneios Sediados' }),
          el('span', { className: 'mono text-xs text-muted', text: `${tournaments.length}` }),
        ]),
        tournaments.length > 0
          ? el(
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
                      el('span', {
                        className: 'mono text-xs text-subtle',
                        text: formatTournamentPeriod(t.start_date, t.end_date),
                      }),
                    ]),
                    el('span', { style: 'font-weight:600;', text: `${t.name} (${t.edition})` }),
                  ],
                ),
              ),
            )
          : createEmptyState({
              title: 'Nenhum torneio vinculado ainda',
              description: `Conhece algum campeonato disputado no ${venue.name}? Envie com prova!`,
              ctaLabel: 'Enviar torneio',
              ctaHref: '/submit',
            }),
      ]),
    );

    // Hosted Matches
    const matches = venue.matches || [];
    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Partidas Sediadas' }),
          el('span', { className: 'mono text-xs text-muted', text: `${matches.length}` }),
        ]),
        matches.length > 0
          ? el(
              'div',
              { className: 'cards-grid' },
              matches.map((m) => createMatchCard(m, { fullWidth: true })),
            )
          : createEmptyState({
              title: 'Nenhuma partida registrada nesta quadra',
              description: 'Envie resultados de jogos realizados neste ginásio com link ou print de prova.',
              ctaLabel: 'Enviar partida',
              ctaHref: '/submit',
            }),
      ]),
    );
  } catch (error) {
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar ginásio.', 'error');
    pageWrap.appendChild(
      createEmptyState({
        title: error.status === 404 ? 'Ginásio não encontrado' : 'Erro ao carregar ginásio',
        description: error.message || 'Não foi possível localizar esta quadra.',
        ctaLabel: 'Voltar para o Radar',
        ctaHref: '/radar?tab=venues',
      }),
    );
  }
}
