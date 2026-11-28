import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createRateLimitMiddleware } from '../../src/middlewares/rateLimitMiddleware.js';
import { createMatchService } from '../../src/services/matchService.js';
import { createMomentService } from '../../src/services/momentService.js';

const MOMENT_ID = '97000000-0000-4000-8000-000000000001';
const MISSING_MOMENT_ID = '97000000-0000-4000-8000-000000000099';
const MATCH_DIRECT_ID = '97000000-0000-4000-8000-000000000010';
const MATCH_FALLBACK_ID = '97000000-0000-4000-8000-000000000011';
const MATCH_MISSING_ID = '97000000-0000-4000-8000-000000000019';
const TOURNAMENT_ID = '97000000-0000-4000-8000-000000000020';

test('POST /api/v1/moments/:id/react handles 200 valid, 400 invalid kind, 404 nonexistent and 429 rate limit', async () => {
  const reactionsStore = { brabo: 2, absurdo: 0, respeito: 1 };

  const momentService = createMomentService({
    momentRepository: {
      async incrementReaction(id, kind) {
        if (id !== MOMENT_ID) return null;
        reactionsStore[kind] += 1;
        return { id, reactions: { ...reactionsStore } };
      },
    },
  });

  const strictLimiter = createRateLimitMiddleware({
    windowMs: 60_000,
    maxRequests: 2,
    keyGenerator: () => 'test-react-client',
  });

  const app = createApp({
    services: { momentService },
    middlewares: { momentLikeRateLimit: strictLimiter },
  });

  // 1. Valid reaction (brabo) -> 200
  const ok1 = await request(app)
    .post(`/api/v1/moments/${MOMENT_ID}/react`)
    .send({ kind: 'brabo' });
  assert.equal(ok1.status, 200);
  assert.equal(ok1.body.data.reactions.brabo, 3);
  assert.equal(ok1.body.data.kind, 'brabo');

  // 2. Invalid reaction kind -> 400
  const badKind = await request(app)
    .post(`/api/v1/moments/${MOMENT_ID}/react`)
    .send({ kind: 'invalid_emoji' });
  assert.equal(badKind.status, 400);

  // 3. Rate limit hit on 3rd request -> 429
  const rateLimited = await request(app)
    .post(`/api/v1/moments/${MOMENT_ID}/react`)
    .send({ kind: 'absurdo' });
  assert.equal(rateLimited.status, 429);

  // Separate app instance for 404 check without tripping previous limiter
  const app2 = createApp({ services: { momentService } });
  const notFound = await request(app2)
    .post(`/api/v1/moments/${MISSING_MOMENT_ID}/react`)
    .send({ kind: 'respeito' });
  assert.equal(notFound.status, 404);
});

test('GET /api/v1/matches/:id/moments returns linked moments, falls back to tournament moments, and 404s when missing', async () => {
  const matchService = createMatchService({
    matchRepository: {
      async findById(id) {
        if (id === MATCH_DIRECT_ID) {
          return { id: MATCH_DIRECT_ID, tournament_id: TOURNAMENT_ID };
        }
        if (id === MATCH_FALLBACK_ID) {
          return { id: MATCH_FALLBACK_ID, tournament_id: TOURNAMENT_ID };
        }
        return null;
      },
    },
    momentRepository: {
      async findMany({ matchId, tournamentId }) {
        if (matchId === MATCH_DIRECT_ID) {
          return {
            items: [{ id: MOMENT_ID, title: 'Gol direto da partida' }],
            total: 1,
          };
        }
        if (matchId === MATCH_FALLBACK_ID) {
          return { items: [], total: 0 };
        }
        if (tournamentId === TOURNAMENT_ID) {
          return {
            items: [{ id: '97000000-0000-4000-8000-000000000002', title: 'Lance do campeonato' }],
            total: 1,
          };
        }
        return { items: [], total: 0 };
      },
    },
  });

  const app = createApp({ services: { matchService } });

  const directRes = await request(app).get(`/api/v1/matches/${MATCH_DIRECT_ID}/moments`);
  assert.equal(directRes.status, 200);
  assert.equal(directRes.body.data.length, 1);
  assert.equal(directRes.body.meta.source, 'match');

  const fallbackRes = await request(app).get(`/api/v1/matches/${MATCH_FALLBACK_ID}/moments`);
  assert.equal(fallbackRes.status, 200);
  assert.equal(fallbackRes.body.data.length, 1);
  assert.equal(fallbackRes.body.meta.source, 'tournament');

  const missingRes = await request(app).get(`/api/v1/matches/${MATCH_MISSING_ID}/moments`);
  assert.equal(missingRes.status, 404);
});
