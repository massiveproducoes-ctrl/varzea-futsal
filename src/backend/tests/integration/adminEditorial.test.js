import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { createTeamService } from '../../src/services/teamService.js';
import { createVenueService } from '../../src/services/venueService.js';
import { createCreatorService } from '../../src/services/creatorService.js';
import { createPlayerService } from '../../src/services/playerService.js';
import { createTournamentService } from '../../src/services/tournamentService.js';
import { createMatchService } from '../../src/services/matchService.js';
import { createMomentService } from '../../src/services/momentService.js';
import { createMediaService } from '../../src/services/mediaService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UUID_TEAM_1 = '30000000-0000-4000-8000-000000000001';
const UUID_TEAM_2 = '30000000-0000-4000-8000-000000000002';
const UUID_PLAYER_1 = '40000000-0000-4000-8000-000000000001';
const UUID_TOURNAMENT_1 = '50000000-0000-4000-8000-000000000001';
const UUID_CREATOR_1 = '20000000-0000-4000-8000-000000000001';
const UUID_VENUE_1 = '10000000-0000-4000-8000-000000000001';
const UUID_MATCH_1 = '70000000-0000-4000-8000-000000000001';
const UUID_MOMENT_1 = '80000000-0000-4000-8000-000000000001';

function buildEditorialSetup() {
  const createdRecords = [];
  const matchesStore = new Map();
  let entriesByTournament = new Map();
  const uploadedPublicMedia = [];

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'admin-jwt') {
        return { id: 'admin-1', email: 'admin@varzeafutsal.com', role: 'admin' };
      }
      throw AppError.unauthorized('Token inválido.');
    },
  };

  const teamService = createTeamService({
    teamRepository: {
      async findMany() { return { items: [], total: 0 }; },
      async create(p) {
        const rec = { id: UUID_TEAM_1, ...p };
        createdRecords.push({ entity: 'team', rec });
        return rec;
      },
      async update(id, p) { return { id, ...p }; },
      async remove() { return true; },
    },
  });

  const venueService = createVenueService({
    venueRepository: {
      async findMany() { return { items: [], total: 0 }; },
      async create(p) {
        const rec = { id: UUID_VENUE_1, ...p };
        createdRecords.push({ entity: 'venue', rec });
        return rec;
      },
      async update(id, p) { return { id, ...p }; },
      async remove() { return true; },
    },
  });

  const creatorService = createCreatorService({
    creatorRepository: {
      async findMany() { return { items: [], total: 0 }; },
      async create(p) {
        const rec = { id: UUID_CREATOR_1, ...p };
        createdRecords.push({ entity: 'creator', rec });
        return rec;
      },
      async update(id, p) { return { id, ...p }; },
      async remove() { return true; },
    },
  });

  const playerService = createPlayerService({
    playerRepository: {
      async findMany() { return { items: [], total: 0 }; },
      async findTrophiesByPlayerIds() { return []; },
      async create(p) {
        const rec = { id: UUID_PLAYER_1, ...p };
        createdRecords.push({ entity: 'player', rec });
        return rec;
      },
      async update(id, p) { return { id, ...p }; },
      async remove() { return true; },
    },
  });

  const tournamentService = createTournamentService({
    tournamentRepository: {
      async findMany() { return { items: [], total: 0 }; },
      async findById(id) {
        return id === UUID_TOURNAMENT_1
          ? { id, name: 'Copa Belém', start_date: '2026-08-01', end_date: '2026-08-30' }
          : null;
      },
      async create(p) {
        const rec = { id: UUID_TOURNAMENT_1, ...p };
        createdRecords.push({ entity: 'tournament', rec });
        return rec;
      },
      async update(id, p) { return { id, ...p }; },
      async remove() { return true; },
      async replaceEntries(tournamentId, entries) {
        entriesByTournament.set(tournamentId, entries);
        return entries;
      },
    },
  });

  const matchService = createMatchService({
    matchRepository: {
      async findMany() { return { items: [...matchesStore.values()], total: matchesStore.size }; },
      async findById(id) { return matchesStore.get(id) || null; },
      async create(p) {
        const rec = { id: UUID_MATCH_1, ...p };
        matchesStore.set(rec.id, rec);
        createdRecords.push({ entity: 'match', rec });
        return rec;
      },
      async update(id, p) {
        const current = matchesStore.get(id);
        if (!current) return null;
        const updated = { ...current, ...p };
        matchesStore.set(id, updated);
        return updated;
      },
      async remove(id) { return matchesStore.delete(id); },
    },
  });

  const momentService = createMomentService({
    momentRepository: {
      async findMany() { return { items: [], total: 0 }; },
      async create(p) {
        const rec = { id: UUID_MOMENT_1, ...p };
        createdRecords.push({ entity: 'moment', rec });
        return rec;
      },
      async update(id, p) { return { id, ...p }; },
      async remove() { return true; },
    },
  });

  const mediaService = createMediaService({
    storageRepository: {
      async uploadEditorialMedia({ folder, buffer, contentType }) {
        const pathOut = `${folder}/2026/11/file.png`;
        uploadedPublicMedia.push({ folder, contentType, size: buffer.length });
        return {
          path: pathOut,
          publicUrl: `https://public.supabase.local/public-media/${pathOut}`,
        };
      },
    },
  });

  const app = createApp({
    services: {
      adminAuthService,
      teamService,
      venueService,
      creatorService,
      playerService,
      tournamentService,
      matchService,
      momentService,
      mediaService,
    },
  });

  return { app, createdRecords, matchesStore, entriesByTournament, uploadedPublicMedia };
}

test('Editorial CRUD endpoints require admin auth and record data_origin = manual_curation (RF12, CA12)', async () => {
  const { app, createdRecords } = buildEditorialSetup();

  assert.equal((await request(app).post('/api/v1/admin/teams').send({})).status, 401);

  const auth = { Authorization: 'Bearer admin-jwt' };

  const teamRes = await request(app).post('/api/v1/admin/teams').set(auth).send({
    name: 'Real Pedreira Futsal',
    short_name: 'RPF',
    city: 'Belém',
    state_code: 'pa',
  });
  assert.equal(teamRes.status, 201);
  assert.equal(teamRes.body.data.data_origin, 'manual_curation');
  assert.equal(teamRes.body.data.state_code, 'PA');

  const venueRes = await request(app).post('/api/v1/admin/venues').set(auth).send({
    name: 'Arena Mangueirinho',
    city: 'Belém',
    state_code: 'PA',
  });
  assert.equal(venueRes.status, 201);

  const creatorRes = await request(app).post('/api/v1/admin/creators').set(auth).send({
    name: 'Pará Futsal TV',
    role: 'broadcaster',
    state_code: 'PA',
    external_url: 'https://www.youtube.com/@parafutsaltv',
    is_featured: true,
  });
  assert.equal(creatorRes.status, 201);

  const playerRes = await request(app).post('/api/v1/admin/players').set(auth).send({
    nickname: 'Bielzinho',
    full_name: 'Gabriel Souza',
    position: 'winger',
    city: 'Belém',
    state_code: 'PA',
  });
  assert.equal(playerRes.status, 201);

  const tournamentRes = await request(app).post('/api/v1/admin/tournaments').set(auth).send({
    name: 'Copa Belém',
    edition: '2026',
    city: 'Belém',
    state_code: 'PA',
    start_date: '2026-08-01',
    end_date: '2026-08-30',
    status: 'finished',
  });
  assert.equal(tournamentRes.status, 201);

  const momentRes = await request(app).post('/api/v1/admin/moments').set(auth).send({
    title: 'Meme da quadra',
    category: 'memes',
    external_url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    duration_seconds: 22,
    creator_id: UUID_CREATOR_1,
    is_featured: true,
  });
  assert.equal(momentRes.status, 201);
  assert.equal(momentRes.body.data.platform, 'youtube_shorts');
  assert.equal(momentRes.body.data.embed_url, 'https://www.youtube.com/embed/dQw4w9WgXcQ');

  // Every direct editorial creation stamped manual_curation
  assert.equal(createdRecords.length, 6);
  for (const item of createdRecords) {
    assert.equal(item.rec.data_origin, 'manual_curation');
  }

  // Delete check returns 204
  const delTeam = await request(app).delete(`/api/v1/admin/teams/${UUID_TEAM_1}`).set(auth);
  assert.equal(delTeam.status, 204);
});

test('PUT /api/v1/admin/tournaments/:id/entries updates podium + player_ids and blocks duplicate slots (RN03, CB08)', async () => {
  const { app, entriesByTournament } = buildEditorialSetup();
  const auth = { Authorization: 'Bearer admin-jwt' };

  const duplicateChampion = await request(app)
    .put(`/api/v1/admin/tournaments/${UUID_TOURNAMENT_1}/entries`)
    .set(auth)
    .send({
      entries: [
        { team_id: UUID_TEAM_1, placement: 'champion', player_ids: [UUID_PLAYER_1] },
        { team_id: UUID_TEAM_2, placement: 'champion', player_ids: [] },
      ],
    });
  assert.equal(duplicateChampion.status, 422);

  const ok = await request(app)
    .put(`/api/v1/admin/tournaments/${UUID_TOURNAMENT_1}/entries`)
    .set(auth)
    .send({
      entries: [
        { team_id: UUID_TEAM_1, placement: 'champion', player_ids: [UUID_PLAYER_1] },
        { team_id: UUID_TEAM_2, placement: 'runner_up', player_ids: [] },
      ],
    });
  assert.equal(ok.status, 200);
  assert.equal(entriesByTournament.get(UUID_TOURNAMENT_1).length, 2);
});

test('Admin matches enforce knockout tiebreaker (penalties OR tiebreaker_note) and live_started_at lifecycle (RN06, CB03, D10)', async () => {
  const { app } = buildEditorialSetup();
  const auth = { Authorization: 'Bearer admin-jwt' };

  // 1. Knockout draw WITHOUT penalties and WITHOUT tiebreaker_note -> 422 (CB03)
  const blockedDraw = await request(app).post('/api/v1/admin/matches').set(auth).send({
    tournament_id: UUID_TOURNAMENT_1,
    stage: 'final',
    bracket_slot: 1,
    home_team_id: UUID_TEAM_1,
    away_team_id: UUID_TEAM_2,
    home_score: 2,
    away_score: 2,
    winner_team_id: UUID_TEAM_1,
    status: 'finished',
    kickoff_at: '2026-08-30T21:00:00-03:00',
  });
  assert.equal(blockedDraw.status, 422);
  assert.match(blockedDraw.body.error.message, /pênaltis ou o critério oficial/);

  // 2. Knockout draw WITH tiebreaker_note (no penalties) -> 201 (RN06)
  const noteDraw = await request(app).post('/api/v1/admin/matches').set(auth).send({
    tournament_id: UUID_TOURNAMENT_1,
    stage: 'semifinal',
    bracket_slot: 1,
    home_team_id: UUID_TEAM_1,
    away_team_id: UUID_TEAM_2,
    home_score: 2,
    away_score: 2,
    tiebreaker_note: 'Melhor campanha na fase de grupos',
    winner_team_id: UUID_TEAM_1,
    status: 'finished',
    kickoff_at: '2026-08-23T21:00:00-03:00',
  });
  assert.equal(noteDraw.status, 201);
  assert.equal(noteDraw.body.data.live_started_at, null);

  // 3. Transition to LIVE populates live_started_at automatically (D10)
  const goLive = await request(app)
    .patch(`/api/v1/admin/matches/${UUID_MATCH_1}`)
    .set(auth)
    .send({ status: 'live', home_score: 1, away_score: 1, winner_team_id: null, tiebreaker_note: null });
  assert.equal(goLive.status, 200);
  assert.ok(goLive.body.data.live_started_at);

  // 4. Transition to finished with penalties clears live_started_at
  const finishPenalties = await request(app)
    .patch(`/api/v1/admin/matches/${UUID_MATCH_1}`)
    .set(auth)
    .send({
      status: 'finished',
      home_score: 3,
      away_score: 3,
      home_penalty_score: 5,
      away_penalty_score: 4,
      winner_team_id: UUID_TEAM_1,
    });
  assert.equal(finishPenalties.status, 200);
  assert.equal(finishPenalties.body.data.live_started_at, null);
});

test('POST /api/v1/admin/media/upload uploads image to public-media bucket (D06)', async () => {
  const { app, uploadedPublicMedia } = buildEditorialSetup();
  const auth = { Authorization: 'Bearer admin-jwt' };
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const missingFile = await request(app)
    .post('/api/v1/admin/media/upload')
    .set(auth)
    .field('folder', 'teams');
  assert.equal(missingFile.status, 422);

  const ok = await request(app)
    .post('/api/v1/admin/media/upload')
    .set(auth)
    .field('folder', 'teams')
    .attach('file', validPng, { filename: 'badge.png', contentType: 'image/png' });
  assert.equal(ok.status, 201);
  assert.match(ok.body.data.public_url, /public-media\/teams\//);
  assert.equal(uploadedPublicMedia.length, 1);
});

test('All admin routes and services strictly obey 3-layer separation (C05)', () => {
  const adminRoutesDir = path.resolve(__dirname, '../../src/routes/admin');
  for (const file of fs.readdirSync(adminRoutesDir).filter((f) => f.endsWith('.js'))) {
    const content = fs.readFileSync(path.join(adminRoutesDir, file), 'utf8');
    assert.equal(content.includes('repositories/'), false, `${file} must not import repositories`);
    assert.equal(content.includes('supabase'), false, `${file} must not import supabase`);
  }

  const servicesDir = path.resolve(__dirname, '../../src/services');
  for (const file of fs.readdirSync(servicesDir).filter((f) => f.endsWith('.js'))) {
    const content = fs.readFileSync(path.join(servicesDir, file), 'utf8');
    assert.equal(content.includes('express'), false, `${file} must not import express`);
    assert.equal(content.includes('supabase'), false, `${file} must not import supabase`);
  }
});
