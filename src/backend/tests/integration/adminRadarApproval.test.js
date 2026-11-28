import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { createRadarWorkerService } from '../../src/services/radarWorkerService.js';
import { createSubmissionService } from '../../src/services/submissionService.js';

const PROFILE_ID = '98100000-0000-4000-8000-000000000001';
const SUB_ID = '98100000-0000-4000-8000-000000000002';
const MOMENT_ID = '98100000-0000-4000-8000-000000000003';

test('Admin radar CRUD + manual scan + approval publishes moment with canonical URL and social_caption', async () => {
  const profilesStore = new Map();
  const submissionsStore = new Map();
  const createdMoments = [];

  const radarWorkerService = createRadarWorkerService({
    getEnv: () => ({}),
    monitoredProfileRepository: {
      async findAll() {
        return [...profilesStore.values()];
      },
      async findActive() {
        return [...profilesStore.values()].filter((p) => p.is_active);
      },
      async findById(id) {
        return profilesStore.get(id) || null;
      },
      async create(payload) {
        const created = { id: PROFILE_ID, ...payload };
        profilesStore.set(PROFILE_ID, created);
        return created;
      },
      async update(id, patch) {
        const cur = profilesStore.get(id);
        if (!cur) return null;
        const next = { ...cur, ...patch };
        profilesStore.set(id, next);
        return next;
      },
      async remove(id) {
        return profilesStore.delete(id);
      },
    },
    submissionRepository: {
      async existsByExternalUrl() {
        return false;
      },
      async create(payload) {
        const sub = { id: SUB_ID, ...payload };
        submissionsStore.set(SUB_ID, sub);
        return sub;
      },
    },
    momentRepository: {
      async existsByExternalUrl() {
        return false;
      },
    },
    async fetchFn() {
      return {
        ok: true,
        status: 200,
        async text() {
          return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
  <entry>
    <yt:videoId>QaWsEdRfTg1</yt:videoId>
    <title>Lambreta na Série A de Benevides</title>
    <link rel="alternate" href="https://www.youtube.com/shorts/QaWsEdRfTg1"/>
  </entry>
</feed>`;
        },
      };
    },
  });

  const submissionService = createSubmissionService({
    submissionRepository: {
      async findById(id) {
        return submissionsStore.get(id) || null;
      },
      async update(id, patch) {
        const cur = submissionsStore.get(id);
        if (!cur) return null;
        const next = { ...cur, ...patch };
        submissionsStore.set(id, next);
        return next;
      },
    },
    momentRepository: {
      async create(payload) {
        const created = { id: MOMENT_ID, ...payload };
        createdMoments.push(created);
        return created;
      },
    },
    previewService: {
      async generateMomentPreview() {
        return null;
      },
    },
  });

  const app = createApp({
    services: {
      adminAuthService: {
        async verifyAdminToken(token) {
          if (token === 'valid-admin-jwt') {
            return { id: 'admin-1', email: 'admin@varzeafutsal.test', role: 'admin' };
          }
          throw AppError.unauthorized('Não autorizado.');
        },
      },
      radarWorkerService,
      submissionService,
    },
  });

  // Unauthenticated rejected
  const unauth = await request(app).post('/api/v1/admin/radar/profiles').send({});
  assert.equal(unauth.status, 401);

  // Create monitored YouTube profile
  const createdRes = await request(app)
    .post('/api/v1/admin/radar/profiles')
    .set('Authorization', 'Bearer valid-admin-jwt')
    .send({
      platform: 'youtube',
      handle_or_url: 'UC1234567890123456789011',
      label: 'TV Benevides',
      category_hint: 'Dribles',
      priority: 'daily',
    });
  assert.equal(createdRes.status, 201);
  assert.equal(createdRes.body.data.id, PROFILE_ID);

  // Patch profile priority
  const patchedRes = await request(app)
    .patch(`/api/v1/admin/radar/profiles/${PROFILE_ID}`)
    .set('Authorization', 'Bearer valid-admin-jwt')
    .send({ priority: 'matchday' });
  assert.equal(patchedRes.status, 200);
  assert.equal(patchedRes.body.data.priority, 'matchday');

  // Manual radar run queues item as pending with source_url_canonical
  const scanRes = await request(app)
    .post('/api/v1/admin/radar/run')
    .set('Authorization', 'Bearer valid-admin-jwt')
    .send({ profile_id: PROFILE_ID });
  assert.equal(scanRes.status, 200);
  assert.equal(scanRes.body.data.queued_items, 1);

  // Approve queued submission
  const approveRes = await request(app)
    .post(`/api/v1/admin/submissions/${SUB_ID}/approve`)
    .set('Authorization', 'Bearer valid-admin-jwt')
    .send({});
  assert.equal(approveRes.status, 200);
  assert.equal(createdMoments.length, 1);
  assert.equal(createdMoments[0].data_origin, 'automated_scraper');
  assert.equal(
    createdMoments[0].source_url_canonical,
    'https://www.youtube.com/shorts/QaWsEdRfTg1',
  );
  assert.ok(createdMoments[0].social_caption.length > 10);

  // Delete profile
  const delRes = await request(app)
    .delete(`/api/v1/admin/radar/profiles/${PROFILE_ID}`)
    .set('Authorization', 'Bearer valid-admin-jwt');
  assert.equal(delRes.status, 204);
});
