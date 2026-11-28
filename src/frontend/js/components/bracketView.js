import { el } from '../utils/dom.js';
import { getMatchStageLabel } from '../utils/formatters.js';
import { createMatchCard } from './matchCard.js';

export function createBracketView(stages = [], { currentMatchId = null } = {}) {
  if (!Array.isArray(stages) || stages.length === 0) {
    return el('div', { className: 'card empty-state' }, [
      el('p', {
        className: 'text-sm text-muted',
        text: 'Chaveamento das fases finais ainda não publicado para este torneio.',
      }),
    ]);
  }

  const grid = el('div', { className: 'bracket-grid' });

  for (const stageBlock of stages) {
    const column = el('div', { className: 'bracket-stage' }, [
      el('h4', {
        className: 'bracket-stage__title',
        text: getMatchStageLabel(stageBlock.stage),
      }),
      ...(stageBlock.matches || []).map((match) =>
        createMatchCard(match, {
          fullWidth: true,
          highlightCurrent: Boolean(currentMatchId && match.id === currentMatchId),
        }),
      ),
    ]);
    grid.appendChild(column);
  }

  return grid;
}
