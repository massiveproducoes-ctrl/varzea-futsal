import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTournamentRepository } from '../../src/repositories/tournamentRepository.js';
import { createMatchRepository } from '../../src/repositories/matchRepository.js';
import { createMomentRepository } from '../../src/repositories/momentRepository.js';
import { createSubmissionRepository } from '../../src/repositories/submissionRepository.js';
import {
  PUBLIC_MEDIA_BUCKET,
  SUBMISSION_PROOFS_BUCKET,
  createStorageRepository,
} from '../../src/repositories/storageRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createMockSupabase(responsesQueue = [], storageOverrides = {}) {
  const calls = [];
  const storageCalls = [];

  function makeBuilder(table) {
    const ops = [];
    const builder = {
      select(...args) { ops.push(['select', args]); return builder; },
      insert(payload) { ops.push(['insert', payload]); return builder; },
      update(payload) { ops.push(['update', payload]); return builder; },
      delete() { ops.push(['delete']); return builder; },
      eq(col, val) { ops.push(['eq', col, val]); return builder; },
      neq(col, val) { ops.push(['neq', col, val]); return builder; },
      in(col, vals) { ops.push(['in', col, vals]); return builder; },
      like(col, pat) { ops.push(['like', col, pat]); return builder; },
      or(expr) { ops.push(['or', expr]); return builder; },
      order(col, opts) { ops.push(['order', col, opts]); return builder; },
      range(from, to) { ops.push(['range', from, to]); return builder; },
      limit(n) { ops.push(['limit', n]); return builder; },
      single() { ops.push(['single']); return builder; },
      maybeSingle() { ops.push(['maybeSingle']); return builder; },
      then(resolve, reject) {
        calls.push({ table, ops });
        const next = responsesQueue.shift() ?? { data: [], count: 0, error: null };
        return Promise.resolve(next).then(resolve, reject);
      },
    };
    return builder;
  }

  return {
    calls,
    storageCalls,
    client: {
      from(table) {
        return makeBuilder(table);
      },
      storage: {
        from(bucket) {
          return {
            async upload(objectPath, buffer, options) {
              storageCalls.push({ action: 'upload', bucket, objectPath, options, size: buffer.length });
              return storageOverrides.upload?.(bucket, objectPath) ?? { data: { path: objectPath }, error: null };
            },
            async createSignedUrl(objectPath, expiresIn) {
              storageCalls.push({ action: 'createSignedUrl', bucket, objectPath, expiresIn });
              return storageOverrides.createSignedUrl?.(bucket, objectPath, expiresIn) ?? {
                data: { signedUrl: `https://signed.supabase.local/${bucket}/${objectPath}?exp=${expiresIn}` },
                error: null,
              };
            },
            getPublicUrl(objectPath) {
              storageCalls.push({ action: 'getPublicUrl', bucket, objectPath });
              return {
                data: { publicUrl: `https://public.supabase.local/${bucket}/${objectPath}` },
              };
            },
            async remove(paths) {
              storageCalls.push({ action: 'remove', bucket, paths });
              return { data: [], error: null };
            },
          };
        },
      },
    },
  };
}

test('tournamentRepository replaces podium entries and edition players cleanly (D07)', async () => {
  const mock = createMockSupabase([
    { data: null, error: null }, // delete existing entries
    {
      data: [
        { id: 'e1', team_id: 'tm1', placement: 'champion' },
        { id: 'e2', team_id: 'tm2', placement: 'runner_up' },
      ],
      error: null,
    }, // insert tournament_entries
    { data: null, error: null }, // insert tournament_entry_players
    {
      data: [
        {
          id: 'e1',
          tournament_id: 't1',
          team_id: 'tm1',
          placement: 'champion',
          team: { id: 'tm1', name: 'Real Pedreira Futsal' },
          entry_players: [{ player: { id: 'p1', nickname: 'Bielzinho' } }],
        },
      ],
      error: null,
    }, // findEntriesByTournamentId
  ]);

  const repo = createTournamentRepository(() => mock.client);
  const result = await repo.replaceEntries('t1', [
    { team_id: 'tm1', placement: 'champion', player_ids: ['p1', 'p1'] },
    { team_id: 'tm2', placement: 'runner_up', player_ids: [] },
  ]);

  assert.equal(mock.calls[0].table, 'tournament_entries');
  assert.equal(mock.calls[1].table, 'tournament_entries');
  assert.equal(mock.calls[2].table, 'tournament_entry_players');
  const insertedPlayers = mock.calls[2].ops.find(([op]) => op === 'insert')[1];
  assert.equal(insertedPlayers.length, 1); // deduplicated player_ids
  assert.equal(result[0].players[0].nickname, 'Bielzinho');
});

test('matchRepository reads v_matches_enriched and hydrates related teams, venues, creators and tournaments', async () => {
  const mock = createMockSupabase([
    {
      data: [
        {
          id: 'm1',
          tournament_id: 't1',
          home_team_id: 'tm1',
          away_team_id: 'tm2',
          winner_team_id: 'tm1',
          venue_id: 'v1',
          broadcaster_creator_id: 'c1',
          effective_state_code: 'PA',
          region_group: 'PA',
          is_knockout: true,
          is_live_stale: false,
        },
      ],
      count: 1,
      error: null,
    },
    { data: [{ id: 'tm1', name: 'Real Pedreira' }, { id: 'tm2', name: 'Unidos' }], error: null },
    { data: [{ id: 'v1', name: 'Arena Mangueirinho' }], error: null },
    { data: [{ id: 'c1', name: 'Pará Futsal TV' }], error: null },
    { data: [{ id: 't1', name: 'Copa Belém' }], error: null },
  ]);

  const repo = createMatchRepository(() => mock.client);
  const list = await repo.findMany({ regionGroup: 'PA', status: 'finished' });

  assert.equal(mock.calls[0].table, 'v_matches_enriched');
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].home_team.name, 'Real Pedreira');
  assert.equal(list.items[0].venue.name, 'Arena Mangueirinho');
  assert.equal(list.items[0].broadcaster.name, 'Pará Futsal TV');
  assert.equal(list.items[0].tournament.name, 'Copa Belém');
});

test('momentRepository filters available moments and computes latest published_at by creator', async () => {
  const mock = createMockSupabase([
    {
      data: [{ id: 'mom1', category: 'memes', is_available: true }],
      count: 1,
      error: null,
    },
    {
      data: [
        { creator_id: 'c1', published_at: '2026-11-28T10:00:00Z' },
        { creator_id: 'c1', published_at: '2026-11-27T10:00:00Z' },
        { creator_id: 'c2', published_at: '2026-11-26T10:00:00Z' },
      ],
      error: null,
    },
  ]);

  const repo = createMomentRepository(() => mock.client);
  const list = await repo.findMany({ category: 'memes', onlyAvailable: true });
  assert.equal(list.items[0].category, 'memes');
  assert.ok(mock.calls[0].ops.some(([op, col, val]) => op === 'eq' && col === 'is_available' && val === true));

  const latestMap = await repo.findLatestPublishedAtByCreator();
  assert.equal(latestMap.get('c1'), '2026-11-28T10:00:00Z');
  assert.equal(latestMap.get('c2'), '2026-11-26T10:00:00Z');
});

test('submissionRepository filters queue by status, submissionType and dataOrigin', async () => {
  const mock = createMockSupabase([
    {
      data: [{ id: 's1', status: 'pending', submission_type: 'match_result', data_origin: 'community_submission' }],
      count: 1,
      error: null,
    },
    { data: null, count: 3, error: null },
  ]);

  const repo = createSubmissionRepository(() => mock.client);
  const queue = await repo.findMany({
    status: 'pending',
    submissionType: 'match_result',
    dataOrigin: 'community_submission',
  });
  assert.equal(queue.total, 1);
  assert.ok(mock.calls[0].ops.some(([op, col, val]) => op === 'eq' && col === 'data_origin' && val === 'community_submission'));

  const pendingCount = await repo.countByStatus('pending');
  assert.equal(pendingCount, 3);
});

test('storageRepository isolates submission-proofs with 300s Signed URLs and uploads public-media (D06)', async () => {
  const mock = createMockSupabase();
  const repo = createStorageRepository(() => mock.client);

  const proofUpload = await repo.uploadProofImage({
    buffer: Buffer.from('png-bytes'),
    contentType: 'image/png',
  });
  assert.match(proofUpload.path, /^proofs\/\d{4}\/\d{2}\/.+\.png$/);
  assert.equal(mock.storageCalls[0].bucket, SUBMISSION_PROOFS_BUCKET);

  const signed = await repo.createProofSignedUrl(proofUpload.path);
  assert.equal(signed.expiresIn, 300);
  assert.equal(mock.storageCalls[1].bucket, SUBMISSION_PROOFS_BUCKET);
  assert.ok(signed.signedUrl.includes(SUBMISSION_PROOFS_BUCKET));

  await assert.rejects(
    () => repo.createProofSignedUrl('../secret.png'),
    (err) => err.statusCode === 400,
  );

  const editorial = await repo.uploadEditorialMedia({
    folder: 'teams',
    buffer: Buffer.from('webp-bytes'),
    contentType: 'image/webp',
  });
  assert.equal(mock.storageCalls[2].bucket, PUBLIC_MEDIA_BUCKET);
  assert.ok(editorial.publicUrl.includes(PUBLIC_MEDIA_BUCKET));

  await assert.rejects(
    () =>
      repo.uploadEditorialMedia({
        folder: 'invalid-folder',
        buffer: Buffer.from('x'),
        contentType: 'image/png',
      }),
    (err) => err.statusCode === 400,
  );
});

test('T06 repositories contain zero HTTP or service-layer references (C05)', () => {
  const repoDir = path.resolve(__dirname, '../../src/repositories');
  const files = [
    'tournamentRepository.js',
    'matchRepository.js',
    'momentRepository.js',
    'submissionRepository.js',
    'storageRepository.js',
  ];

  for (const file of files) {
    const content = fs.readFileSync(path.join(repoDir, file), 'utf8');
    assert.equal(content.includes('express'), false, `${file} must not import express`);
    assert.equal(content.includes('../services/'), false, `${file} must not import services`);
    assert.equal(content.includes('../routes/'), false, `${file} must not import routes`);
  }
});
