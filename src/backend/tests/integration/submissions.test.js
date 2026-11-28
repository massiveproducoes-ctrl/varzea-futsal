import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createSubmissionService } from '../../src/services/submissionService.js';
import { createRateLimitMiddleware } from '../../src/middlewares/rateLimitMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildTestSetup({
  rateLimitMax = 10,
  failDbCreate = false,
} = {}) {
  const savedSubmissions = [];
  const uploadedProofs = [];
  const removedProofs = [];

  const submissionService = createSubmissionService({
    submissionRepository: {
      async create(record) {
        if (failDbCreate) {
          throw new Error('DB insert failed');
        }
        const saved = {
          id: '90000000-0000-4000-8000-000000000010',
          created_at: '2026-11-28T12:00:00.000Z',
          ...record,
        };
        savedSubmissions.push(saved);
        return saved;
      },
    },
    storageRepository: {
      async uploadProofImage({ buffer, contentType }) {
        const objectPath = `proofs/2026/11/test-${uploadedProofs.length + 1}.png`;
        uploadedProofs.push({ objectPath, contentType, size: buffer.length });
        return { path: objectPath };
      },
      async removeProofImage(objectPath) {
        removedProofs.push(objectPath);
        return true;
      },
    },
  });

  const app = createApp({
    services: { submissionService },
    middlewares: {
      submissionRateLimit: createRateLimitMiddleware({
        windowMs: 60_000,
        maxRequests: rateLimitMax,
      }),
    },
  });

  return { app, savedSubmissions, uploadedProofs, removedProofs };
}

test('POST /api/v1/submissions accepts JSON with proof_url and forces pending + community_submission (CA08)', async () => {
  const { app, savedSubmissions } = buildTestSetup();

  const res = await request(app)
    .post('/api/v1/submissions')
    .send({
      submission_type: 'match_result',
      payload: { home_team: 'Real Pedreira', away_team: 'Unidos', home_score: 4, away_score: 2 },
      proof_url: 'https://www.instagram.com/p/C0Prova01/',
      contributor_name: 'Pedro Torcedor',
      contributor_contact: 'pedro@example.com',
      status: 'approved', // spoof attempt — must be ignored
      data_origin: 'manual_curation', // spoof attempt — must be ignored
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.data.status, 'pending');
  assert.ok(res.body.data.id);
  assert.match(res.body.data.message, /Envio recebido/);
  assert.equal(res.body.data.proof_image_path, undefined);

  assert.equal(savedSubmissions.length, 1);
  assert.equal(savedSubmissions[0].status, 'pending');
  assert.equal(savedSubmissions[0].data_origin, 'community_submission');
  assert.equal(savedSubmissions[0].proof_url, 'https://www.instagram.com/p/C0Prova01/');
});

test('POST /api/v1/submissions accepts multipart with proof_image uploaded to private bucket (D06, CA08)', async () => {
  const { app, savedSubmissions, uploadedProofs } = buildTestSetup();
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const res = await request(app)
    .post('/api/v1/submissions')
    .field('submission_type', 'moment')
    .field(
      'payload',
      JSON.stringify({
        title: 'Golaço de cobertura',
        category: 'goals',
        external_url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      }),
    )
    .attach('proof_image', validPng, { filename: 'print.png', contentType: 'image/png' });

  assert.equal(res.status, 201);
  assert.equal(uploadedProofs.length, 1);
  assert.equal(savedSubmissions[0].proof_image_path, uploadedProofs[0].objectPath);
  assert.equal(savedSubmissions[0].proof_url, null);
  assert.equal(res.body.data.proof_image_path, undefined);
});

test('POST /api/v1/submissions rejects with 422 in PT-BR when no proof is provided (CB07)', async () => {
  const { app, savedSubmissions } = buildTestSetup();

  const res = await request(app)
    .post('/api/v1/submissions')
    .send({
      submission_type: 'venue',
      payload: { name: 'Ginásio Novo', city: 'Belém', state_code: 'PA' },
    });

  assert.equal(res.status, 422);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.match(res.body.error.message, /link público de prova|print comprobatório/);
  assert.equal(savedSubmissions.length, 0);
});

test('POST /api/v1/submissions blocks requests with filled honeypot website field (D13)', async () => {
  const { app, savedSubmissions, uploadedProofs } = buildTestSetup();

  const res = await request(app)
    .post('/api/v1/submissions')
    .send({
      submission_type: 'player',
      payload: { nickname: 'Bot', city: 'Belém', state_code: 'PA' },
      proof_url: 'https://www.instagram.com/p/C0Bot/',
      website: 'https://spam-bot.example.com',
    });

  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'BAD_REQUEST');
  assert.match(res.body.error.message, /anti-spam/);
  assert.equal(savedSubmissions.length, 0);
  assert.equal(uploadedProofs.length, 0);
});

test('POST /api/v1/submissions enforces rate limiting with 429 in PT-BR (D13)', async () => {
  const { app } = buildTestSetup({ rateLimitMax: 1 });

  const first = await request(app)
    .post('/api/v1/submissions')
    .send({
      submission_type: 'venue',
      payload: { name: 'Quadra A', city: 'Belém', state_code: 'PA' },
      proof_url: 'https://www.instagram.com/p/C0ProvaA/',
    });
  assert.equal(first.status, 201);

  const second = await request(app)
    .post('/api/v1/submissions')
    .send({
      submission_type: 'venue',
      payload: { name: 'Quadra B', city: 'Belém', state_code: 'PA' },
      proof_url: 'https://www.instagram.com/p/C0ProvaB/',
    });
  assert.equal(second.status, 429);
  assert.equal(second.body.error.code, 'RATE_LIMIT_EXCEEDED');
});

test('submissionService removes uploaded private proof image if database insert fails', async () => {
  const { app, uploadedProofs, removedProofs } = buildTestSetup({ failDbCreate: true });
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const res = await request(app)
    .post('/api/v1/submissions')
    .field('submission_type', 'match_result')
    .field('payload', JSON.stringify({ home_team: 'A', away_team: 'B' }))
    .attach('proof_image', validPng, { filename: 'print.png', contentType: 'image/png' });

  assert.equal(res.status, 500);
  assert.equal(uploadedProofs.length, 1);
  assert.deepEqual(removedProofs, [uploadedProofs[0].objectPath]);
});

test('T09 route and service obey strict 3-layer separation (C05)', () => {
  const routeSrc = fs.readFileSync(
    path.resolve(__dirname, '../../src/routes/submissionRoutes.js'),
    'utf8',
  );
  const serviceSrc = fs.readFileSync(
    path.resolve(__dirname, '../../src/services/submissionService.js'),
    'utf8',
  );

  assert.equal(routeSrc.includes('../repositories/'), false);
  assert.equal(routeSrc.includes('supabase'), false);
  assert.equal(serviceSrc.includes('express'), false);
  assert.equal(serviceSrc.includes('supabase'), false);
});
