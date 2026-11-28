import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import {
  BRAZILIAN_STATES,
  NORTHEAST_STATES,
  OTHER_STATES,
  getStatesForRegionFilter,
  isValidBrazilianState,
  stateToRegionFilter,
} from '../../src/constants/regions.js';
import {
  MOMENT_CATEGORIES,
  MOMENT_CATEGORY_LABELS_PT_BR,
  PLAYER_POSITIONS,
  PLAYER_POSITION_LABELS_PT_BR,
  PORTAL_DEFAULT_NAME,
} from '../../src/constants/domain.js';
import { AppError } from '../../src/constants/errors.js';
import { errorMiddleware } from '../../src/middlewares/errorMiddleware.js';
import { createAuthMiddleware } from '../../src/middlewares/authMiddleware.js';
import { proofImageUpload } from '../../src/middlewares/uploadMiddleware.js';
import { createRateLimitMiddleware } from '../../src/middlewares/rateLimitMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('regions.js maps all 27 Brazilian states accurately into PA, AP, AM, NE, OTHER (RN05)', () => {
  assert.equal(BRAZILIAN_STATES.length, 27);
  assert.equal(NORTHEAST_STATES.length, 9);
  assert.equal(OTHER_STATES.length, 15);

  for (const uf of BRAZILIAN_STATES) {
    assert.equal(isValidBrazilianState(uf), true);
    assert.equal(isValidBrazilianState(uf.toLowerCase()), true);
  }

  assert.equal(stateToRegionFilter('PA'), 'PA');
  assert.equal(stateToRegionFilter('AP'), 'AP');
  assert.equal(stateToRegionFilter('AM'), 'AM');

  for (const neUf of NORTHEAST_STATES) {
    assert.equal(stateToRegionFilter(neUf), 'NE');
  }

  for (const otherUf of OTHER_STATES) {
    assert.equal(stateToRegionFilter(otherUf), 'OTHER');
  }

  // Explicitly verify remaining North states fall under OTHER (never orphaned)
  for (const otherNorth of ['AC', 'RO', 'RR', 'TO']) {
    assert.equal(stateToRegionFilter(otherNorth), 'OTHER');
  }

  assert.equal(isValidBrazilianState('XX'), false);
  assert.equal(stateToRegionFilter('XX'), null);
  assert.equal(getStatesForRegionFilter('ALL'), null);
  assert.deepEqual(getStatesForRegionFilter('PA'), ['PA']);
  assert.equal(getStatesForRegionFilter('NE').length, 9);
  assert.equal(getStatesForRegionFilter('OTHER').length, 15);
});

test('domain.js exports centralized portal name, English enums (C12) and PT-BR labels (C13)', () => {
  assert.equal(PORTAL_DEFAULT_NAME, 'Varzea Futsal');
  assert.deepEqual(MOMENT_CATEGORIES, [
    'goals',
    'edits',
    'narrations',
    'highlights',
    'dribbles',
    'saves',
    'memes',
  ]);
  assert.equal(MOMENT_CATEGORY_LABELS_PT_BR.memes, 'Memes');
  assert.deepEqual(PLAYER_POSITIONS, [
    'goalkeeper',
    'defender',
    'winger',
    'pivot',
    'universal',
  ]);
  assert.equal(PLAYER_POSITION_LABELS_PT_BR.goalkeeper, 'Goleiro');
  assert.equal(PLAYER_POSITION_LABELS_PT_BR.defender, 'Fixo');
  assert.equal(PLAYER_POSITION_LABELS_PT_BR.winger, 'Ala');
  assert.equal(PLAYER_POSITION_LABELS_PT_BR.pivot, 'Pivô');
});

test('authMiddleware delegates to adminAuthService, blocks 401/403 and never imports Supabase (C05)', async () => {
  const middlewareSource = fs.readFileSync(
    path.resolve(__dirname, '../../src/middlewares/authMiddleware.js'),
    'utf8',
  );
  assert.equal(middlewareSource.includes('supabase'), false);

  const fakeAdminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'valid-admin-token') {
        return { id: 'admin-1', email: 'admin@varzeafutsal.com', role: 'admin' };
      }
      if (token === 'non-admin-token') {
        throw AppError.forbidden('Acesso restrito ao curador administrador.');
      }
      throw AppError.unauthorized('Token inválido ou expirado.');
    },
  };

  const app = express();
  app.get('/admin/check', createAuthMiddleware(fakeAdminAuthService), (req, res) => {
    res.status(200).json({ data: { user: req.adminUser } });
  });
  app.use(errorMiddleware);

  const missingHeader = await request(app).get('/admin/check');
  assert.equal(missingHeader.status, 401);
  assert.equal(missingHeader.body.error.code, 'UNAUTHORIZED');

  const invalidToken = await request(app)
    .get('/admin/check')
    .set('Authorization', 'Bearer expired-token');
  assert.equal(invalidToken.status, 401);

  const forbiddenUser = await request(app)
    .get('/admin/check')
    .set('Authorization', 'Bearer non-admin-token');
  assert.equal(forbiddenUser.status, 403);
  assert.equal(forbiddenUser.body.error.code, 'FORBIDDEN');

  const validAdmin = await request(app)
    .get('/admin/check')
    .set('Authorization', 'Bearer valid-admin-token');
  assert.equal(validAdmin.status, 200);
  assert.equal(validAdmin.body.data.user.role, 'admin');
});

test('rateLimitMiddleware allows requests up to limit and returns 429 in PT-BR above limit (D13)', async () => {
  const app = express();
  app.post(
    '/submit',
    createRateLimitMiddleware({ windowMs: 60_000, maxRequests: 2 }),
    (_req, res) => res.status(201).json({ data: { ok: true } }),
  );
  app.use(errorMiddleware);

  const first = await request(app).post('/submit');
  assert.equal(first.status, 201);
  assert.equal(first.headers['x-ratelimit-remaining'], '1');

  const second = await request(app).post('/submit');
  assert.equal(second.status, 201);
  assert.equal(second.headers['x-ratelimit-remaining'], '0');

  const third = await request(app).post('/submit');
  assert.equal(third.status, 429);
  assert.equal(third.body.error.code, 'RATE_LIMIT_EXCEEDED');
  assert.match(third.body.error.message, /Muitos envios/);
  assert.ok(Number(third.headers['retry-after']) >= 1);
});

test('uploadMiddleware accepts valid PNG <= 5MB and rejects invalid MIME (422) or > 5MB (413)', async () => {
  const app = express();
  app.post('/upload', proofImageUpload, (req, res) => {
    res.status(200).json({
      data: {
        mimetype: req.file?.mimetype,
        size: req.file?.size,
        hasBuffer: Buffer.isBuffer(req.file?.buffer),
      },
    });
  });
  app.use(errorMiddleware);

  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const okResp = await request(app)
    .post('/upload')
    .attach('proof_image', validPng, { filename: 'proof.png', contentType: 'image/png' });
  assert.equal(okResp.status, 200);
  assert.equal(okResp.body.data.mimetype, 'image/png');
  assert.equal(okResp.body.data.hasBuffer, true);

  const badMimeResp = await request(app)
    .post('/upload')
    .attach('proof_image', Buffer.from('not an image'), {
      filename: 'proof.txt',
      contentType: 'text/plain',
    });
  assert.equal(badMimeResp.status, 422);
  assert.equal(badMimeResp.body.error.code, 'VALIDATION_ERROR');
  assert.match(badMimeResp.body.error.message, /PNG, JPG ou WEBP/);

  const oversized = Buffer.alloc(5 * 1024 * 1024 + 1024, 0);
  const largeResp = await request(app)
    .post('/upload')
    .attach('proof_image', oversized, { filename: 'huge.png', contentType: 'image/png' });
  assert.equal(largeResp.status, 413);
  assert.equal(largeResp.body.error.code, 'PAYLOAD_TOO_LARGE');
});

test('errorMiddleware formats ZodError (422), malformed JSON (400) and unexpected errors (500) in PT-BR', async () => {
  const app = express();
  app.use(express.json());

  app.post('/zod', (req, _res, next) => {
    const schema = z.object({ title: z.string().min(3, 'Título muito curto.') });
    try {
      schema.parse(req.body);
    } catch (err) {
      next(err);
    }
  });

  app.get('/boom', () => {
    throw new Error('Unexpected database crash');
  });

  app.use(errorMiddleware);

  const zodResp = await request(app).post('/zod').send({ title: 'ab' });
  assert.equal(zodResp.status, 422);
  assert.equal(zodResp.body.error.code, 'VALIDATION_ERROR');
  assert.equal(zodResp.body.error.details[0].field, 'title');
  assert.equal(zodResp.body.error.details[0].message, 'Título muito curto.');

  const badJsonResp = await request(app)
    .post('/zod')
    .set('Content-Type', 'application/json')
    .send('{"title":');
  assert.equal(badJsonResp.status, 400);
  assert.equal(badJsonResp.body.error.code, 'INVALID_JSON');

  const crashResp = await request(app).get('/boom');
  assert.equal(crashResp.status, 500);
  assert.equal(crashResp.body.error.code, 'INTERNAL_ERROR');
  assert.match(crashResp.body.error.message, /Erro interno do servidor/);
});
