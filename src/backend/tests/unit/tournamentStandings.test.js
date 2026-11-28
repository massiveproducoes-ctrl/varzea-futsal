import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTournamentService,
  groupStandingsRows,
} from '../../src/services/tournamentService.js';
import {
  archiveCreateSchema,
  standingsPayloadSchema,
} from '../../src/validators/tournamentValidators.js';

const TOURNAMENT_ID = '98200000-0000-4000-8000-000000000001';

test('replaceTournamentStandings always recomputes goal_diff server-side ignoring client goal_diff', async () => {
  let receivedRows = null;

  const service = createTournamentService({
    tournamentRepository: {
      async findById(id) {
        return id === TOURNAMENT_ID ? { id: TOURNAMENT_ID, name: 'Série A Benevides' } : null;
      },
      async replaceStandings(_id, rows) {
        receivedRows = rows;
        return rows;
      },
    },
  });

  const saved = await service.replaceTournamentStandings(TOURNAMENT_ID, [
    {
      group_name: 'Grupo A',
      position: 1,
      team_name: 'Atlético Benevides',
      points: 9,
      played: 3,
      wins: 3,
      draws: 0,
      losses: 0,
      goals_for: 14,
      goals_against: 6,
      goal_diff: 999, // Forged by client — must be overwritten to 8
    },
  ]);

  assert.equal(receivedRows[0].goal_diff, 8);
  assert.equal(saved[0].goal_diff, 8);
});

test('groupStandingsRows groups by group_name and sorts by position ASC, points DESC, goal_diff DESC', () => {
  const grouped = groupStandingsRows([
    { group_name: 'Grupo B', position: 2, team_name: 'Time B2', points: 4, goals_for: 5, goals_against: 5 },
    { group_name: 'Grupo A', position: 1, team_name: 'Time A1', points: 10, goals_for: 12, goals_against: 4 },
    { group_name: 'Grupo B', position: 1, team_name: 'Time B1', points: 9, goals_for: 11, goals_against: 3 },
    { group_name: 'Grupo A', position: 1, team_name: 'Time A1-Bis', points: 10, goals_for: 15, goals_against: 2 },
  ]);

  assert.equal(grouped.length, 2);
  const groupA = grouped.find((g) => g.group_name === 'Grupo A');
  const groupB = grouped.find((g) => g.group_name === 'Grupo B');

  assert.equal(groupA.rows[0].team_name, 'Time A1-Bis');
  assert.equal(groupA.rows[0].goal_diff, 13);
  assert.equal(groupB.rows[0].team_name, 'Time B1');
  assert.equal(groupB.rows[1].team_name, 'Time B2');
});

test('standingsPayloadSchema and archiveCreateSchema reject malformed stats and non-HTTPS URLs', () => {
  const badStandings = standingsPayloadSchema.safeParse({
    rows: [{ team_name: 'Time X', played: -2, goals_for: 5, goals_against: 3 }],
  });
  assert.equal(badStandings.success, false);

  const badHttpUrl = archiveCreateSchema.safeParse({
    doc_type: 'scoresheet',
    title: 'Súmula Histórica',
    media_url: 'http://insecure.example.com/sumula.png',
  });
  assert.equal(badHttpUrl.success, false);

  const badJsUrl = archiveCreateSchema.safeParse({
    doc_type: 'scoresheet',
    title: 'Súmula XSS',
    media_url: 'javascript:alert(1)',
  });
  assert.equal(badJsUrl.success, false);

  const badYear = archiveCreateSchema.safeParse({
    doc_type: 'photo',
    title: 'Foto antiga',
    recorded_year: 1850,
  });
  assert.equal(badYear.success, false);

  const validArchive = archiveCreateSchema.safeParse({
    doc_type: 'scoresheet',
    title: 'Súmula Final Copa Ouro 2019',
    media_url: 'https://cdn.example.com/sumula-2019.pdf',
    recorded_year: 2019,
  });
  assert.equal(validArchive.success, true);
});
