import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { createStandingsVisionService } from '../../src/services/standingsVisionService.js';
import { createTournamentService } from '../../src/services/tournamentService.js';

const TOURNAMENT_ID = '98300000-0000-4000-8000-000000000001';
const ARCHIVE_ID = '98300000-0000-4000-8000-000000000002';
const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('Public tournament archive, standings and filtered archives endpoints work without route conflicts', async () => {
  let replaceStandingsCalls = 0;

  const tournamentService = createTournamentService({
    tournamentRepository: {
      async findById(id) {
        return id === TOURNAMENT_ID
          ? { id: TOURNAMENT_ID, slug: 'copa-ouro-itaituba-2019', name: 'Copa Ouro de Itaituba' }
          : null;
      },
      async findBySlug(slug) {
        if (slug === 'archive') {
          throw new Error('BUG: /archive was captured by /:slug!');
        }
        return slug === 'copa-ouro-itaituba-2019'
          ? { id: TOURNAMENT_ID, slug, name: 'Copa Ouro de Itaituba', status: 'archived' }
          : null;
      },
      async listHistoricalArchive() {
        return [
          {
            id: TOURNAMENT_ID,
            slug: 'copa-ouro-itaituba-2019',
            name: 'Copa Ouro de Itaituba',
            season_year: 2019,
            status: 'archived',
            archives_count: 2,
          },
        ];
      },
      async findStandingsByTournamentId() {
        return [
          {
            group_name: 'Grupo A',
            position: 1,
            team_name: 'Atlético Itaituba',
            points: 9,
            played: 3,
            wins: 3,
            draws: 0,
            losses: 0,
            goals_for: 12,
            goals_against: 4,
          },
        ];
      },
      async replaceStandings() {
        replaceStandingsCalls += 1;
        return [];
      },
      async findArchivesByTournamentId(_id, { docType = null } = {}) {
        const all = [
          { id: ARCHIVE_ID, doc_type: 'scoresheet', title: 'Súmula Final 2019' },
          { id: '98300000-0000-4000-8000-000000000003', doc_type: 'photo', title: 'Ginásio Lotado 2019' },
        ];
        return docType ? all.filter((d) => d.doc_type === docType) : all;
      },
      async removeArchive(archiveId) {
        return archiveId === ARCHIVE_ID;
      },
    },
  });

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'archive-admin-token') {
        return { id: 'admin-1', email: 'admin@varzeafutsal.test', role: 'admin' };
      }
      throw AppError.unauthorized('Não autorizado.');
    },
  };

  // App without AI key -> 503
  const appNoKey = createApp({
    services: {
      adminAuthService,
      tournamentService,
      standingsVisionService: createStandingsVisionService({ envVars: {} }),
    },
  });

  // 1. GET /api/v1/tournaments/archive
  const archiveList = await request(appNoKey).get('/api/v1/tournaments/archive');
  assert.equal(archiveList.status, 200);
  assert.equal(archiveList.body.data.length, 1);
  assert.equal(archiveList.body.data[0].slug, 'copa-ouro-itaituba-2019');

  // 2. GET /api/v1/tournaments/:slug/standings
  const standingsRes = await request(appNoKey).get(
    '/api/v1/tournaments/copa-ouro-itaituba-2019/standings',
  );
  assert.equal(standingsRes.status, 200);
  assert.equal(standingsRes.body.data[0].group_name, 'Grupo A');
  assert.equal(standingsRes.body.data[0].rows[0].goal_diff, 8);

  // 3. GET /api/v1/tournaments/:slug/archives?doc_type=scoresheet
  const filteredArchives = await request(appNoKey).get(
    '/api/v1/tournaments/copa-ouro-itaituba-2019/archives?doc_type=scoresheet',
  );
  assert.equal(filteredArchives.status, 200);
  assert.equal(filteredArchives.body.data.length, 1);
  assert.equal(filteredArchives.body.data[0].doc_type, 'scoresheet');

  // 4. POST /api/v1/admin/tournaments/:id/standings/parse-image -> 401 without auth
  const unauthParse = await request(appNoKey)
    .post(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/standings/parse-image`)
    .attach('image', FAKE_PNG, { filename: 'tabela.png', contentType: 'image/png' });
  assert.equal(unauthParse.status, 401);

  // 5. POST parse-image -> 503 without key
  const noKeyParse = await request(appNoKey)
    .post(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/standings/parse-image`)
    .set('Authorization', 'Bearer archive-admin-token')
    .attach('image', FAKE_PNG, { filename: 'tabela.png', contentType: 'image/png' });
  assert.equal(noKeyParse.status, 503);

  // 6. POST parse-image -> 200 draft-only (NEVER writes to DB)
  const appWithGemini = createApp({
    services: {
      adminAuthService,
      tournamentService,
      standingsVisionService: createStandingsVisionService({
        envVars: { GEMINI_API_KEY: 'gem-key' },
        async httpClient() {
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
                            group_name: 'Grupo A',
                            rows: [
                              {
                                position: 1,
                                team_name: 'Benevides EC',
                                points: 6,
                                played: 2,
                                wins: 2,
                                draws: 0,
                                losses: 0,
                                goals_for: 9,
                                goals_against: 2,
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
      }),
    },
  });

  const okParse = await request(appWithGemini)
    .post(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/standings/parse-image`)
    .set('Authorization', 'Bearer archive-admin-token')
    .attach('image', FAKE_PNG, { filename: 'tabela.png', contentType: 'image/png' });
  assert.equal(okParse.status, 200);
  assert.equal(okParse.body.data.provider, 'gemini');
  assert.equal(okParse.body.data.rows[0].goal_diff, 7);
  assert.equal(replaceStandingsCalls, 0);

  // 7. DELETE /api/v1/admin/tournaments/:id/archives/:archiveId
  const delUnauth = await request(appNoKey).delete(
    `/api/v1/admin/tournaments/${TOURNAMENT_ID}/archives/${ARCHIVE_ID}`,
  );
  assert.equal(delUnauth.status, 401);

  const delOk = await request(appNoKey)
    .delete(`/api/v1/admin/tournaments/${TOURNAMENT_ID}/archives/${ARCHIVE_ID}`)
    .set('Authorization', 'Bearer archive-admin-token');
  assert.equal(delOk.status, 204);
});
