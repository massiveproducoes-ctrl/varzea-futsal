import { el, safeUrl } from '../utils/dom.js';
import {
  formatDateTime,
  getInitials,
  getMatchStageLabel,
  getMatchStatusLabel,
} from '../utils/formatters.js';
import { openMatchQuickModal } from './matchQuickModal.js';

function createTeamBadge(team) {
  const badgeSrc = safeUrl(team?.badge_url);
  if (badgeSrc) {
    return el('img', {
      src: badgeSrc,
      alt: team?.name || 'Equipe',
      className: 'team-badge',
      loading: 'lazy',
    });
  }
  return el('span', {
    className: 'team-badge',
    text: (team?.short_name || getInitials(team?.name)).slice(0, 3),
  });
}

function createStatusPill(status) {
  if (status === 'live') {
    return el('span', { className: 'badge badge--live', text: 'AO VIVO' });
  }
  return el('span', {
    className: 'badge',
    text: getMatchStatusLabel(status),
  });
}

export function createMatchCard(
  match,
  { fullWidth = false, highlightCurrent = false } = {},
) {
  const stateCode =
    match.effective_state_code ||
    match.venue?.state_code ||
    match.tournament?.state_code ||
    match.fallback_state_code ||
    '';

  const contextLabel = match.tournament
    ? `${match.tournament.name} · ${getMatchStageLabel(match.stage)}`
    : getMatchStageLabel(match.stage);

  const hasPenalties =
    match.home_penalty_score !== null &&
    match.home_penalty_score !== undefined &&
    match.away_penalty_score !== null &&
    match.away_penalty_score !== undefined;

  const homeScoreDisplay =
    match.home_score !== null && match.home_score !== undefined
      ? String(match.home_score)
      : '—';
  const awayScoreDisplay =
    match.away_score !== null && match.away_score !== undefined
      ? String(match.away_score)
      : '—';

  const cardClasses = [
    'card',
    'card--interactive',
    'match-card',
    fullWidth ? 'match-card--full' : '',
    highlightCurrent ? 'bracket-match--current' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return el(
    'a',
    {
      href: `/matches/${match.id}`,
      className: cardClasses,
      dataset: { link: 'true' },
      onClick: (event) => {
        if (
          event.button === 0 &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          event.stopPropagation();
          openMatchQuickModal(match);
        }
      },
    },
    [
      el('div', { className: 'match-card__meta' }, [
        el('span', { className: 'truncate', text: contextLabel }),
        createStatusPill(match.status),
      ]),
      el('div', { className: 'match-card__row' }, [
        el('div', { className: 'match-card__team' }, [
          createTeamBadge(match.home_team),
          el('span', {
            className: 'truncate',
            text: match.home_team?.name || 'Mandante',
          }),
        ]),
        el('span', { className: 'score-value', text: homeScoreDisplay }),
      ]),
      el('div', { className: 'match-card__row' }, [
        el('div', { className: 'match-card__team' }, [
          createTeamBadge(match.away_team),
          el('span', {
            className: 'truncate',
            text: match.away_team?.name || 'Visitante',
          }),
        ]),
        el('span', { className: 'score-value', text: awayScoreDisplay }),
      ]),
      el('div', { className: 'match-card__footer' }, [
        el('span', {
          className: 'mono',
          text: hasPenalties
            ? `Pên. ${match.home_penalty_score}-${match.away_penalty_score}`
            : formatDateTime(match.kickoff_at),
        }),
        stateCode ? el('span', { className: 'mono', text: stateCode }) : null,
      ]),
    ],
  );
}
