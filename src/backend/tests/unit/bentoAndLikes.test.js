import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createRateLimitMiddleware } from '../../src/middlewares/rateLimitMiddleware.js';
import { sortMomentsForHome } from '../../src/services/homeService.js';
import {
  createMomentService,
  detectMomentFormat,
} from '../../src/services/momentService.js';
import { createSubmissionService } from '../../src/services/submissionService.js';
import {
  BENTO_PROMO_CARD,
  HOME_BREAK_BANNER,
  OFFICIAL_GROUP_URL,
} from '../../../frontend/js/config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend');

const MOMENT_ID = '93000000-0000-4000-8000-000000000001';
const MISSING_ID = '93000000-0000-4000-8000-000000000099';

test('detectMomentFormat infers content_type and default card_size automatically from external URL', () => {
  assert.deepEqual(
    detectMomentFormat('https://www.youtube.com/shorts/dQw4w9WgXcQ'),
    { content_type: 'reel', card_size: '9:16' },
  );
  assert.deepEqual(
    detectMomentFormat('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    { content_type: 'highlight', card_size: '16:9' },
  );
  assert.deepEqual(
    detectMomentFormat('https://www.youtube.com/live/AbCdEfGhIjK'),
    { content_type: 'live', card_size: '16:9' },
  );
  assert.deepEqual(
    detectMomentFormat('https://www.instagram.com/reel/C0Varzea01/'),
    { content_type: 'reel', card_size: '9:16' },
  );
  assert.deepEqual(
    detectMomentFormat('https://www.instagram.com/p/C0FotoVarzea/'),
    { content_type: 'photo', card_size: '1:1' },
  );
  assert.deepEqual(
    detectMomentFormat('https://www.tiktok.com/@canal/video/7300000000000000001'),
    { content_type: 'reel', card_size: '9:16' },
  );
  assert.deepEqual(
    detectMomentFormat('https://cdn.example.com/foto-final.jpg'),
    { content_type: 'photo', card_size: '3:4' },
  );
});

test('Public moment submission auto-detects format/size and strips untrusted is_live/card_size overrides', async () => {
  let savedSubmission = null;
  const submissionService = createSubmissionService({
    submissionRepository: {
      async create(record) {
        savedSubmission = { id: 'sub-1', created_at: new Date().toISOString(), ...record };
        return savedSubmission;
      },
    },
  });

  await submissionService.submitPublicContribution({
    submission_type: 'moment',
    proof_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    payload: {
      title: 'Melhores lances da decisão',
      category: 'highlights',
      external_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      is_live: true,
      content_type: 'promo',
      card_size: '1:1',
    },
  });

  assert.equal(savedSubmission.payload.content_type, 'highlight');
  assert.equal(savedSubmission.payload.card_size, '16:9');
  assert.equal(savedSubmission.payload.is_live, false);
});

test('POST /api/v1/moments/:id/like increments likes_count without auth, handles 404/400 and enforces rate limit', async () => {
  const likesDb = new Map([[MOMENT_ID, 4]]);
  const momentService = createMomentService({
    momentRepository: {
      async incrementLikes(id) {
        if (!likesDb.has(id)) return null;
        const next = likesDb.get(id) + 1;
        likesDb.set(id, next);
        return { id, likes_count: next };
      },
    },
  });

  const app = createApp({
    services: { momentService },
    middlewares: {
      momentLikeRateLimit: createRateLimitMiddleware({
        windowMs: 60_000,
        maxRequests: 2,
        keyGenerator: (req) => `test:${req.params.id}`,
      }),
    },
  });

  const badUuid = await request(app).post('/api/v1/moments/not-a-uuid/like');
  assert.equal(badUuid.status, 400);

  const notFound = await request(app).post(`/api/v1/moments/${MISSING_ID}/like`);
  assert.equal(notFound.status, 404);

  const first = await request(app).post(`/api/v1/moments/${MOMENT_ID}/like`);
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.data, { id: MOMENT_ID, likes_count: 5 });

  const second = await request(app).post(`/api/v1/moments/${MOMENT_ID}/like`);
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.data, { id: MOMENT_ID, likes_count: 6 });

  const rateLimited = await request(app).post(`/api/v1/moments/${MOMENT_ID}/like`);
  assert.equal(rateLimited.status, 429);
});

test('sortMomentsForHome prioritizes active is_live moments above featured and recent moments', () => {
  const sorted = sortMomentsForHome([
    { id: 'recent', is_live: false, is_featured: false, published_at: '2026-11-28T15:00:00Z' },
    { id: 'featured', is_live: false, is_featured: true, published_at: '2026-11-28T12:00:00Z' },
    { id: 'live-now', is_live: true, is_featured: false, published_at: '2026-11-28T10:00:00Z' },
  ]);

  assert.deepEqual(
    sorted.map((m) => m.id),
    ['live-now', 'featured', 'recent'],
  );
});

test('Frontend exposes configurable official group URL, promo/banner slots and Home section order', () => {
  assert.match(OFFICIAL_GROUP_URL, /^https?:\/\//);
  assert.equal(typeof BENTO_PROMO_CARD.enabled, 'boolean');
  assert.equal(typeof HOME_BREAK_BANNER.enabled, 'boolean');

  const homeSrc = fs.readFileSync(path.join(FRONTEND_DIR, 'js/pages/homePage.js'), 'utf8');
  const idxMatches = homeSrc.indexOf('pageWrap.appendChild(matchesSection)');
  const idxBento = homeSrc.indexOf('pageWrap.appendChild(bentoSection)');
  const idxBanner = homeSrc.indexOf('if (breakBanner) pageWrap.appendChild(breakBanner)');
  const idxCreators = homeSrc.indexOf('pageWrap.appendChild(creatorsSection)');

  assert.ok(idxMatches > 0 && idxMatches < idxBento);
  assert.ok(idxBento < idxBanner);
  assert.ok(idxBanner < idxCreators);
  assert.ok(homeSrc.includes('IntersectionObserver'));
});
