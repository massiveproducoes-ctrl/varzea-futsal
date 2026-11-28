import { getMatchMoments, getTournamentStandings } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { recordAction } from '../utils/fanProgress.js';
import {
  formatDateTime,
  getInitials,
  getMatchStageLabel,
  getMatchStatusLabel,
} from '../utils/formatters.js';
import { closeModal, openModal } from './modalHost.js';
import { openMomentModal } from './momentModal.js';
import { createStandingsTable } from './standingsTable.js';
import { openSubmitModal } from './submitModal.js';
import { showToast } from './toast.js';

function createTeamChip(team, fallbackLabel) {
  const badgeSrc = safeUrl(team?.badge_url);
  return el('div', { className: 'match-quick__team' }, [
    badgeSrc
      ? el('img', {
          src: badgeSrc,
          alt: team?.name || fallbackLabel,
          className: 'team-badge',
        })
      : el('span', {
          className: 'team-badge',
          text: (team?.short_name || getInitials(team?.name || fallbackLabel)).slice(0, 3),
        }),
    el('strong', { className: 'text-sm', text: team?.name || fallbackLabel }),
  ]);
}

async function openTournamentStandingsDrawer(tournament) {
  const bodySlot = el('div', { className: 'admin-modal__body' }, [
    el('div', { className: 'skeleton', style: 'min-height:180px;' }),
  ]);

  const header = el('div', { className: 'admin-modal__header' }, [
    el('div', { style: 'display:flex;flex-direction:column;gap:0.15rem;' }, [
      el('span', { className: 'text-xs text-subtle mono', text: 'TABELA DE CLASSIFICAÇÃO' }),
      el('h3', { style: 'font-size:1.05rem;', text: tournament.name }),
    ]),
    el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      'aria-label': 'Fechar tabela',
      text: '✕',
      onClick: () => closeModal(),
    }),
  ]);

  const footer = el('div', { className: 'admin-modal__footer' }, [
    el('a', {
      href: `/tournaments/${tournament.slug}`,
      className: 'btn btn--secondary btn--sm',
      dataset: { link: 'true' },
      text: 'Abrir página completa do torneio →',
      onClick: () => closeModal(),
    }),
  ]);

  openModal({
    id: `standings-drawer-${tournament.slug}`,
    variant: 'drawer',
    ariaLabel: `Tabela de ${tournament.name}`,
    content: [header, bodySlot, footer],
  });

  try {
    const { data } = await getTournamentStandings(tournament.slug);
    clearNode(bodySlot);
    bodySlot.appendChild(createStandingsTable(data || []));
  } catch (err) {
    clearNode(bodySlot);
    showToast(err.message || 'Erro ao carregar tabela do torneio.', 'error');
    bodySlot.appendChild(
      el('p', { className: 'text-sm text-muted', text: 'Não foi possível carregar a tabela agora.' }),
    );
  }
}

export function openMatchQuickModal(match) {
  if (!match?.id) return;
  recordAction('view_match');

  const homeName = match.home_team?.name || 'Mandante';
  const awayName = match.away_team?.name || 'Visitante';
  const matchLabel = `${homeName} x ${awayName}`;
  const isLive = match.status === 'live';
  const homeScore =
    match.home_score !== null && match.home_score !== undefined ? String(match.home_score) : '—';
  const awayScore =
    match.away_score !== null && match.away_score !== undefined ? String(match.away_score) : '—';
  const hasPenalties =
    match.home_penalty_score !== null &&
    match.home_penalty_score !== undefined &&
    match.away_penalty_score !== null &&
    match.away_penalty_score !== undefined;

  // Never embed live iframes — open official broadcaster externally in a new tab
  const liveExternalUrl =
    safeUrl(match.broadcast_url) ||
    safeUrl(match.live_url) ||
    safeUrl(match.broadcaster?.external_url);

  const momentsSlot = el('div', { className: 'match-quick__moments' }, [
    el('div', { className: 'skeleton', style: 'min-height:92px;' }),
  ]);

  const header = el('div', { className: 'admin-modal__header' }, [
    el('div', { style: 'display:flex;flex-direction:column;gap:0.2rem;min-width:0;' }, [
      el('div', { style: 'display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap;' }, [
        el('span', {
          className: isLive ? 'badge badge--live' : 'badge',
          text: isLive ? 'AO VIVO' : getMatchStatusLabel(match.status),
        }),
        el('span', {
          className: 'text-xs text-muted truncate',
          text: match.tournament?.name || getMatchStageLabel(match.stage),
        }),
      ]),
      el('span', {
        className: 'mono text-xs text-subtle',
        text: [
          formatDateTime(match.kickoff_at),
          match.venue?.name || null,
          match.effective_state_code || match.venue?.state_code || match.tournament?.state_code || null,
        ]
          .filter(Boolean)
          .join(' · '),
      }),
    ]),
    el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      'aria-label': 'Fechar resumo da partida',
      text: '✕',
      onClick: () => closeModal(),
    }),
  ]);

  const scoreboard = el('div', { className: 'card match-quick__board' }, [
    createTeamChip(match.home_team, 'Mandante'),
    el('div', { className: 'match-quick__score' }, [
      el('span', { className: 'scoreboard-score', text: `${homeScore} × ${awayScore}` }),
      hasPenalties
        ? el('span', {
            className: 'mono text-xs text-muted',
            text: `Pênaltis ${match.home_penalty_score}-${match.away_penalty_score}`,
          })
        : null,
    ]),
    createTeamChip(match.away_team, 'Visitante'),
  ]);

  const actionsRow = el('div', { className: 'match-quick__actions' }, [
    isLive && liveExternalUrl
      ? el('a', {
          href: liveExternalUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn--primary btn--sm',
          text: 'Assistir AO VIVO no canal oficial ↗',
        })
      : null,
    el('button', {
      type: 'button',
      className: isLive && liveExternalUrl ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm',
      text: 'Mandar lance desse jogo',
      onClick: () =>
        openSubmitModal({
          type: 'moment',
          matchId: match.id,
          matchLabel,
          tournamentId: match.tournament?.id || match.tournament_id || null,
          tournamentName: match.tournament?.name || null,
          stateCode: match.effective_state_code || match.tournament?.state_code || '',
        }),
    }),
    match.tournament?.slug
      ? el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Ver tabela do torneio',
          onClick: () => openTournamentStandingsDrawer(match.tournament),
        })
      : null,
    el('a', {
      href: `/matches/${match.id}`,
      className: 'btn btn--secondary btn--sm',
      dataset: { link: 'true' },
      text: 'Página da partida',
      onClick: () => closeModal(),
    }),
  ]);

  const body = el('div', { className: 'admin-modal__body form-stack', style: 'gap:1rem;' }, [
    scoreboard,
    actionsRow,
    el('div', { className: 'form-stack', style: 'gap:0.5rem;' }, [
      el('strong', { className: 'text-sm', text: 'Lances ligados à partida' }),
      momentsSlot,
    ]),
  ]);

  openModal({
    id: `match-quick-${match.id}`,
    variant: 'center',
    ariaLabel: `Resumo de ${matchLabel}`,
    sheetClassName: 'match-quick__sheet',
    content: [header, body],
  });

  // Load up to 6 linked moments asynchronously
  getMatchMoments(match.id)
    .then(({ data, meta }) => {
      if (!momentsSlot.isConnected) return;
      clearNode(momentsSlot);
      const items = Array.isArray(data) ? data.slice(0, 6) : [];
      if (items.length === 0) {
        momentsSlot.appendChild(
          el('p', {
            className: 'text-xs text-muted',
            text: 'Ainda sem lances publicados para este jogo. Mande o primeiro clicando acima!',
          }),
        );
        return;
      }

      if (meta?.source === 'tournament') {
        momentsSlot.appendChild(
          el('span', {
            className: 'text-xs text-subtle',
            text: 'Lances recentes deste campeonato:',
          }),
        );
      }

      momentsSlot.appendChild(
        el(
          'div',
          { className: 'match-quick-moments-grid' },
          items.map((mom) => {
            const thumb = safeUrl(mom.thumbnail_url);
            return el(
              'button',
              {
                type: 'button',
                className: 'card card--interactive match-quick-moment-thumb',
                onClick: () => openMomentModal(mom, { moments: items }),
              },
              [
                thumb
                  ? el('img', {
                      src: thumb,
                      alt: mom.title,
                      className: 'match-quick-moment-thumb__img',
                      loading: 'lazy',
                    })
                  : el('span', {
                      className: 'match-quick-moment-thumb__fallback text-xs text-muted',
                      text: '▶ Lance',
                    }),
                el('span', {
                  className: 'match-quick-moment-thumb__title text-xs truncate',
                  text: mom.title,
                }),
              ],
            );
          }),
        ),
      );
    })
    .catch(() => {
      if (!momentsSlot.isConnected) return;
      clearNode(momentsSlot);
      momentsSlot.appendChild(
        el('p', {
          className: 'text-xs text-muted',
          text: 'Não foi possível carregar os lances agora.',
        }),
      );
    });
}
