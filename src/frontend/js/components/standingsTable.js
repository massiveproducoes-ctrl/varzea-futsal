import { el } from '../utils/dom.js';

function normalizeStandingsGroups(input) {
  if (!Array.isArray(input) || input.length === 0) return [];

  // Already grouped shape: [{ group_name, rows: [...] }]
  if (input[0] && Array.isArray(input[0].rows)) {
    return input
      .filter((group) => Array.isArray(group.rows) && group.rows.length > 0)
      .map((group) => ({
        group_name: group.group_name || 'Classificação Geral',
        rows: [...group.rows].sort(
          (a, b) =>
            (Number(a.position) || 999) - (Number(b.position) || 999) ||
            (Number(b.points) || 0) - (Number(a.points) || 0) ||
            (Number(b.goal_diff) || 0) - (Number(a.goal_diff) || 0),
        ),
      }));
  }

  // Flat rows array
  const byGroup = new Map();
  for (const row of input) {
    const groupName = String(row?.group_name || 'Classificação Geral').trim() || 'Classificação Geral';
    if (!byGroup.has(groupName)) byGroup.set(groupName, []);
    byGroup.get(groupName).push(row);
  }

  return [...byGroup.entries()].map(([group_name, rows]) => ({
    group_name,
    rows: [...rows].sort(
      (a, b) =>
        (Number(a.position) || 999) - (Number(b.position) || 999) ||
        (Number(b.points) || 0) - (Number(a.points) || 0) ||
        (Number(b.goal_diff) || 0) - (Number(a.goal_diff) || 0),
    ),
  }));
}

export function createStandingsTable(
  standingsOrGroups,
  { emptyTitle = 'Tabela de classificação ainda não publicada', emptyDescription = 'Envie um print da classificação oficial para nossa curadoria atualizar a tabela.' } = {},
) {
  const groups = normalizeStandingsGroups(standingsOrGroups);
  if (groups.length === 0) {
    return el('div', { className: 'card empty-state', style: 'margin-bottom:1.25rem;' }, [
      el('strong', { text: emptyTitle }),
      el('p', { className: 'text-xs text-muted', text: emptyDescription }),
    ]);
  }

  const wrapper = el('div', { className: 'form-stack', style: 'gap:1rem;margin-bottom:1.5rem;' });

  for (const group of groups) {
    wrapper.appendChild(
      el('div', { className: 'card standings-card' }, [
        el('div', { className: 'standings-card__header' }, [
          el('strong', { text: group.group_name }),
          el('span', {
            className: 'mono text-xs text-subtle',
            text: `${group.rows.length} equipes`,
          }),
        ]),
        el('div', { className: 'standings-table-wrap' }, [
          el('table', { className: 'standings-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: '#' }),
                el('th', { className: 'standings-col-team', text: 'Equipe' }),
                el('th', { text: 'PTS' }),
                el('th', { text: 'J' }),
                el('th', { text: 'V' }),
                el('th', { text: 'E' }),
                el('th', { text: 'D' }),
                el('th', { text: 'GP' }),
                el('th', { text: 'GC' }),
                el('th', { text: 'SG' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              group.rows.map((r, idx) => {
                const pos = Number(r.position) || idx + 1;
                const gd =
                  r.goal_diff !== undefined && r.goal_diff !== null
                    ? Number(r.goal_diff)
                    : (Number(r.goals_for) || 0) - (Number(r.goals_against) || 0);
                return el('tr', { className: pos === 1 ? 'standings-row--leader' : '' }, [
                  el('td', { className: 'mono', text: String(pos) }),
                  el('td', { className: 'standings-col-team', text: r.team_name }),
                  el('td', { className: 'mono standings-col-pts', text: String(r.points ?? 0) }),
                  el('td', { className: 'mono', text: String(r.played ?? 0) }),
                  el('td', { className: 'mono', text: String(r.wins ?? 0) }),
                  el('td', { className: 'mono', text: String(r.draws ?? 0) }),
                  el('td', { className: 'mono', text: String(r.losses ?? 0) }),
                  el('td', { className: 'mono', text: String(r.goals_for ?? 0) }),
                  el('td', { className: 'mono', text: String(r.goals_against ?? 0) }),
                  el('td', { className: 'mono', text: gd > 0 ? `+${gd}` : String(gd) }),
                ]);
              }),
            ),
          ]),
        ]),
      ]),
    );
  }

  return wrapper;
}
