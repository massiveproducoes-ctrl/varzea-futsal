import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SAMPLE_UUID = '70000000-0000-4000-8000-000000000001';
const MISSING_UUID = '70000000-0000-4000-8000-000000000099';

function createStubApp() {
  return createApp({
    services: {
      homeService: {
        async getHomeFeed(query) {
          return {
            creators: [{ id: 'c1', name: 'Pará Futsal TV', slug: 'para-futsal-tv' }],
            matches: [{ id: SAMPLE_UUID, status: 'live', effective_state_code: 'PA' }],
            moments: [{ id: 'mom1', category: 'memes', title: 'Torcida invadindo' }],
            filters: query,
          };
        },
      },
      tournamentService: {
        async listTournaments(query) {
          return {
            items: [{ id: 't1', name: 'Copa Belém', slug: 'copa-belem-2026', state_code: 'PA' }],
            meta: { pagination: { page: query.page, limit: query.limit, total: 1 } },
          };
        },
        async getTournamentBySlug(slug) {
          if (slug !== 'copa-belem-2026') throw AppError.notFound('Torneio não encontrado.');
          return {
            id: 't1',
            slug,
            name: 'Copa Belém',
            venue: { id: 'v1', name: 'Arena Mangueirinho' },
            venues: [
              { id: 'v1', name: 'Arena Mangueirinho' },
              { id: 'v2', name: 'Ginásio Almir Gabriel' },
            ],
            broadcaster: { id: 'c1', name: 'Pará Futsal TV' },
            broadcasters: [
              { id: 'c1', name: 'Pará Futsal TV' },
              { id: 'c2', name: 'Voz da Quadra PA' },
            ],
            podium: { champion: { team: { name: 'Real Pedreira' }, players: [] } },
            awards: { top_scorer: null, mvp: null },
            knockout_bracket: [],
            group_matches: [],
            moments: [],
          };
        },
      },
      matchService: {
        async listMatches(query) {
          return {
            items: [{ id: SAMPLE_UUID, status: 'finished', effective_state_code: 'PA' }],
            meta: { pagination: { page: query.page, limit: query.limit, total: 1 } },
          };
        },
        async getMatchById(id) {
          if (id !== SAMPLE_UUID) throw AppError.notFound('Partida não encontrada.');
          return {
            id,
            status: 'finished',
            is_knockout: false,
            moments: [],
            summary: { notes: null, events: [], broadcaster: null },
            bracket: null,
          };
        },
      },
      playerService: {
        async listPlayers(query) {
          return {
            items: [{ id: 'p1', nickname: 'Bielzinho', slug: 'bielzinho-belem-pa', city: 'Belém', state_code: 'PA' }],
            meta: { pagination: { page: query.page, limit: query.limit, total: 1 } },
          };
        },
        async getPlayerBySlug(slug) {
          if (slug !== 'bielzinho-belem-pa') throw AppError.notFound('Jogador não encontrado.');
          return {
            id: 'p1',
            slug,
            nickname: 'Bielzinho',
            trophy_cabinet: { summary: { champion: 2, runner_up: 0, top_scorer: 1, mvp: 1, total: 4 }, items: [] },
            moments: [],
          };
        },
      },
      creatorService: {
        async listCreators(query) {
          return {
            items: [{ id: 'c1', name: 'Pará Futsal TV', slug: 'para-futsal-tv' }],
            meta: { pagination: { page: query.page, limit: query.limit, total: 1 } },
          };
        },
        async getCreatorBySlug(slug) {
          if (slug !== 'para-futsal-tv') throw AppError.notFound('Criador ou canal não encontrado.');
          return { id: 'c1', slug, name: 'Pará Futsal TV', tournaments: [], moments: [] };
        },
      },
      venueService: {
        async listVenues(query) {
          return {
            items: [{ id: 'v1', name: 'Arena Mangueirinho', slug: 'arena-mangueirinho-belem-pa' }],
            meta: { pagination: { page: query.page, limit: query.limit, total: 1 } },
          };
        },
        async getVenueBySlug(slug) {
          if (slug !== 'arena-mangueirinho-belem-pa') throw AppError.notFound('Ginásio não encontrado.');
          return { id: 'v1', slug, name: 'Arena Mangueirinho', tournaments: [], matches: [] };
        },
      },
      momentService: {
        async listMoments(query) {
          return {
            items: [{ id: SAMPLE_UUID, category: 'memes', title: 'Meme da quadra' }],
            meta: { pagination: { page: query.page, limit: query.limit, total: 1 } },
          };
        },
        async getMomentById(id) {
          if (id !== SAMPLE_UUID) throw AppError.notFound('Vídeo não encontrado.');
          return { id, category: 'memes', title: 'Meme da quadra' };
        },
      },
    },
  });
}

test('GET /api/v1/home validates region/category and returns 200 or 400 in PT-BR without login', async () => {
  const app = createStubApp();

  const ok = await request(app).get('/api/v1/home?region=pa&momentCategory=memes');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.filters.region, 'PA');
  assert.equal(ok.body.data.filters.momentCategory, 'memes');
  assert.equal(ok.body.data.creators.length, 1);

  const bad = await request(app).get('/api/v1/home?region=INVALID');
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'BAD_REQUEST');
  assert.match(bad.body.error.details[0].message, /Filtro regional inválido/);
});

test('GET /api/v1/tournaments and /:slug return aggregated venues/broadcasters (RF05), 400 and 404', async () => {
  const app = createStubApp();

  const list = await request(app).get('/api/v1/tournaments?region=PA&status=finished');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.meta.pagination.total, 1);

  const detail = await request(app).get('/api/v1/tournaments/copa-belem-2026');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.venues.length, 2);
  assert.equal(detail.body.data.broadcasters.length, 2);

  const missing = await request(app).get('/api/v1/tournaments/nao-existe');
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error.message, 'Torneio não encontrado.');

  const badStatus = await request(app).get('/api/v1/tournaments?status=invalido');
  assert.equal(badStatus.status, 400);
});

test('GET /api/v1/matches and /:id enforce UUID validation (400), 200 and 404', async () => {
  const app = createStubApp();

  const list = await request(app).get('/api/v1/matches?region=NE&status=live');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);

  const ok = await request(app).get(`/api/v1/matches/${SAMPLE_UUID}`);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.bracket, null);

  const badId = await request(app).get('/api/v1/matches/not-a-uuid');
  assert.equal(badId.status, 400);
  assert.equal(badId.body.error.code, 'BAD_REQUEST');

  const notFound = await request(app).get(`/api/v1/matches/${MISSING_UUID}`);
  assert.equal(notFound.status, 404);
});

test('GET /api/v1/players, /creators, /venues and /moments (list & detail) return 200, 400 and 404', async () => {
  const app = createStubApp();

  // Players
  assert.equal((await request(app).get('/api/v1/players?region=PA&search=Biel')).status, 200);
  const playerOk = await request(app).get('/api/v1/players/bielzinho-belem-pa');
  assert.equal(playerOk.status, 200);
  assert.equal(playerOk.body.data.trophy_cabinet.summary.total, 4);
  assert.equal((await request(app).get('/api/v1/players/inexistente')).status, 404);

  // Creators
  assert.equal((await request(app).get('/api/v1/creators?region=PA&role=broadcaster')).status, 200);
  assert.equal((await request(app).get('/api/v1/creators?role=unknown')).status, 400);
  const creatorOk = await request(app).get('/api/v1/creators/para-futsal-tv');
  assert.equal(creatorOk.status, 200);
  assert.equal(creatorOk.body.data.name, 'Pará Futsal TV');
  assert.equal((await request(app).get('/api/v1/creators/inexistente')).status, 404);

  // Venues
  assert.equal((await request(app).get('/api/v1/venues?region=PA')).status, 200);
  const venueOk = await request(app).get('/api/v1/venues/arena-mangueirinho-belem-pa');
  assert.equal(venueOk.status, 200);
  assert.equal(venueOk.body.data.name, 'Arena Mangueirinho');
  assert.equal((await request(app).get('/api/v1/venues/inexistente')).status, 404);

  // Moments
  assert.equal((await request(app).get('/api/v1/moments?category=memes&region=NE')).status, 200);
  assert.equal((await request(app).get('/api/v1/moments?category=banter')).status, 400);
  assert.equal((await request(app).get(`/api/v1/moments/${SAMPLE_UUID}`)).status, 200);
  assert.equal((await request(app).get('/api/v1/moments/invalid-id')).status, 400);
  assert.equal((await request(app).get(`/api/v1/moments/${MISSING_UUID}`)).status, 404);
});

test('Public route files never import repositories or Supabase directly (C05)', () => {
  const routesDir = path.resolve(__dirname, '../../src/routes');
  const files = fs.readdirSync(routesDir).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const content = fs.readFileSync(path.join(routesDir, file), 'utf8');
    assert.equal(content.includes('../repositories/'), false, `${file} must not import repositories`);
    assert.equal(content.includes('supabase'), false, `${file} must not import supabase`);
  }
});
