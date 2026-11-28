import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatDateTime,
  getInitials,
  getMatchStageLabel,
  getMatchStatusLabel,
} from '../utils/formatters.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createBracketView } from '../components/bracketView.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

function createTeamColumn(team, isWinner) {
  const badgeSrc = safeUrl(team?.badge_url);
  const badge = badgeSrc
    ? el('img', { src: badgeSrc, alt: team?.name || 'Equipe', className: 'avatar', loading: 'lazy' })
    : el('span', { className: 'avatar', text: (team?.short_name || getInitials(team?.name)).slice(0, 3) });

  return el(
    'div',
    { style: 'display:flex;flex-direction:column;align-items:center;gap:0.45rem;' },
    [
      badge,
      el('span', {
        style: `font-size:0.9375rem;font-weight:${isWinner ? '700' : '500'};`,
        text: team?.name || 'Equipe',
      }),
      team?.city && team?.state_code
        ? el('span', { className: 'mono text-xs text-subtle', text: `${team.city}/${team.state_code}` })
        : null,
    ],
  );
}

function renderVideosTab(moments) {
  if (!moments || moments.length === 0) {
    return createEmptyState({
      title: 'Nenhum vídeo desta partida ainda',
      description: 'Tem um gol, defesa, drible ou narração deste jogo? Envie o link 9:16 com prova!',
      ctaLabel: 'Enviar lance da partida',
      ctaHref: '/submit',
    });
  }

  return el(
    'div',
    { className: 'moments-grid' },
    moments.map((mom) =>
      createMomentCard(mom, { onSelect: (selected) => openMomentModal(selected) }),
    ),
  );
}

function renderSummaryTab(match) {
  const summary = match.summary || {};
  const events = Array.isArray(summary.events) ? summary.events : [];
  const blocks = [];

  if (summary.notes) {
    blocks.push(
      el('div', { className: 'card', style: 'padding:1rem;' }, [
        el('span', { className: 'text-xs text-subtle', text: 'Notas da Partida' }),
        el('p', { className: 'text-sm', style: 'margin-top:0.4rem;', text: summary.notes }),
      ]),
    );
  }

  if (events.length > 0) {
    blocks.push(
      el('div', { className: 'card' }, [
        el('div', { style: 'padding:0.75rem 1rem;border-bottom:1px solid #242429;' }, [
          el('span', { className: 'text-xs text-subtle', text: 'Eventos Principais' }),
        ]),
        ...events.map((ev) => {
          const teamName =
            ev.team === 'home'
              ? match.home_team?.short_name || match.home_team?.name || 'Mandante'
              : ev.team === 'away'
                ? match.away_team?.short_name || match.away_team?.name || 'Visitante'
                : '';

          return el('div', { className: 'summary-event-row' }, [
            el('div', { style: 'display:flex;align-items:center;gap:0.6rem;' }, [
              ev.minute
                ? el('span', { className: 'mono text-xs badge', text: `${ev.minute}'` })
                : null,
              el('span', {
                style: 'font-weight:600;',
                text: ev.player || ev.note || 'Evento',
              }),
            ]),
            el('span', {
              className: 'mono text-xs text-muted',
              text: [ev.type === 'goal' ? 'Gol' : ev.type, teamName].filter(Boolean).join(' · '),
            }),
          ]);
        }),
      ]),
    );
  }

  if (summary.broadcaster) {
    blocks.push(
      el('div', { className: 'card', style: 'padding:1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;' }, [
        el('div', {}, [
          el('span', { className: 'text-xs text-subtle', text: 'Crédito de Transmissão / Registro' }),
          el('p', { style: 'font-weight:600;margin-top:0.2rem;', text: summary.broadcaster.name }),
        ]),
        el('a', {
          href: `/creators/${summary.broadcaster.slug}`,
          className: 'btn btn--secondary btn--sm',
          dataset: { link: 'true' },
          text: 'Ver canal',
        }),
      ]),
    );
  }

  if (blocks.length === 0) {
    return createEmptyState({
      title: 'Resumo ainda não detalhado',
      description: 'Envie os gols, autores ou observações desta partida com link ou print de prova.',
      ctaLabel: 'Enviar detalhes da partida',
      ctaHref: '/submit',
    });
  }

  return el('div', { className: 'form-stack' }, blocks);
}

export async function renderMatchDetailPage({ container, params }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  pageWrap.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:190px;' }),
      el('div', { className: 'skeleton', style: 'min-height:220px;' }),
    ]),
  );

  try {
    const { data: match } = await api.get(`/matches/${encodeURIComponent(params.id)}`);
    clearNode(pageWrap);

    const homeName = match.home_team?.name || 'Mandante';
    const awayName = match.away_team?.name || 'Visitante';
    document.title = `${homeName} x ${awayName} · ${PORTAL_NAME}`;

    const hasRegulationScore =
      match.home_score !== null &&
      match.home_score !== undefined &&
      match.away_score !== null &&
      match.away_score !== undefined;

    const hasPenalties =
      match.home_penalty_score !== null &&
      match.home_penalty_score !== undefined &&
      match.away_penalty_score !== null &&
      match.away_penalty_score !== undefined;

    const stateCode =
      match.effective_state_code ||
      match.venue?.state_code ||
      match.tournament?.state_code ||
      match.fallback_state_code ||
      '';

    // Scoreboard Hero
    pageWrap.appendChild(
      el('section', { className: 'card scoreboard-hero' }, [
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
          match.tournament
            ? el('a', {
                href: `/tournaments/${match.tournament.slug}`,
                className: 'section-link',
                dataset: { link: 'true' },
                text: `← ${match.tournament.name}`,
              })
            : el('a', {
                href: '/',
                className: 'section-link',
                dataset: { link: 'true' },
                text: '← Início',
              }),
          el('div', { style: 'display:flex;align-items:center;gap:0.4rem;' }, [
            el('span', { className: 'badge', text: getMatchStageLabel(match.stage) }),
            match.status === 'live'
              ? el('span', { className: 'badge badge--live', text: 'AO VIVO' })
              : el('span', { className: 'badge', text: getMatchStatusLabel(match.status) }),
          ]),
        ]),

        el('div', { className: 'scoreboard-teams' }, [
          createTeamColumn(
            match.home_team,
            Boolean(match.winner_team_id && match.winner_team_id === match.home_team_id),
          ),
          el('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:0.25rem;' }, [
            el('span', {
              className: 'scoreboard-score',
              text: hasRegulationScore ? `${match.home_score} - ${match.away_score}` : 'x',
            }),
            hasPenalties
              ? el('span', {
                  className: 'mono text-xs text-muted',
                  text: `Pên. ${match.home_penalty_score} - ${match.away_penalty_score}`,
                })
              : null,
            match.tiebreaker_note
              ? el('span', {
                  className: 'text-xs text-muted',
                  style: 'max-width:180px;',
                  text: match.tiebreaker_note,
                })
              : null,
          ]),
          createTeamColumn(
            match.away_team,
            Boolean(match.winner_team_id && match.winner_team_id === match.away_team_id),
          ),
        ]),

        el(
          'div',
          {
            style:
              'display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:0.65rem;padding-top:0.75rem;border-top:1px solid #242429;',
          },
          [
            el('span', { className: 'mono text-xs text-muted', text: formatDateTime(match.kickoff_at) }),
            match.venue
              ? el('a', {
                  href: `/venues/${match.venue.slug}`,
                  className: 'badge',
                  dataset: { link: 'true' },
                  text: `${match.venue.name} · ${match.venue.city}/${match.venue.state_code}`,
                })
              : stateCode
                ? el('span', { className: 'mono badge', text: stateCode })
                : null,
            match.broadcaster
              ? el('a', {
                  href: `/creators/${match.broadcaster.slug}`,
                  className: 'badge',
                  dataset: { link: 'true' },
                  text: `Transmissão: ${match.broadcaster.name}`,
                })
              : null,
          ],
        ),
      ]),
    );

    // CB09 & CA05: Show Chaveamento tab ONLY for knockout matches with bracket
    const showBracketTab = Boolean(match.is_knockout && match.bracket);
    const tabs = [
      { id: 'videos', label: `Vídeos (${(match.moments || []).length})` },
      { id: 'summary', label: 'Resumo' },
    ];
    if (showBracketTab) {
      tabs.push({ id: 'bracket', label: 'Chaveamento' });
    }

    let activeTab = 'videos';
    const tabsBar = el('div', { className: 'tabs', role: 'tablist' });
    const tabPanel = el('div', { role: 'tabpanel' });

    function renderActiveTab() {
      clearNode(tabsBar);
      for (const tab of tabs) {
        const isCurrent = tab.id === activeTab;
        tabsBar.appendChild(
          el('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': String(isCurrent),
            className: `tab ${isCurrent ? 'tab--active' : ''}`.trim(),
            text: tab.label,
            onClick: () => {
              activeTab = tab.id;
              renderActiveTab();
            },
          }),
        );
      }

      clearNode(tabPanel);
      if (activeTab === 'videos') {
        tabPanel.appendChild(renderVideosTab(match.moments || []));
      } else if (activeTab === 'summary') {
        tabPanel.appendChild(renderSummaryTab(match));
      } else if (activeTab === 'bracket' && showBracketTab) {
        tabPanel.appendChild(
          createBracketView(match.bracket.stages || [], {
            currentMatchId: match.id,
          }),
        );
      }
    }

    pageWrap.appendChild(tabsBar);
    pageWrap.appendChild(tabPanel);
    renderActiveTab();
  } catch (error) {
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar partida.', 'error');
    pageWrap.appendChild(
      createEmptyState({
        title: error.status === 404 ? 'Partida não encontrada' : 'Erro ao carregar partida',
        description: error.message || 'Não foi possível carregar os dados desta partida.',
        ctaLabel: 'Voltar para o Início',
        ctaHref: '/',
      }),
    );
  }
}
