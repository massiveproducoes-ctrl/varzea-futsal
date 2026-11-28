import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHomeService } from '../../src/services/homeService.js';
import { createTournamentService } from '../../src/services/tournamentService.js';
import { createMatchService } from '../../src/services/matchService.js';
import { createPlayerService } from '../../src/services/playerService.js';
import { createCreatorService } from '../../src/services/creatorService.js';
import { createVenueService } from '../../src/services/venueService.js';
import { createMomentService, resolveVideoEmbed } from '../../src/services/momentService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('homeService applies deterministic ordering for creators, matches and moments (CA01, CA02)', async () => {
  let capturedMomentStateCodes = null;
  let capturedMatchRegion = null;

  const service = createHomeService({
    creatorRepository: {
      async findAllForHome() {
        return [
          { id: 'c1', name: 'Zeta Canal', is_featured: false },
          { id: 'c2', name: 'Beta Canal', is_featured: true },
          { id: 'c3', name: 'Alfa Canal', is_featured: true },
          { id: 'c4', name: 'Recente Não Destaque', is_featured: false },
        ];
      },
    },
    momentRepository: {
      async findLatestPublishedAtByCreator() {
        return new Map([
          ['c2', '2026-11-28T10:00:00Z'],
          ['c3', '2026-11-27T10:00:00Z'],
          ['c4', '2026-11-28T12:00:00Z'],
        ]);
      },
      async findMany({ stateCodes }) {
        capturedMomentStateCodes = stateCodes;
        return {
          items: [
            { id: 'm1', is_featured: false, published_at: '2026-11-28T12:00:00Z' },
            { id: 'm2', is_featured: true, published_at: '2026-11-27T08:00:00Z' },
            { id: 'm3', is_featured: true, published_at: '2026-11-28T09:00:00Z' },
          ],
          total: 3,
        };
      },
    },
    matchRepository: {
      async findForHome({ regionGroup }) {
        capturedMatchRegion = regionGroup;
        return [
          { id: 'g-sched-late', status: 'scheduled', is_knockout: false, kickoff_at: '2026-12-10T20:00:00Z' },
          { id: 'g-group-fin', status: 'finished', is_knockout: false, kickoff_at: '2026-11-28T09:00:00Z' },
          { id: 'g-live', status: 'live', is_knockout: true, kickoff_at: '2026-11-28T11:00:00Z' },
          { id: 'g-final-fin', status: 'finished', is_knockout: true, kickoff_at: '2026-11-26T20:00:00Z' },
          { id: 'g-sched-soon', status: 'scheduled', is_knockout: false, kickoff_at: '2026-11-29T20:00:00Z' },
        ];
      },
    },
  });

  const feed = await service.getHomeFeed({ region: 'NE', momentCategory: 'memes' });

  // Territorial filter propagation (CA02)
  assert.equal(capturedMatchRegion, 'NE');
  assert.equal(capturedMomentStateCodes.length, 9);
  assert.ok(capturedMomentStateCodes.includes('CE'));

  // Creators: featured first (c2 newer than c3), then non-featured by recency (c4 before c1)
  assert.deepEqual(
    feed.creators.map((c) => c.id),
    ['c2', 'c3', 'c4', 'c1'],
  );

  // Matches: LIVE -> knockout finished -> regular finished -> scheduled ASC
  assert.deepEqual(
    feed.matches.map((m) => m.id),
    ['g-live', 'g-final-fin', 'g-group-fin', 'g-sched-soon', 'g-sched-late'],
  );

  // Moments: featured newest first, then non-featured
  assert.deepEqual(
    feed.moments.map((m) => m.id),
    ['m3', 'm2', 'm1'],
  );
});

test('tournamentService aggregates distinct venues and broadcasters and builds podium/bracket (RF05, CB05)', async () => {
  const service = createTournamentService({
    tournamentRepository: {
      async findBySlug(slug) {
        assert.equal(slug, 'copa-belem-2026');
        return {
          id: 't1',
          name: 'Copa Belém',
          edition: '2026',
          slug,
          status: 'finished',
          venue: { id: 'v1', name: 'Arena Mangueirinho' },
          broadcaster: { id: 'c1', name: 'Pará Futsal TV' },
          top_scorer: { id: 'p1', nickname: 'Bielzinho' },
          top_scorer_goals: 14,
          mvp: null, // optional missing field (CB05)
        };
      },
      async findEntriesByTournamentId() {
        return [
          {
            id: 'e1',
            placement: 'champion',
            team: { id: 'tm1', name: 'Real Pedreira' },
            players: [{ id: 'p1', nickname: 'Bielzinho' }],
          },
        ];
      },
    },
    matchRepository: {
      async findByTournamentId() {
        return [
          {
            id: 'm-final',
            stage: 'final',
            bracket_slot: 1,
            is_knockout: true,
            venue: { id: 'v1', name: 'Arena Mangueirinho' },
            broadcaster: { id: 'c1', name: 'Pará Futsal TV' },
          },
          {
            id: 'm-semi',
            stage: 'semifinal',
            bracket_slot: 1,
            is_knockout: true,
            venue: { id: 'v2', name: 'Ginásio Almir Gabriel' },
            broadcaster: { id: 'c2', name: 'Voz da Quadra PA' },
          },
          {
            id: 'm-group',
            stage: 'group',
            bracket_slot: null,
            is_knockout: false,
            venue: { id: 'v2', name: 'Ginásio Almir Gabriel' },
            broadcaster: null,
          },
        ];
      },
    },
    momentRepository: {
      async findMany() {
        return { items: [{ id: 'mom1', title: 'Golaço' }], total: 1 };
      },
    },
  });

  const detail = await service.getTournamentBySlug('copa-belem-2026');
  assert.equal(detail.podium.champion.team.name, 'Real Pedreira');
  assert.equal(detail.podium.runner_up, null);
  assert.equal(detail.awards.top_scorer.goals, 14);
  assert.equal(detail.awards.mvp, null);
  assert.deepEqual(
    detail.venues.map((v) => v.id),
    ['v1', 'v2'],
  );
  assert.deepEqual(
    detail.broadcasters.map((b) => b.id),
    ['c1', 'c2'],
  );
  assert.deepEqual(
    detail.knockout_bracket.map((s) => s.stage),
    ['semifinal', 'final'],
  );
  assert.equal(detail.group_matches.length, 1);
  assert.equal(detail.moments.length, 1);
});

test('matchService returns bracket for knockout matches and null for group/standalone matches (CA05, CB09)', async () => {
  let bracketLookupCount = 0;

  const service = createMatchService({
    matchRepository: {
      async findById(id) {
        if (id === 'knockout-1') {
          return {
            id,
            tournament_id: 't1',
            stage: 'final',
            is_knockout: true,
            summary_notes: 'Final emocionante',
            summary_events: [{ minute: '10', type: 'goal', player: 'Bielzinho' }],
            broadcaster: { id: 'c1', name: 'Pará Futsal TV' },
          };
        }
        return {
          id,
          tournament_id: null,
          stage: 'friendly',
          is_knockout: false,
          summary_notes: null,
          summary_events: [],
          broadcaster: null,
        };
      },
      async findByTournamentId() {
        bracketLookupCount += 1;
        return [{ id: 'knockout-1', stage: 'final', bracket_slot: 1, is_knockout: true }];
      },
    },
    momentRepository: {
      async findMany() {
        return { items: [], total: 0 };
      },
    },
  });

  const knockout = await service.getMatchById('knockout-1');
  assert.equal(knockout.is_knockout, true);
  assert.equal(knockout.bracket.current_match_id, 'knockout-1');
  assert.equal(knockout.bracket.stages.length, 1);
  assert.equal(bracketLookupCount, 1);

  const standalone = await service.getMatchById('friendly-1');
  assert.equal(standalone.is_knockout, false);
  assert.equal(standalone.bracket, null);
  assert.equal(bracketLookupCount, 1); // did not query bracket for standalone match
});

test('playerService computes automatic Trophy Cabinet summary across multiple teams (RN03, CA06)', async () => {
  const service = createPlayerService({
    playerRepository: {
      async findBySlug() {
        return { id: 'p1', nickname: 'Bielzinho', city: 'Belém', state_code: 'PA' };
      },
      async findTrophyCabinetByPlayerId() {
        return [
          { tournament_name: 'Copa Belém', trophy_type: 'champion', team_name: 'Real Pedreira' },
          { tournament_name: 'Supercopa Norte', trophy_type: 'champion', team_name: 'Estrela de Ananindeua' },
          { tournament_name: 'Copa Belém', trophy_type: 'top_scorer', team_name: null },
          { tournament_name: 'Copa Belém', trophy_type: 'mvp', team_name: null },
        ];
      },
    },
    momentRepository: {
      async findMany() {
        return { items: [{ id: 'mom1', title: 'Cavadinha' }], total: 1 };
      },
    },
  });

  const passport = await service.getPlayerBySlug('bielzinho-belem-pa');
  assert.deepEqual(passport.trophy_cabinet.summary, {
    champion: 2,
    runner_up: 0,
    top_scorer: 1,
    mvp: 1,
    total: 4,
  });
  assert.equal(passport.trophy_cabinet.items.length, 4);
  assert.equal(passport.moments.length, 1);
});

test('momentService resolves YouTube Shorts, TikTok and Instagram Reels fallback cleanly (D08, CA03)', async () => {
  assert.deepEqual(resolveVideoEmbed('https://www.youtube.com/shorts/dQw4w9WgXcQ'), {
    platform: 'youtube_shorts',
    embed_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
  });

  assert.deepEqual(
    resolveVideoEmbed('https://www.tiktok.com/@manausvarzeaclips/video/7300000000000000001'),
    {
      platform: 'tiktok',
      embed_url: 'https://www.tiktok.com/embed/v2/7300000000000000001',
    },
  );

  assert.deepEqual(resolveVideoEmbed('https://www.instagram.com/reel/C0VarzeaFutsal01/'), {
    platform: 'instagram_reels',
    embed_url: null,
  });

  const service = createMomentService({
    momentRepository: {
      async findById() {
        return null;
      },
    },
  });

  await assert.rejects(
    () => service.getMomentById('missing'),
    (err) => err.statusCode === 404 && err.message === 'Vídeo não encontrado.',
  );
});

test('creatorService and venueService return detail views and PT-BR 404 errors', async () => {
  const creatorSvc = createCreatorService({
    creatorRepository: {
      async findBySlug(slug) {
        return slug === 'para-futsal-tv' ? { id: 'c1', name: 'Pará Futsal TV' } : null;
      },
    },
    tournamentRepository: {
      async findByBroadcasterId() {
        return [{ id: 't1', name: 'Copa Belém' }];
      },
    },
    momentRepository: {
      async findMany() {
        return { items: [{ id: 'mom1' }], total: 1 };
      },
    },
  });

  const creator = await creatorSvc.getCreatorBySlug('para-futsal-tv');
  assert.equal(creator.tournaments.length, 1);
  assert.equal(creator.moments.length, 1);
  await assert.rejects(() => creatorSvc.getCreatorBySlug('missing'), (e) => e.statusCode === 404);

  const venueSvc = createVenueService({
    venueRepository: {
      async findBySlug(slug) {
        return slug === 'arena-mangueirinho' ? { id: 'v1', name: 'Arena Mangueirinho' } : null;
      },
    },
    tournamentRepository: {
      async findByVenueId() {
        return [{ id: 't1', name: 'Copa Belém' }];
      },
    },
    matchRepository: {
      async findMany() {
        return { items: [{ id: 'm1' }], total: 1 };
      },
    },
  });

  const venue = await venueSvc.getVenueBySlug('arena-mangueirinho');
  assert.equal(venue.tournaments.length, 1);
  assert.equal(venue.matches.length, 1);
  await assert.rejects(() => venueSvc.getVenueBySlug('missing'), (e) => e.statusCode === 404);
});

test('T07 services contain zero HTTP or direct Supabase references (C05)', () => {
  const svcDir = path.resolve(__dirname, '../../src/services');
  const files = [
    'homeService.js',
    'tournamentService.js',
    'matchService.js',
    'playerService.js',
    'creatorService.js',
    'venueService.js',
    'momentService.js',
  ];

  for (const file of files) {
    const content = fs.readFileSync(path.join(svcDir, file), 'utf8');
    assert.equal(content.includes('express'), false, `${file} must not import express`);
    assert.equal(content.includes('supabase'), false, `${file} must not import supabase`);
    assert.equal(content.includes('../routes/'), false, `${file} must not import routes`);
  }
});
