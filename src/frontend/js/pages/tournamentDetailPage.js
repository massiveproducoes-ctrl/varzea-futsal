import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import {
  formatTournamentPeriod,
  getTournamentStatusLabel,
} from '../utils/formatters.js';
import { createBracketView } from '../components/bracketView.js';
import { createMatchCard } from '../components/matchCard.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

function createPodiumCard(label, slotData, isChampion = false) {
  if (!slotData || !slotData.team) return null;

  const playersList = (slotData.players || []).map((player) =>
    el('a', {
      href: `/players/${player.slug}`,
      className: 'badge',
      dataset: { link: 'true' },
      text: player.nickname,
    }),
  );

  return el('div', { className: 'card podium-slot' }, [
    el('div', {}, [
      el('span', {
        className: `badge ${isChampion ? 'badge--champion' : ''}`.trim(),
        text: label,
      }),
    ]),
    el('h3', { style: 'font-size:1rem;font-weight:600;', text: slotData.team.name }),
    el('span', {
      className: 'mono text-xs text-muted',
      text: `${slotData.team.city}/${slotData.team.state_code}`,
    }),
    playersList.length > 0
      ? el(
          'div',
          { style: 'display:flex;flex-wrap:wrap;gap:0.35rem;padding-top:0.4rem;border-top:1px solid #242429;' },
          playersList,
        )
      : null,
  ]);
}

export async function renderTournamentDetailPage({ container, params }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  pageWrap.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:140px;' }),
      el('div', { className: 'skeleton', style: 'min-height:180px;' }),
    ]),
  );

  try {
    const { data: tournament } = await api.get(
      `/tournaments/${encodeURIComponent(params.slug)}`,
    );

    clearNode(pageWrap);
    document.title = `${tournament.name} ${tournament.edition} · ${PORTAL_NAME}`;

    // 1. Hero Header
    pageWrap.appendChild(
      el('div', { className: 'card hero-card' }, [
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;' }, [
          el('a', {
            href: '/tournaments',
            className: 'section-link',
            dataset: { link: 'true' },
            text: '← Torneios',
          }),
          el('span', { className: 'badge', text: getTournamentStatusLabel(tournament.status) }),
        ]),
        el('div', {}, [
          el('h1', { style: 'font-size:1.5rem;font-weight:700;', text: tournament.name }),
          el('p', {
            className: 'mono text-xs text-muted',
            text: `Edição ${tournament.edition} · ${tournament.city}/${tournament.state_code} · ${formatTournamentPeriod(tournament.start_date, tournament.end_date)}`,
          }),
        ]),
        tournament.description
          ? el('p', { className: 'text-sm text-muted', text: tournament.description })
          : null,
      ]),
    );

    // 2. Official Podium (gracefully handles missing optional slots — CB05)
    const podiumCards = [
      createPodiumCard('Campeão', tournament.podium?.champion, true),
      createPodiumCard('Vice-campeão', tournament.podium?.runner_up, false),
      createPodiumCard('3º Lugar', tournament.podium?.third_place, false),
    ].filter(Boolean);

    if (podiumCards.length > 0) {
      pageWrap.appendChild(
        el('section', { className: 'section' }, [
          el('div', { className: 'section-header' }, [
            el('h2', { className: 'section-title', text: 'Pódio Oficial' }),
          ]),
          el('div', { className: 'podium-grid' }, podiumCards),
        ]),
      );
    }

    // 3. Individual Awards (Artilheiro & MVP — optional per CB05)
    const awardCards = [];
    if (tournament.awards?.top_scorer?.player) {
      const p = tournament.awards.top_scorer.player;
      const goals = tournament.awards.top_scorer.goals;
      awardCards.push(
        el(
          'a',
          {
            href: `/players/${p.slug}`,
            className: 'card card--interactive',
            dataset: { link: 'true' },
            style: 'padding:1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;',
          },
          [
            el('div', {}, [
              el('span', { className: 'badge', text: 'Artilheiro' }),
              el('h3', { style: 'margin-top:0.35rem;font-size:1rem;', text: p.nickname }),
              el('span', { className: 'mono text-xs text-muted', text: `${p.city}/${p.state_code}` }),
            ]),
            goals !== null && goals !== undefined
              ? el('span', { className: 'mono', style: 'font-size:1.35rem;font-weight:700;', text: `${goals}G` })
              : null,
          ],
        ),
      );
    }
    if (tournament.awards?.mvp) {
      const mvp = tournament.awards.mvp;
      awardCards.push(
        el(
          'a',
          {
            href: `/players/${mvp.slug}`,
            className: 'card card--interactive',
            dataset: { link: 'true' },
            style: 'padding:1rem;display:flex;flex-direction:column;gap:0.35rem;',
          },
          [
            el('div', {}, [el('span', { className: 'badge', text: 'MVP do Torneio' })]),
            el('h3', { style: 'font-size:1rem;', text: mvp.nickname }),
            el('span', { className: 'mono text-xs text-muted', text: `${mvp.city}/${mvp.state_code}` }),
          ],
        ),
      );
    }

    if (awardCards.length > 0) {
      pageWrap.appendChild(
        el('section', { className: 'section' }, [
          el('div', { className: 'section-header' }, [
            el('h2', { className: 'section-title', text: 'Premiações Individuais' }),
          ]),
          el('div', { className: 'awards-grid' }, awardCards),
        ]),
      );
    }

    // 4. Aggregated Venues & Independent Broadcasters (RF05 — clickable to /venues/:slug & /creators/:slug)
    const venues = tournament.venues || (tournament.venue ? [tournament.venue] : []);
    const broadcasters =
      tournament.broadcasters ||
      (tournament.broadcaster ? [tournament.broadcaster] : []);

    if (venues.length > 0 || broadcasters.length > 0) {
      const infoCards = [];

      if (venues.length > 0) {
        infoCards.push(
          el('div', { className: 'card', style: 'padding:1rem;display:flex;flex-direction:column;gap:0.6rem;' }, [
            el('span', { className: 'text-xs text-subtle', text: 'Ginásios Sede' }),
            ...venues.map((v) =>
              el(
                'a',
                {
                  href: `/venues/${v.slug}`,
                  className: 'section-link',
                  dataset: { link: 'true' },
                  style: 'display:flex;align-items:center;justify-content:space-between;padding:0.45rem 0.7rem;',
                },
                [
                  el('span', { text: v.name }),
                  el('span', { className: 'mono text-xs text-muted', text: `${v.city}/${v.state_code}` }),
                ],
              ),
            ),
          ]),
        );
      }

      if (broadcasters.length > 0) {
        infoCards.push(
          el('div', { className: 'card', style: 'padding:1rem;display:flex;flex-direction:column;gap:0.6rem;' }, [
            el('span', { className: 'text-xs text-subtle', text: 'Transmissão Independente' }),
            ...broadcasters.map((b) =>
              el(
                'a',
                {
                  href: `/creators/${b.slug}`,
                  className: 'section-link',
                  dataset: { link: 'true' },
                  style: 'display:flex;align-items:center;justify-content:space-between;padding:0.45rem 0.7rem;',
                },
                [
                  el('span', { text: b.name }),
                  el('span', { className: 'mono text-xs text-muted', text: b.state_code || '' }),
                ],
              ),
            ),
          ]),
        );
      }

      pageWrap.appendChild(
        el('section', { className: 'section' }, [
          el('div', { className: 'awards-grid' }, infoCards),
        ]),
      );
    }

    // 5. Knockout Bracket (RF05)
    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Chaveamento das Fases Finais' }),
        ]),
        createBracketView(tournament.knockout_bracket || []),
      ]),
    );

    // 6. Group Matches (if any)
    const groupMatches = tournament.group_matches || [];
    if (groupMatches.length > 0) {
      pageWrap.appendChild(
        el('section', { className: 'section' }, [
          el('div', { className: 'section-header' }, [
            el('h2', { className: 'section-title', text: 'Jogos da Fase de Grupos' }),
          ]),
          el(
            'div',
            { className: 'cards-grid' },
            groupMatches.map((m) => createMatchCard(m, { fullWidth: true })),
          ),
        ]),
      );
    }

    // 7. Tournament 9:16 Video Wall (RF05, RF09)
    const moments = tournament.moments || [];
    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Mural de Vídeos 9:16' }),
          el('a', {
            href: '/submit',
            className: 'section-link',
            dataset: { link: 'true' },
            text: '+ Enviar vídeo',
          }),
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
              title: 'Nenhum vídeo vinculado ainda',
              description: 'Tem gols, defesas, narrações ou memes desse torneio? Envie o link com prova!',
              ctaLabel: 'Enviar vídeo do torneio',
              ctaHref: '/submit',
            }),
      ]),
    );
  } catch (error) {
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar torneio.', 'error');
    pageWrap.appendChild(
      createEmptyState({
        title: error.status === 404 ? 'Torneio não encontrado' : 'Erro ao carregar torneio',
        description: error.message || 'Verifique o endereço ou volte para o diretório de torneios.',
        ctaLabel: 'Voltar para Torneios',
        ctaHref: '/tournaments',
      }),
    );
  }
}
