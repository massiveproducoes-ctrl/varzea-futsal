import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('GET /api/v1/health returns 200 OK with portal status payload', async () => {
  const app = createApp();
  const response = await request(app).get('/api/v1/health');

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, 'ok');
  assert.equal(response.body.data.portal, 'Varzea Futsal');
  assert.ok(Date.parse(response.body.data.timestamp));
});

test('Unknown route returns 404 with PT-BR error message', async () => {
  const app = createApp();
  const response = await request(app).get('/api/v1/unknown-endpoint');

  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, 'NOT_FOUND');
  assert.equal(response.body.error.message, 'Recurso não encontrado.');
});

test('package.json contains exclusively dependencies approved in specs/plan.md (C06)', () => {
  const pkgPath = path.resolve(__dirname, '../../package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  const approvedDependencies = [
    '@supabase/supabase-js',
    'cors',
    'dotenv',
    'express',
    'helmet',
    'multer',
    'zod',
  ];
  const approvedDevDependencies = ['supertest'];

  assert.deepEqual(Object.keys(pkg.dependencies).sort(), approvedDependencies.sort());
  assert.deepEqual(Object.keys(pkg.devDependencies).sort(), approvedDevDependencies.sort());
});
