import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ensureUniqueSlug,
  mapSupabaseError,
  sanitizeSearchTerm,
  slugify,
} from '../../src/repositories/repositoryUtils.js';
import { createVenueRepository } from '../../src/repositories/venueRepository.js';
import { createCreatorRepository } from '../../src/repositories/creatorRepository.js';
import { createTeamRepository } from '../../src/repositories/teamRepository.js';
import { createPlayerRepository } from '../../src/repositories/playerRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createMockSupabase(responsesQueue = []) {
  const calls = [];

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
    client: {
      from(table) {
        return makeBuilder(table);
      },
    },
  };
}

test('repositoryUtils slugifies PT-BR strings, resolves slug collisions and maps Postgres errors', async () => {
  assert.equal(slugify('Ginásio São Luís — PA'), 'ginasio-sao-luis-pa');
  assert.equal(slugify('Pivô Ágil #10'), 'pivo-agil-10');
  assert.equal(sanitizeSearchTerm('Belém%_(),'), 'Belém');

  const mock = createMockSupabase([
    {
      data: [
        { id: '1', slug: 'bielzinho-belem-pa' },
        { id: '2', slug: 'bielzinho-belem-pa-2' },
      ],
      error: null,
    },
  ]);

  const unique = await ensureUniqueSlug(mock.client, 'players', 'Bielzinho Belém PA');
  assert.equal(unique, 'bielzinho-belem-pa-3');

  assert.equal(mapSupabaseError({ code: '23505' }).statusCode, 409);
  assert.equal(mapSupabaseError({ code: '23503' }).statusCode, 409);
  assert.equal(mapSupabaseError({ code: '23514' }).statusCode, 422);
  assert.equal(mapSupabaseError({ code: '22P02' }).statusCode, 400);
});

test('venueRepository supports territorial filtering, search and CRUD with unique slug', async () => {
  const mock = createMockSupabase([
    { data: [{ id: 'v1', name: 'Arena Mangueirinho', state_code: 'PA' }], count: 1, error: null },
    { data: [], error: null },
    { data: { id: 'v2', name: 'Ginásio Novo', slug: 'ginasio-novo-belem-pa' }, error: null },
    { data: { id: 'v2' }, error: null },
  ]);

  const repo = createVenueRepository(() => mock.client);
  const list = await repo.findMany({ stateCodes: ['PA'], search: 'Mangueirinho', page: 1, limit: 10 });
  assert.equal(list.total, 1);
  assert.equal(list.items[0].name, 'Arena Mangueirinho');
  assert.equal(mock.calls[0].table, 'venues');
  assert.ok(mock.calls[0].ops.some(([op, col, vals]) => op === 'in' && col === 'state_code' && vals[0] === 'PA'));

  const created = await repo.create({ name: 'Ginásio Novo', city: 'Belém', state_code: 'PA' });
  assert.equal(created.slug, 'ginasio-novo-belem-pa');

  const removed = await repo.remove('v2');
  assert.equal(removed, true);
});

test('creatorRepository and teamRepository query Supabase tables cleanly', async () => {
  const mock = createMockSupabase([
    { data: [{ id: 'c1', name: 'Pará Futsal TV', role: 'broadcaster' }], count: 1, error: null },
    { data: [{ id: 't1', name: 'Real Pedreira Futsal', short_name: 'RPF' }], count: 1, error: null },
  ]);

  const creatorRepo = createCreatorRepository(() => mock.client);
  const teamRepo = createTeamRepository(() => mock.client);

  const creators = await creatorRepo.findMany({ stateCodes: ['PA'], role: 'broadcaster' });
  assert.equal(creators.items[0].name, 'Pará Futsal TV');
  assert.ok(mock.calls[0].ops.some(([op, col, val]) => op === 'eq' && col === 'role' && val === 'broadcaster'));

  const teams = await teamRepo.findMany({ search: 'Pedreira' });
  assert.equal(teams.items[0].short_name, 'RPF');
  assert.equal(mock.calls[1].table, 'teams');
});

test('playerRepository queries players with current_team and v_player_trophy_cabinet view', async () => {
  const mock = createMockSupabase([
    { data: { id: 'p1', nickname: 'Bielzinho', slug: 'bielzinho-belem-pa' }, error: null },
    {
      data: [
        { player_id: 'p1', tournament_name: 'Copa Belém', trophy_type: 'champion' },
        { player_id: 'p1', tournament_name: 'Copa Belém', trophy_type: 'mvp' },
      ],
      error: null,
    },
    {
      data: [{ player_id: 'p1', trophy_type: 'champion' }],
      error: null,
    },
  ]);

  const repo = createPlayerRepository(() => mock.client);

  const player = await repo.findBySlug('bielzinho-belem-pa');
  assert.equal(player.nickname, 'Bielzinho');
  assert.equal(mock.calls[0].table, 'players');

  const cabinet = await repo.findTrophyCabinetByPlayerId('p1');
  assert.equal(cabinet.length, 2);
  assert.equal(mock.calls[1].table, 'v_player_trophy_cabinet');

  const summary = await repo.findTrophiesByPlayerIds(['p1']);
  assert.equal(summary.length, 1);
  assert.equal(mock.calls[2].table, 'v_player_trophy_cabinet');
});

test('T05 repositories contain zero HTTP or service-layer references (C05)', () => {
  const repoDir = path.resolve(__dirname, '../../src/repositories');
  const files = ['venueRepository.js', 'creatorRepository.js', 'teamRepository.js', 'playerRepository.js'];

  for (const file of files) {
    const content = fs.readFileSync(path.join(repoDir, file), 'utf8');
    assert.equal(content.includes('express'), false, `${file} must not import express`);
    assert.equal(content.includes('../services/'), false, `${file} must not import services`);
    assert.equal(content.includes('../routes/'), false, `${file} must not import routes`);
  }
});
