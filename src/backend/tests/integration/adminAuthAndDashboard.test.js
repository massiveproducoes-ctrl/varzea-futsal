import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createAuthRepository } from '../../src/repositories/authRepository.js';
import { createAdminAuthService } from '../../src/services/adminAuthService.js';
import { createAdminDashboardService } from '../../src/services/adminDashboardService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildAdminTestApp() {
  const signedOutTokens = [];

  const authRepository = createAuthRepository({
    getAuthClient: () => ({
      auth: {
        async signInWithPassword({ email, password }) {
          if (email === 'admin@varzeafutsal.com' && password === 'secret123') {
            return {
              data: {
                user: { id: 'u-admin', email, app_metadata: { role: 'admin' } },
                session: { access_token: 'admin-jwt', refresh_token: 'admin-refresh' },
              },
              error: null,
            };
          }
          if (email === 'user@varzeafutsal.com' && password === 'secret123') {
            return {
              data: {
                user: { id: 'u-regular', email, app_metadata: { role: 'visitor' } },
                session: { access_token: 'regular-jwt', refresh_token: 'regular-refresh' },
              },
              error: null,
            };
          }
          return { data: { user: null, session: null }, error: { message: 'Invalid login' } };
        },
      },
    }),
    getAdminClient: () => ({
      auth: {
        async getUser(token) {
          if (token === 'admin-jwt') {
            return {
              data: {
                user: {
                  id: 'u-admin',
                  email: 'admin@varzeafutsal.com',
                  app_metadata: { role: 'admin' },
                },
              },
              error: null,
            };
          }
          if (token === 'regular-jwt') {
            return {
              data: {
                user: {
                  id: 'u-regular',
                  email: 'user@varzeafutsal.com',
                  app_metadata: { role: 'visitor' },
                },
              },
              error: null,
            };
          }
          return { data: { user: null }, error: { message: 'Invalid JWT' } };
        },
        admin: {
          async signOut(token) {
            signedOutTokens.push(token);
            return { error: null };
          },
        },
      },
    }),
  });

  const adminAuthService = createAdminAuthService({ authRepository });
  const adminDashboardService = createAdminDashboardService({
    submissionRepository: { async countByStatus() { return 4; } },
    matchRepository: {
      async findStaleLiveMatches() {
        return [
          {
            id: '70000000-0000-4000-8000-000000000006',
            status: 'live',
            is_live_stale: true,
            live_started_at: '2026-11-28T06:00:00.000Z',
          },
        ];
      },
      async count() { return 8; },
    },
    tournamentRepository: { async count() { return 4; } },
    playerRepository: { async count() { return 8; } },
    creatorRepository: { async count() { return 6; } },
    venueRepository: { async count() { return 7; } },
    momentRepository: { async count() { return 7; } },
  });

  const app = createApp({
    services: { adminAuthService, adminDashboardService },
  });

  return { app, signedOutTokens };
}

test('POST /api/v1/admin/auth/login validates credentials, role admin and payload (D05, CA09)', async () => {
  const { app } = buildAdminTestApp();

  const ok = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: 'admin@varzeafutsal.com', password: 'secret123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.access_token, 'admin-jwt');
  assert.equal(ok.body.data.user.role, 'admin');

  const wrongPassword = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: 'admin@varzeafutsal.com', password: 'wrong' });
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.body.error.message, 'E-mail ou senha inválidos.');

  const nonAdmin = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: 'user@varzeafutsal.com', password: 'secret123' });
  assert.equal(nonAdmin.status, 403);

  const badEmail = await request(app)
    .post('/api/v1/admin/auth/login')
    .send({ email: 'not-an-email', password: '' });
  assert.equal(badEmail.status, 422);
});

test('GET /api/v1/admin/auth/me and POST /logout require valid admin Bearer token (CA09)', async () => {
  const { app, signedOutTokens } = buildAdminTestApp();

  assert.equal((await request(app).get('/api/v1/admin/auth/me')).status, 401);
  assert.equal(
    (await request(app).get('/api/v1/admin/auth/me').set('Authorization', 'Bearer regular-jwt')).status,
    403,
  );

  const meOk = await request(app)
    .get('/api/v1/admin/auth/me')
    .set('Authorization', 'Bearer admin-jwt');
  assert.equal(meOk.status, 200);
  assert.equal(meOk.body.data.email, 'admin@varzeafutsal.com');

  const logoutOk = await request(app)
    .post('/api/v1/admin/auth/logout')
    .set('Authorization', 'Bearer admin-jwt');
  assert.equal(logoutOk.status, 204);
  assert.deepEqual(signedOutTokens, ['admin-jwt']);
});

test('GET /api/v1/admin/dashboard enforces admin auth and reports stale AO VIVO matches > 3h (CB10)', async () => {
  const { app } = buildAdminTestApp();

  assert.equal((await request(app).get('/api/v1/admin/dashboard')).status, 401);
  assert.equal(
    (await request(app).get('/api/v1/admin/dashboard').set('Authorization', 'Bearer regular-jwt')).status,
    403,
  );

  const ok = await request(app)
    .get('/api/v1/admin/dashboard')
    .set('Authorization', 'Bearer admin-jwt');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.pending_submissions_count, 4);
  assert.equal(ok.body.data.stale_live_matches.length, 1);
  assert.equal(ok.body.data.stale_live_matches[0].is_live_stale, true);
  assert.equal(ok.body.data.totals.tournaments, 4);
});

test('authRepository.js is the ONLY module in src/backend/src calling supabase.auth (C05)', () => {
  const srcRoot = path.resolve(__dirname, '../../src');

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let files = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files = files.concat(walk(fullPath));
      } else if (entry.name.endsWith('.js')) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const allJsFiles = walk(srcRoot);
  const callersOfClientAuth = [];
  for (const filePath of allJsFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    if (content.includes('.auth.')) {
      callersOfClientAuth.push(path.relative(srcRoot, filePath).replace(/\\/g, '/'));
    }
  }

  assert.deepEqual(callersOfClientAuth, ['repositories/authRepository.js']);
});
