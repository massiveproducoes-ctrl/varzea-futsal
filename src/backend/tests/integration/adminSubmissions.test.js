import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { createSubmissionService } from '../../src/services/submissionService.js';

const SUB_ID_1 = '90000000-0000-4000-8000-000000000001';
const SUB_ID_2 = '90000000-0000-4000-8000-000000000002';
const MATCH_ID = '70000000-0000-4000-8000-000000000005';

function buildAdminSubmissionSetup() {
  const store = new Map([
    [
      SUB_ID_1,
      {
        id: SUB_ID_1,
        submission_type: 'moment',
        payload: {
          title: 'Golaço de cobertura',
          category: 'goals',
          external_url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
          thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          duration_seconds: 25,
          creator_id: '20000000-0000-4000-8000-000000000001',
        },
        proof_url: null,
        proof_image_path: 'proofs/2026/11/print-01.png',
        data_origin: 'community_submission',
        contributor_name: 'Lucas PA',
        contributor_contact: 'lucas@example.com',
        status: 'pending',
        rejection_reason: null,
        reviewer_notes: null,
        reviewed_by: null,
        reviewed_at: null,
        published_entity_type: null,
        published_entity_id: null,
        created_at: '2026-11-28T10:00:00.000Z',
        updated_at: '2026-11-28T10:00:00.000Z',
      },
    ],
    [
      SUB_ID_2,
      {
        id: SUB_ID_2,
        submission_type: 'match_result',
        payload: { home_score: 3, away_score: 1, status: 'finished' },
        proof_url: 'https://www.instagram.com/p/C0Prova02/',
        proof_image_path: null,
        data_origin: 'automated_scraper',
        contributor_name: null,
        contributor_contact: null,
        status: 'pending',
        rejection_reason: null,
        reviewer_notes: null,
        reviewed_by: null,
        reviewed_at: null,
        published_entity_type: null,
        published_entity_id: null,
        created_at: '2026-11-28T11:00:00.000Z',
        updated_at: '2026-11-28T11:00:00.000Z',
      },
    ],
  ]);

  const publishedMoments = [];
  const updatedMatches = [];
  let lastFilterQuery = null;

  const submissionService = createSubmissionService({
    submissionRepository: {
      async findMany(filters) {
        lastFilterQuery = filters;
        let items = [...store.values()];
        if (filters.status) items = items.filter((i) => i.status === filters.status);
        if (filters.submissionType) {
          items = items.filter((i) => i.submission_type === filters.submissionType);
        }
        if (filters.dataOrigin) {
          items = items.filter((i) => i.data_origin === filters.dataOrigin);
        }
        return { items, total: items.length };
      },
      async findById(id) {
        return store.get(id) || null;
      },
      async update(id, patch) {
        const current = store.get(id);
        if (!current) return null;
        const updated = { ...current, ...patch, updated_at: new Date().toISOString() };
        store.set(id, updated);
        return updated;
      },
    },
    storageRepository: {
      async createProofSignedUrl(objectPath, expiresIn) {
        return {
          signedUrl: `https://signed.supabase.local/submission-proofs/${objectPath}?exp=${expiresIn}`,
          expiresIn,
        };
      },
    },
    momentRepository: {
      async create(payload) {
        const created = { id: '80000000-0000-4000-8000-000000000099', ...payload };
        publishedMoments.push(created);
        return created;
      },
    },
    matchRepository: {
      async update(id, payload) {
        const updated = { id, ...payload };
        updatedMatches.push(updated);
        return updated;
      },
    },
    previewService: {
      async generateMomentPreview() {
        return null;
      },
    },
  });

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'admin-jwt') {
        return { id: 'admin-uuid-1', email: 'admin@varzeafutsal.com', role: 'admin' };
      }
      throw AppError.unauthorized('Token inválido.');
    },
  };

  const app = createApp({
    services: { submissionService, adminAuthService },
  });

  return { app, store, publishedMoments, updatedMatches, getLastFilterQuery: () => lastFilterQuery };
}

test('GET /api/v1/admin/submissions requires admin auth and filters/returns data_origin (RF11, CA12)', async () => {
  const { app, getLastFilterQuery } = buildAdminSubmissionSetup();

  assert.equal((await request(app).get('/api/v1/admin/submissions')).status, 401);

  const res = await request(app)
    .get('/api/v1/admin/submissions?status=pending&submissionType=moment&dataOrigin=community_submission')
    .set('Authorization', 'Bearer admin-jwt');

  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].data_origin, 'community_submission');
  assert.equal(res.body.data[0].has_proof_image, true);
  assert.equal(getLastFilterQuery().dataOrigin, 'community_submission');

  const scraperRes = await request(app)
    .get('/api/v1/admin/submissions?dataOrigin=automated_scraper')
    .set('Authorization', 'Bearer admin-jwt');
  assert.equal(scraperRes.status, 200);
  assert.equal(scraperRes.body.data.length, 1);
  assert.equal(scraperRes.body.data[0].data_origin, 'automated_scraper');
});

test('GET /api/v1/admin/submissions/:id returns private contact, data_origin and 300s Signed URL (D06, CA12)', async () => {
  const { app } = buildAdminSubmissionSetup();

  const res = await request(app)
    .get(`/api/v1/admin/submissions/${SUB_ID_1}`)
    .set('Authorization', 'Bearer admin-jwt');

  assert.equal(res.status, 200);
  assert.equal(res.body.data.data_origin, 'community_submission');
  assert.equal(res.body.data.contributor_contact, 'lucas@example.com');
  assert.equal(res.body.data.proof_image_signed_url_expires_in, 300);
  assert.match(res.body.data.proof_image_signed_url, /submission-proofs\/proofs\/2026\/11\/print-01\.png/);
});

test('PATCH /api/v1/admin/submissions/:id normalizes pending payload and protects mandatory proof (RN02)', async () => {
  const { app } = buildAdminSubmissionSetup();

  const ok = await request(app)
    .patch(`/api/v1/admin/submissions/${SUB_ID_1}`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ reviewer_notes: 'Link validado com transmissão oficial.' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.reviewer_notes, 'Link validado com transmissão oficial.');

  // Attempting to remove the sole proof_url on SUB_ID_2 (which has no image) must return 422
  const removeSoleProof = await request(app)
    .patch(`/api/v1/admin/submissions/${SUB_ID_2}`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ proof_url: null });
  assert.equal(removeSoleProof.status, 422);
});

test('POST /api/v1/admin/submissions/:id/approve publishes entity with embed_url and blocks double review (CA09)', async () => {
  const { app, publishedMoments, updatedMatches } = buildAdminSubmissionSetup();

  const approveMoment = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_1}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ normalized_payload: { title: 'Golaço de cobertura normalizado' } });

  assert.equal(approveMoment.status, 200);
  assert.equal(approveMoment.body.data.submission.status, 'approved');
  assert.equal(approveMoment.body.data.published_entity.type, 'moment');
  assert.equal(publishedMoments.length, 1);
  assert.equal(publishedMoments[0].title, 'Golaço de cobertura normalizado');
  assert.equal(publishedMoments[0].platform, 'youtube_shorts');
  assert.equal(publishedMoments[0].embed_url, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  assert.equal(publishedMoments[0].data_origin, 'community_submission');

  // Double approval returns 409 Conflict
  const doubleApprove = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_1}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({});
  assert.equal(doubleApprove.status, 409);

  // Approve updating existing match via target_entity_id
  const approveMatchUpdate = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_2}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ target_entity_id: MATCH_ID });
  assert.equal(approveMatchUpdate.status, 200);
  assert.equal(updatedMatches.length, 1);
  assert.equal(updatedMatches[0].id, MATCH_ID);
  assert.equal(updatedMatches[0].data_origin, 'automated_scraper');
});

test('POST /api/v1/admin/submissions/:id/reject requires one of the 5 standardized reasons (CB02)', async () => {
  const { app } = buildAdminSubmissionSetup();

  const missingReason = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_2}/reject`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ reviewer_notes: 'Sem motivo padronizado' });
  assert.equal(missingReason.status, 422);

  const invalidReason = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_2}/reject`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ rejection_reason: 'motivo_inventado' });
  assert.equal(invalidReason.status, 422);

  const okReject = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_2}/reject`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({
      rejection_reason: 'duplicate_submission',
      reviewer_notes: 'Resultado já lançado anteriormente.',
    });
  assert.equal(okReject.status, 200);
  assert.equal(okReject.body.data.status, 'rejected');
  assert.equal(okReject.body.data.rejection_reason, 'duplicate_submission');

  const doubleReject = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID_2}/reject`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ rejection_reason: 'duplicate_submission' });
  assert.equal(doubleReject.status, 409);
});

// ---------------------------------------------------------------------------
// Regression: approving a new video (moment) WITHOUT a tournament must succeed
// ---------------------------------------------------------------------------
const SUB_VIDEO_NO_TOURNAMENT = '90000000-0000-4000-8000-0000000000a1';
const TOURNAMENT_ID = '60000000-0000-4000-8000-000000000001';
const MOMENTS_COLUMNS = new Set([
  'title', 'category', 'external_url', 'embed_url', 'platform', 'thumbnail_url',
  'duration_seconds', 'creator_id', 'creator_name', 'tournament_id', 'match_id',
  'player_id', 'state_code', 'is_featured', 'is_available', 'published_at',
  'data_origin', 'context', 'preview_url', 'content_type', 'card_size', 'is_live',
  'social_caption', 'source_url_canonical',
]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildVideoApprovalSetup(payloadOverrides = {}) {
  const store = new Map([
    [
      SUB_VIDEO_NO_TOURNAMENT,
      {
        id: SUB_VIDEO_NO_TOURNAMENT,
        submission_type: 'moment',
        payload: {
          title: 'Lance novo da Série A de Benevides',
          category: 'goals',
          external_url: 'https://www.instagram.com/reel/C0NovoLance1/',
          content_type: 'reel',
          card_size: '9:16',
          is_live: false,
          // Contributor-context fields that are NOT columns of public.moments
          tournament_name: 'Série A de Benevides',
          match_label: 'Time A x Time B',
          city: 'Benevides',
          type: 'moment',
          entity_type: 'moment',
          ...payloadOverrides,
        },
        proof_url: 'https://www.instagram.com/reel/C0NovoLance1/',
        proof_image_path: null,
        data_origin: 'community_submission',
        status: 'pending',
        created_at: '2026-11-28T12:00:00.000Z',
      },
    ],
  ]);
  const published = [];
  const tournamentCalls = [];

  const strictSupabaseLikeRepo = {
    async create(payload) {
      // Mimic PostgREST: unknown columns and non-UUID FK values are rejected
      for (const key of Object.keys(payload)) {
        if (!MOMENTS_COLUMNS.has(key)) {
          throw AppError.badRequest(`Could not find the '${key}' column of 'moments'`);
        }
      }
      for (const fk of ['tournament_id', 'match_id', 'player_id', 'creator_id']) {
        if (payload[fk] !== undefined && payload[fk] !== null && !UUID_RE.test(payload[fk])) {
          throw AppError.badRequest(`invalid input syntax for type uuid: "${payload[fk]}"`);
        }
      }
      const created = { id: '80000000-0000-4000-8000-0000000000a1', ...payload };
      published.push(created);
      return created;
    },
  };

  const tournamentGuard = new Proxy(
    {},
    {
      get(_t, prop) {
        return async () => {
          tournamentCalls.push(String(prop));
          throw new Error('tournament flow must not run when approving a video');
        };
      },
    },
  );

  const submissionService = createSubmissionService({
    submissionRepository: {
      async findById(id) {
        return store.get(id) || null;
      },
      async update(id, patch) {
        const updated = { ...store.get(id), ...patch };
        store.set(id, updated);
        return updated;
      },
    },
    momentRepository: strictSupabaseLikeRepo,
    tournamentRepository: tournamentGuard,
    previewService: {
      async generateMomentPreview() {
        return null;
      },
    },
  });

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'admin-jwt') return { id: 'admin-uuid-1', role: 'admin' };
      throw AppError.unauthorized('Token inválido.');
    },
  };

  const app = createApp({ services: { submissionService, adminAuthService } });
  return { app, store, published, tournamentCalls };
}

test('POST /admin/submissions/:id/approve publishes a new video with empty tournament_id ("" -> null) and never touches the tournament flow', async () => {
  const { app, store, published, tournamentCalls } = buildVideoApprovalSetup({ tournament_id: '' });

  const res = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_VIDEO_NO_TOURNAMENT}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ normalized_payload: { title: 'Lance novo da Série A de Benevides', tournament_id: '' } });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(published.length, 1);
  assert.equal(published[0].tournament_id, null);
  for (const extra of ['tournament_name', 'match_label', 'city', 'type', 'entity_type']) {
    assert.equal(extra in published[0], false, `${extra} must not be sent to moments`);
  }
  assert.deepEqual(tournamentCalls, []);

  const sub = store.get(SUB_VIDEO_NO_TOURNAMENT);
  assert.equal(sub.status, 'approved');
  assert.equal(sub.submission_type, 'moment');
  assert.equal(sub.published_entity_type, 'moment');
  assert.equal(sub.payload.tournament_name, 'Série A de Benevides', 'original context kept on the submission');
});

test('POST /admin/submissions/:id/approve with tournament_id null or omitted succeeds; explicit null overrides the original link', async () => {
  const omitted = buildVideoApprovalSetup();
  const resOmitted = await request(omitted.app)
    .post(`/api/v1/admin/submissions/${SUB_VIDEO_NO_TOURNAMENT}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({});
  assert.equal(resOmitted.status, 200, JSON.stringify(resOmitted.body));
  assert.equal(omitted.published[0].tournament_id ?? null, null);

  const cleared = buildVideoApprovalSetup({ tournament_id: TOURNAMENT_ID });
  const resCleared = await request(cleared.app)
    .post(`/api/v1/admin/submissions/${SUB_VIDEO_NO_TOURNAMENT}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ normalized_payload: { tournament_id: null } });
  assert.equal(resCleared.status, 200, JSON.stringify(resCleared.body));
  assert.equal(cleared.published[0].tournament_id, null);

  const linked = buildVideoApprovalSetup();
  const resLinked = await request(linked.app)
    .post(`/api/v1/admin/submissions/${SUB_VIDEO_NO_TOURNAMENT}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ normalized_payload: { tournament_id: TOURNAMENT_ID } });
  assert.equal(resLinked.status, 200);
  assert.equal(linked.published[0].tournament_id, TOURNAMENT_ID);
});

test('POST /admin/submissions/:id/approve with a malformed tournament_id returns 400 with a clear PT-BR message and publishes nothing', async () => {
  const { app, store, published } = buildVideoApprovalSetup();
  const res = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_VIDEO_NO_TOURNAMENT}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ normalized_payload: { tournament_id: 'copa-benevides' } });

  assert.equal(res.status, 400);
  assert.match(JSON.stringify(res.body), /Torneio vinculado inválido/);
  assert.equal(published.length, 0);
  assert.equal(store.get(SUB_VIDEO_NO_TOURNAMENT).status, 'pending');
});

// ---------------------------------------------------------------------------
// Regression (prod PGRST204): approving a TOURNAMENT submission whose public
// form sent "details" must map it to "description" and never send unknown columns
// ---------------------------------------------------------------------------
const SUB_TOURNAMENT = '9d3f5bdd-2337-45b1-a6d7-64c19491bcb3';
const SUB_MATCH = '9d3f5bdd-2337-45b1-a6d7-64c19491bcb4';
const TOURNAMENTS_COLUMNS = new Set([
  'name', 'edition', 'slug', 'city', 'state_code', 'start_date', 'end_date', 'status',
  'venue_id', 'broadcaster_creator_id', 'top_scorer_player_id', 'top_scorer_goals',
  'mvp_player_id', 'description', 'data_origin', 'season_year', 'cover_url',
  'champion_team', 'runner_up_team',
]);
const MATCHES_COLUMNS = new Set([
  'tournament_id', 'stage', 'bracket_slot', 'next_match_id', 'home_team_id', 'away_team_id',
  'home_score', 'away_score', 'home_penalty_score', 'away_penalty_score', 'tiebreaker_note',
  'winner_team_id', 'status', 'live_started_at', 'kickoff_at', 'venue_id',
  'broadcaster_creator_id', 'fallback_state_code', 'summary_notes', 'summary_events',
  'data_origin',
]);

function strictRepo(table, columns, sink) {
  const check = (payload) => {
    for (const key of Object.keys(payload)) {
      if (!columns.has(key)) {
        const err = new Error(`Could not find the '${key}' column of '${table}' in the schema cache`);
        err.code = 'PGRST204';
        throw err;
      }
    }
  };
  return {
    async create(payload) {
      check(payload);
      const created = { id: '60000000-0000-4000-8000-0000000000b1', ...payload };
      sink.push(created);
      return created;
    },
    async update(id, payload) {
      check(payload);
      const updated = { id, ...payload };
      sink.push(updated);
      return updated;
    },
  };
}

function buildMultiTypeApprovalSetup() {
  const store = new Map([
    [
      SUB_TOURNAMENT,
      {
        id: SUB_TOURNAMENT,
        submission_type: 'tournament',
        payload: {
          name: 'Copa Ouro de Itaituba',
          edition: '2026',
          city: 'Itaituba',
          state_code: 'PA',
          details: 'Campeão: Time X · Artilheiro: Fulano (9 gols) · Ginásio Municipal',
        },
        proof_url: 'https://www.instagram.com/p/CopaOuro/',
        data_origin: 'community_submission',
        status: 'pending',
      },
    ],
    [
      SUB_MATCH,
      {
        id: SUB_MATCH,
        submission_type: 'match_result',
        payload: {
          tournament_name: 'Série A de Benevides',
          stage: 'final',
          home_team: 'Time A',
          away_team: 'Time B',
          home_score: 2,
          away_score: 2,
          tiebreaker: 'Time A venceu nos pênaltis (4x3)',
          notes: 'Final eletrizante',
          status: 'finished',
        },
        proof_url: 'https://www.instagram.com/p/FinalBenevides/',
        data_origin: 'community_submission',
        status: 'pending',
      },
    ],
  ]);
  const tournaments = [];
  const matches = [];

  const submissionService = createSubmissionService({
    submissionRepository: {
      async findById(id) {
        return store.get(id) || null;
      },
      async update(id, patch) {
        const updated = { ...store.get(id), ...patch };
        store.set(id, updated);
        return updated;
      },
    },
    tournamentRepository: strictRepo('tournaments', TOURNAMENTS_COLUMNS, tournaments),
    matchRepository: strictRepo('matches', MATCHES_COLUMNS, matches),
    previewService: {
      async generateMomentPreview() {
        return null;
      },
    },
  });

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'admin-jwt') return { id: 'admin-uuid-1', role: 'admin' };
      throw AppError.unauthorized('Token inválido.');
    },
  };

  const app = createApp({ services: { submissionService, adminAuthService } });
  return { app, store, tournaments, matches };
}

test('POST /admin/submissions/:id/approve publishes a tournament submission: details -> description, no unknown columns (prod PGRST204)', async () => {
  const { app, store, tournaments } = buildMultiTypeApprovalSetup();

  const res = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_TOURNAMENT}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ normalized_payload: { start_date: '2026-08-01' } });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(tournaments.length, 1);
  assert.equal('details' in tournaments[0], false);
  assert.match(tournaments[0].description, /Copa|Campeão/);
  assert.equal(tournaments[0].name, 'Copa Ouro de Itaituba');
  assert.equal(store.get(SUB_TOURNAMENT).status, 'approved');
  assert.equal(store.get(SUB_TOURNAMENT).published_entity_type, 'tournament');
});

test('POST /admin/submissions/:id/approve updates a match_result: notes/tiebreaker mapped, team names/tournament_name dropped', async () => {
  const { app, matches } = buildMultiTypeApprovalSetup();

  const res = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_MATCH}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ target_entity_id: '70000000-0000-4000-8000-000000000005' });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(matches.length, 1);
  for (const extra of ['tournament_name', 'home_team', 'away_team', 'notes', 'tiebreaker']) {
    assert.equal(extra in matches[0], false, `${extra} must not be sent to matches`);
  }
  assert.equal(matches[0].summary_notes, 'Final eletrizante');
  assert.equal(matches[0].tiebreaker_note, 'Time A venceu nos pênaltis (4x3)');
  assert.equal(matches[0].home_score, 2);
});

test('mapSupabaseError turns PGRST204 / 23502 into clear 4xx PT-BR messages instead of a generic 500', async () => {
  const { mapSupabaseError } = await import('../../src/repositories/repositoryUtils.js');
  const unknownColumn = mapSupabaseError(
    { code: 'PGRST204', message: "Could not find the 'details' column of 'tournaments' in the schema cache" },
    'Erro ao cadastrar torneio.',
  );
  assert.equal(unknownColumn.statusCode, 400);
  assert.match(unknownColumn.message, /"details" não existe/);

  const notNull = mapSupabaseError(
    { code: '23502', message: 'null value in column "start_date" of relation "tournaments" violates not-null constraint' },
    'Erro ao cadastrar torneio.',
  );
  assert.equal(notNull.statusCode, 422);
  assert.match(notNull.message, /"start_date"/);
});

// ---------------------------------------------------------------------------
// Regression (prod 2026-11-28): videos sent with type "Torneio" became duplicate
// tournaments instead of Bento moments.
// ---------------------------------------------------------------------------
const SUB_WRONG_TYPE = '9e000000-0000-4000-8000-0000000000c1';
const EXISTING_TOURNAMENT = {
  id: 'c43ca02c-384a-401b-9168-dfb4ae754d40',
  name: 'Campeonato de Futsal de Aturiaí',
  edition: '2026',
  slug: 'campeonato-de-futsal-de-aturiai-2026',
};

function buildWrongTypeSetup({ tournamentExists = true } = {}) {
  const store = new Map([
    [
      SUB_WRONG_TYPE,
      {
        id: SUB_WRONG_TYPE,
        submission_type: 'tournament',
        payload: {
          name: 'Campeonato de Futsal de Aturiaí',
          edition: '2026',
          city: 'Vila de Aturiaí',
          state_code: 'PA',
          details: 'GOLAÇO EM ATURIAÍ',
          description: 'GOLAÇO NA FINAL EM ATURIAÍ',
        },
        proof_url: 'https://www.instagram.com/reel/DgS0KERRqJp/?utm_source=ig_web_copy_link',
        data_origin: 'community_submission',
        status: 'pending',
      },
    ],
  ]);
  const moments = [];
  const tournaments = [];
  const slugLookups = [];

  const submissionService = createSubmissionService({
    submissionRepository: {
      async findById(id) {
        return store.get(id) || null;
      },
      async update(id, patch) {
        const updated = { ...store.get(id), ...patch };
        store.set(id, updated);
        return updated;
      },
    },
    momentRepository: {
      async create(payload) {
        for (const key of Object.keys(payload)) {
          if (!MOMENTS_COLUMNS.has(key)) throw new Error(`unknown moments column ${key}`);
        }
        const created = { id: '80000000-0000-4000-8000-0000000000c1', ...payload };
        moments.push(created);
        return created;
      },
    },
    tournamentRepository: {
      async findBySlug(slug) {
        slugLookups.push(slug);
        return tournamentExists && slug === EXISTING_TOURNAMENT.slug ? EXISTING_TOURNAMENT : null;
      },
      async create(payload) {
        const created = { id: '60000000-0000-4000-8000-0000000000c9', ...payload };
        tournaments.push(created);
        return created;
      },
    },
    previewService: {
      async generateMomentPreview() {
        return null;
      },
    },
  });

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'admin-jwt') return { id: 'admin-uuid-1', role: 'admin' };
      throw AppError.unauthorized('Token inválido.');
    },
  };
  const app = createApp({ services: { submissionService, adminAuthService } });
  return { app, store, moments, tournaments, slugLookups };
}

test('approve with publish_as=moment turns a "Torneio" submission with a reel link into a Bento moment linked to the existing tournament', async () => {
  const { app, store, moments, tournaments } = buildWrongTypeSetup();

  const res = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_WRONG_TYPE}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ publish_as: 'moment' });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(tournaments.length, 0, 'must not create a tournament');
  assert.equal(moments.length, 1);
  assert.equal(moments[0].title, 'GOLAÇO NA FINAL EM ATURIAÍ');
  assert.match(moments[0].external_url, /instagram\.com\/reel\/DgS0KERRqJp/);
  assert.equal(moments[0].tournament_id, EXISTING_TOURNAMENT.id);
  assert.equal(moments[0].state_code, 'PA');
  assert.equal(moments[0].category, 'goals');

  const sub = store.get(SUB_WRONG_TYPE);
  assert.equal(sub.status, 'approved');
  assert.equal(sub.submission_type, 'moment');
  assert.equal(sub.published_entity_type, 'moment');
});

test('approving a tournament that already exists (same name + edition) returns 409 instead of creating a "-2" duplicate', async () => {
  const { app, store, tournaments } = buildWrongTypeSetup();

  const res = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_WRONG_TYPE}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({});

  assert.equal(res.status, 409);
  assert.match(JSON.stringify(res.body), /Já existe o torneio/);
  assert.equal(tournaments.length, 0);
  assert.equal(store.get(SUB_WRONG_TYPE).status, 'pending');

  const forced = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_WRONG_TYPE}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ allow_duplicate: true });
  assert.equal(forced.status, 200);
  assert.equal(tournaments.length, 1);
});

test('approving a brand-new tournament still works and publish_as rejects unknown values', async () => {
  const { app, tournaments } = buildWrongTypeSetup({ tournamentExists: false });
  const bad = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_WRONG_TYPE}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({ publish_as: 'venue' });
  assert.equal(bad.status, 422);

  const ok = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_WRONG_TYPE}/approve`)
    .set('Authorization', 'Bearer admin-jwt')
    .send({});
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(tournaments.length, 1);
  assert.equal('details' in tournaments[0], false);
});
