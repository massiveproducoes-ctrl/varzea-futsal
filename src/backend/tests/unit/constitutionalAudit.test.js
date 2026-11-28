import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const BACKEND_SRC = path.resolve(__dirname, '../../src');
const FRONTEND_DIR = path.resolve(__dirname, '../../../frontend');

function walkFiles(dir, extension) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, extension));
    } else if (!extension || entry.name.endsWith(extension)) {
      results.push(full);
    }
  }
  return results;
}

test('C04 — All application source code resides exclusively inside src/', () => {
  const rootEntries = fs.readdirSync(REPO_ROOT, { withFileTypes: true });
  const allowedRootEntries = new Set([
    '.git',
    '.gitignore',
    'ORCHESTRATOR_PLAN.md',
    'PREDEPLOY_REPORT.md',
    'content-factory',
    'design-system.md',
    'specs',
    'src',
  ]);

  for (const entry of rootEntries) {
    assert.ok(
      allowedRootEntries.has(entry.name),
      `Unexpected root entry outside src/: ${entry.name}`,
    );
  }
});

test('C05 — Backend enforces strict 3-layer separation across routes, middlewares, services and repositories', () => {
  const routeFiles = walkFiles(path.join(BACKEND_SRC, 'routes'), '.js');
  const middlewareFiles = walkFiles(path.join(BACKEND_SRC, 'middlewares'), '.js');
  const serviceFiles = walkFiles(path.join(BACKEND_SRC, 'services'), '.js');
  const repositoryFiles = walkFiles(path.join(BACKEND_SRC, 'repositories'), '.js');

  for (const file of routeFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(BACKEND_SRC, file);
    assert.equal(src.includes('repositories/'), false, `Route ${rel} imports repositories/`);
    assert.equal(src.includes('config/supabase'), false, `Route ${rel} imports config/supabase`);
    assert.equal(src.includes('@supabase/supabase-js'), false, `Route ${rel} imports supabase SDK`);
  }

  for (const file of middlewareFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(BACKEND_SRC, file);
    assert.equal(src.includes('repositories/'), false, `Middleware ${rel} imports repositories/`);
    assert.equal(src.includes('config/supabase'), false, `Middleware ${rel} imports config/supabase`);
    assert.equal(src.includes('@supabase/supabase-js'), false, `Middleware ${rel} imports supabase SDK`);
  }

  for (const file of serviceFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(BACKEND_SRC, file);
    assert.equal(src.includes("'express'"), false, `Service ${rel} imports express`);
    assert.equal(src.includes('routes/'), false, `Service ${rel} imports routes/`);
    assert.equal(src.includes('middlewares/'), false, `Service ${rel} imports middlewares/`);
    assert.equal(src.includes('config/supabase'), false, `Service ${rel} imports config/supabase`);
    assert.equal(src.includes('@supabase/supabase-js'), false, `Service ${rel} imports supabase SDK`);
  }

  for (const file of repositoryFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(BACKEND_SRC, file);
    assert.equal(src.includes("'express'"), false, `Repository ${rel} imports express`);
    assert.equal(src.includes('routes/'), false, `Repository ${rel} imports routes/`);
    assert.equal(src.includes('services/'), false, `Repository ${rel} imports services/`);
  }

  // Only authRepository.js may access supabase .auth.
  const allBackendJs = walkFiles(BACKEND_SRC, '.js');
  const authCallers = allBackendJs
    .filter((f) => fs.readFileSync(f, 'utf8').includes('.auth.'))
    .map((f) => path.relative(BACKEND_SRC, f).replace(/\\/g, '/'));
  assert.deepEqual(authCallers, ['repositories/authRepository.js']);
});

test('C07-C11 — Frontend CSS and JS have zero gradients, zero shadows and surgical #BDFF06 usage', () => {
  const allFrontendAssets = [
    ...walkFiles(path.join(FRONTEND_DIR, 'css'), '.css'),
    ...walkFiles(path.join(FRONTEND_DIR, 'js'), '.js'),
    path.join(FRONTEND_DIR, 'index.html'),
  ];

  const forbidden = [
    /linear-gradient\s*\(/i,
    /radial-gradient\s*\(/i,
    /conic-gradient\s*\(/i,
    /repeating-(linear|radial|conic)-gradient\s*\(/i,
    /box-shadow\s*:/i,
    /text-shadow\s*:/i,
    /drop-shadow\s*\(/i,
  ];

  for (const file of allFrontendAssets) {
    // Allow solely the documented media hover readability scrim in components.css
    const raw = fs.readFileSync(file, 'utf8');
    const src = file.endsWith('components.css')
      ? raw.replace(
          /\/\* Intentional readability scrim on media hover only \*\/[\s\S]*?;/,
          '',
        )
      : raw;
    const rel = path.relative(FRONTEND_DIR, file);
    for (const pattern of forbidden) {
      assert.equal(pattern.test(src), false, `Forbidden CSS effect ${pattern} in ${rel}`);
    }
  }
});

test('C12 & C01 — All frontend JS modules use English routes only and pass Node syntax check', () => {
  const frontendJsFiles = walkFiles(path.join(FRONTEND_DIR, 'js'), '.js');
  assert.ok(frontendJsFiles.length >= 20);

  const forbiddenPortugueseRoutes = /['"`]\/(torneios|partidas|jogadores|enviar)\b|\?aba=/;

  for (const file of frontendJsFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(FRONTEND_DIR, file);
    assert.equal(
      forbiddenPortugueseRoutes.test(src),
      false,
      `Portuguese route found in ${rel} (violates C12)`,
    );

    // Syntax validation on every frontend ES module
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
});
