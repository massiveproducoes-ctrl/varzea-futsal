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
