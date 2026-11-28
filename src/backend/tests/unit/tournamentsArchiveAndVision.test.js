import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import {
  createStandingsVisionService,
  normalizeParsedStandingsRows,
} from '../../src/services/standingsVisionService.js';
import { createTournamentService } from '../../src/services/tournamentService.js';

const TOURNAMENT_ID = '96000000-0000-4000-8000-000000000001';
const ARCHIVE_ID = '96000000-0000-4000-8000-000000000099';

test('normalizeParsedStandingsRows computes goal_diff and sanitizes AI vision output', () => {
  const rows = normalizeParsedStandingsRows([
    { team: 'Remo Várzea', pts: 12, j: 4, v: 4, e: 0, d: 0, gp: 15, gc: 5 },
    { group: 'Grupo B', pos: 2, team_name: 'União Benevides', points: 7, played: 4, wins: 2, draws: 1, losses: 1, goals_for: 8, goals_against: 9 },
  ]);

  assert.equal(rows.length, 2);
  assert.equal(rows[0].group_name, 'Classificação Geral');
  assert.equal(rows[0].goal_diff, 10);
  assert.equal(rows[1].group_name, 'Grupo B');
  assert.equal(rows[1].goal_diff, -1);
});

test('standingsVisionService gracefully falls back when no AI key is configured and parses Gemini Vision JSON when set', async () => {
  const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const noKeyService = createStandingsVisionService({ getEnv: () => ({}) });
  const fallbackRes = await noKeyService.parseStandingsFromImage({
    buffer: fakePng,
    contentType: 'image/png',
  });
  assert.equal(fallbackRes.parsed, false);
  assert.equal(fallbackRes.provider, 'none');
  assert.deepEqual(fallbackRes.rows, []);

  const geminiService = createStandingsVisionService({
    getEnv: () => ({ GEMINI_API_KEY: 'test-gemini-key' }),
    async fetchFn(url) {
      assert.match(url, /generativelanguage\.googleapis\.com/);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        rows: [
                          {
                            group_name: 'Grupo A',
                            position: 1,
                            team_name: 'Série A Benevides FC',
                            points: 9,
                            played: 3,
                            wins: 3,
                            draws: 0,
                            losses: 0,
                            goals_for: 14,
                            goals_against: 4,
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    },
  });

  const parsedRes = await geminiService.parseStandingsFromImage({
    buffer: fakePng,
    contentType: 'image/png',
  });
  assert.equal(parsedRes.parsed, true);
  assert.equal(parsedRes.provider, 'gemini');
  assert.equal(parsedRes.rows.length, 1);
  assert.equal(parsedRes.rows[0].team_name, 'Série A Benevides FC');
  assert.equal(parsedRes.rows[0].goal_diff, 10);
});

test('Admin tournament standings, archives and parse-standings-image endpoints require auth and persist cleanly', async () => {
  let savedStandings = [];
  const archivesStore = [];

  const tournamentService = createTournamentService({
    tournamentRepository: {
      async findById(id) {
        if (id !== TOURNAMENT_ID) return null;
        return { id: TOURNAMENT_ID, name: 'Copa Ouro de Itaituba', edition: '2019', status: 'archived' };
      },
      async findStandingsByTournamentId() {
        return savedStandings;
      },
      async replaceStandings(_id, rows) {
        savedStandings = rows.map((r, i) => ({
          id: `st-${i + 1}`,
          ...r,
          goal_diff: (r.goals_for || 0) - (r.goals_against || 0),
        }));
        return savedStandings;
      },
      async findArchivesByTournamentId() {
        return archivesStore;
      },
      async createArchive(_id, payload) {
        const doc = { id: ARCHIVE_ID, ...payload };
        archivesStore.push(doc);
        return doc;
      },
      async removeArchive(id) {
        return id === ARCHIVE_ID;
      },
    },
  });

  const app = createApp({
    services: {
      adminAuthService: {
        async verifyAdminToken(token) {
          if (token === 'admin-tour-token') {
            return { id: 'admin-1', email: 'admin@varzeafutsal.test', role: 'admin' };
          }
          throw AppError.unauthorized('Não autorizado.');
        },
      },
      tournamentService,
      standingsVisionService: createStandingsVisionService({ getEnv: () => ({}) }),
    },
  });

  // Unauthenticated blocked
  const unauth = await request(app)
    .put(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/standings`)
    .send({ rows: [] });
  assert.equal(unauth.status, 401);

  // Save standings
  const putRes = await request(app)
    .put(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/standings`)
    .set('Authorization', 'Bearer admin-tour-token')
    .send({
      rows: [
        {
          group_name: 'Grupo A',
          position: 1,
          team_name: 'Atlético Itaituba',
          points: 10,
          played: 4,
          wins: 3,
          draws: 1,
          losses: 0,
          goals_for: 12,
          goals_against: 5,
        },
      ],
    });
  assert.equal(putRes.status, 200);
  assert.equal(putRes.body.data.length, 1);
  assert.equal(putRes.body.data[0].goal_diff, 7);

  // Create archive document
  const archiveRes = await request(app)
    .post(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/archives`)
    .set('Authorization', 'Bearer admin-tour-token')
    .send({
      doc_type: 'scoresheet',
      title: 'Súmula Original — Final Copa Ouro Itaituba 2019',
      source_credit: 'Acervo Presidência do Torneio',
      recorded_year: 2019,
      notes: 'Vitória por 4x2 no ginásio lotado.',
    });
  assert.equal(archiveRes.status, 201);
  assert.equal(archiveRes.body.data.doc_type, 'scoresheet');

  // Parse standings image (graceful fallback without API key)
  const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parseRes = await request(app)
    .post(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/parse-standings-image`)
    .set('Authorization', 'Bearer admin-tour-token')
    .attach('image', pngBuffer, { filename: 'tabela.png', contentType: 'image/png' });
  assert.equal(parseRes.status, 200);
  assert.equal(parseRes.body.data.parsed, false);
  assert.equal(parseRes.body.data.provider, 'none');

  // Delete archive
  const delRes = await request(app)
    .delete(`/api/v1/admin/tournaments/archives/${ARCHIVE_ID}`)
    .set('Authorization', 'Bearer admin-tour-token');
  assert.equal(delRes.status, 204);
});
