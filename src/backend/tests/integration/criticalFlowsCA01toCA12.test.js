import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { stateToRegionFilter } from '../../src/constants/regions.js';
import { createHomeService } from '../../src/services/homeService.js';
import { createTournamentService } from '../../src/services/tournamentService.js';
import { createMatchService } from '../../src/services/matchService.js';
import { createPlayerService } from '../../src/services/playerService.js';
import { createCreatorService } from '../../src/services/creatorService.js';
import { createVenueService } from '../../src/services/venueService.js';
import { createMomentService } from '../../src/services/momentService.js';
import { createSubmissionService } from '../../src/services/submissionService.js';
import { createAdminDashboardService } from '../../src/services/adminDashboardService.js';
import { createTeamService } from '../../src/services/teamService.js';
import { createMediaService } from '../../src/services/mediaService.js';

const IDS = {
  venuePA: '10000000-0000-4000-8000-000000000001',
  venuePA2: '10000000-0000-4000-8000-000000000002',
  venueCE: '10000000-0000-4000-8000-000000000006',
  venueTO: '10000000-0000-4000-8000-000000000007',
  creatorPA: '20000000-0000-4000-8000-000000000001',
  creatorPA2: '20000000-0000-4000-8000-000000000002',
  team1: '30000000-0000-4000-8000-000000000001',
  team2: '30000000-0000-4000-8000-000000000002',
  player1: '40000000-0000-4000-8000-000000000001',
  player2: '40000000-0000-4000-8000-000000000002',
  tournamentPA: '50000000-0000-4000-8000-000000000001',
  matchFinal: '70000000-0000-4000-8000-000000000001',
  matchStandalone: '70000000-0000-4000-8000-000000000008',
  matchStaleLive: '70000000-0000-4000-8000-000000000006',
};

function createInMemoryPortalApp() {
  const db = {
    venues: [
      { id: IDS.venuePA, name: 'Arena Mangueirinho', slug: 'arena-mangueirinho-belem-pa', city: 'Belém', state_code: 'PA' },
      { id: IDS.venuePA2, name: 'Ginásio Almir Gabriel', slug: 'ginasio-almir-gabriel-ananindeua-pa', city: 'Ananindeua', state_code: 'PA' },
      { id: IDS.venueCE, name: 'Ginásio Paulo Sarasate', slug: 'ginasio-paulo-sarasate-fortaleza-ce', city: 'Fortaleza', state_code: 'CE' },
      { id: IDS.venueTO, name: 'Ginásio Ayrton Senna', slug: 'ginasio-ayrton-senna-palmas-to', city: 'Palmas', state_code: 'TO' },
    ],
    creators: [
      { id: IDS.creatorPA, name: 'Pará Futsal TV', slug: 'para-futsal-tv', role: 'broadcaster', city: 'Belém', state_code: 'PA', external_url: 'https://youtube.com/@parafutsaltv', is_featured: true },
      { id: IDS.creatorPA2, name: 'Voz da Quadra PA', slug: 'voz-da-quadra-pa', role: 'narrator', city: 'Castanhal', state_code: 'PA', external_url: 'https://instagram.com/vozdaquadrapa', is_featured: false },
    ],
    teams: [
      { id: IDS.team1, name: 'Real Pedreira Futsal', short_name: 'RPF', slug: 'real-pedreira', city: 'Belém', state_code: 'PA' },
      { id: IDS.team2, name: 'Unidos da Cabanagem', short_name: 'UDC', slug: 'unidos-cabanagem', city: 'Belém', state_code: 'PA' },
    ],
    players: [
      { id: IDS.player1, nickname: 'Bielzinho', full_name: 'Gabriel Souza', slug: 'bielzinho-belem-pa', position: 'winger', city: 'Belém', state_code: 'PA', current_team_id: IDS.team1 },
      { id: IDS.player2, nickname: 'Bielzinho', full_name: 'Gabriel Lima', slug: 'bielzinho-manaus-am', position: 'pivot', city: 'Manaus', state_code: 'AM', current_team_id: IDS.team2 },
    ],
    tournaments: [
      {
        id: IDS.tournamentPA,
        name: 'Copa Belém de Várzea',
        edition: '2026',
        slug: 'copa-belem-2026',
        city: 'Belém',
        state_code: 'PA',
        start_date: '2026-08-01',
        end_date: '2026-08-30',
        status: 'finished',
        venue_id: IDS.venuePA,
        broadcaster_creator_id: IDS.creatorPA,
        top_scorer_player_id: IDS.player1,
        top_scorer_goals: 14,
        mvp_player_id: IDS.player1,
      },
    ],
    entries: [
      { id: 'e1', tournament_id: IDS.tournamentPA, team_id: IDS.team1, placement: 'champion', player_ids: [IDS.player1] },
      { id: 'e2', tournament_id: IDS.tournamentPA, team_id: IDS.team2, placement: 'runner_up', player_ids: [IDS.player2] },
    ],
    matches: [
      {
        id: IDS.matchFinal,
        tournament_id: IDS.tournamentPA,
        stage: 'final',
        bracket_slot: 1,
        home_team_id: IDS.team1,
        away_team_id: IDS.team2,
        home_score: 3,
        away_score: 3,
        home_penalty_score: 5,
        away_penalty_score: 4,
        tiebreaker_note: null,
        winner_team_id: IDS.team1,
        status: 'finished',
        live_started_at: null,
        kickoff_at: '2026-08-30T21:00:00Z',
        venue_id: IDS.venuePA2,
        broadcaster_creator_id: IDS.creatorPA2,
        fallback_state_code: 'PA',
        summary_notes: 'Final decidida nos pênaltis.',
        summary_events: [{ minute: '12', type: 'goal', team: 'home', player: 'Bielzinho' }],
      },
      {
        id: IDS.matchStandalone,
        tournament_id: null,
        stage: 'friendly',
        bracket_slot: null,
        home_team_id: IDS.team1,
        away_team_id: IDS.team2,
        home_score: 6,
        away_score: 5,
        home_penalty_score: null,
        away_penalty_score: null,
        tiebreaker_note: null,
        winner_team_id: IDS.team1,
        status: 'finished',
        live_started_at: null,
        kickoff_at: '2026-10-18T20:00:00Z',
        venue_id: IDS.venueTO,
        broadcaster_creator_id: IDS.creatorPA,
        fallback_state_code: 'TO',
        summary_notes: 'Desafio avulso.',
        summary_events: [],
      },
      {
        id: IDS.matchStaleLive,
        tournament_id: null,
        stage: 'friendly',
        bracket_slot: null,
        home_team_id: IDS.team1,
        away_team_id: IDS.team2,
        home_score: 1,
        away_score: 1,
        home_penalty_score: null,
        away_penalty_score: null,
        tiebreaker_note: null,
        winner_team_id: null,
        status: 'live',
        live_started_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
        kickoff_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
        venue_id: IDS.venueCE,
        broadcaster_creator_id: IDS.creatorPA,
        fallback_state_code: 'CE',
        summary_notes: null,
        summary_events: [],
      },
    ],
    moments: [
      {
        id: '80000000-0000-4000-8000-000000000001',
        title: 'Golaço de cavadinha',
        category: 'goals',
        external_url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
        embed_url: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
        platform: 'youtube_shorts',
        thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        duration_seconds: 28,
        creator_id: IDS.creatorPA,
        tournament_id: IDS.tournamentPA,
        match_id: IDS.matchFinal,
        player_id: IDS.player1,
        state_code: 'PA',
        is_featured: true,
        is_available: true,
        published_at: '2026-11-28T10:00:00Z',
        data_origin: 'manual_curation',
      },
      {
        id: '80000000-0000-4000-8000-000000000002',
        title: 'Meme da quadra no Reels',
        category: 'memes',
        external_url: 'https://www.instagram.com/reel/C0Varzea01/',
        embed_url: null,
        platform: 'instagram_reels',
        thumbnail_url: 'https://placehold.co/540x960/121215/FFFFFF?text=Meme',
        duration_seconds: 19,
        creator_id: IDS.creatorPA2,
        tournament_id: null,
        match_id: IDS.matchStaleLive,
        player_id: IDS.player2,
        state_code: 'CE',
        is_featured: false,
        is_available: true,
        published_at: '2026-11-28T09:00:00Z',
        data_origin: 'manual_curation',
      },
    ],
    submissions: [],
  };

  const enrichMatch = (m) => {
    const venue = db.venues.find((v) => v.id === m.venue_id) || null;
    const tournament = db.tournaments.find((t) => t.id === m.tournament_id) || null;
    const effectiveState = venue?.state_code || tournament?.state_code || m.fallback_state_code;
    const isKnockout = ['round_of_16', 'quarterfinal', 'semifinal', 'third_place', 'final'].includes(m.stage);
    const isLiveStale =
      m.status === 'live' &&
      Boolean(m.live_started_at) &&
      Date.parse(m.live_started_at) < Date.now() - 3 * 60 * 60 * 1000;
    return {
      ...m,
      effective_state_code: effectiveState,
      region_group: stateToRegionFilter(effectiveState),
      is_knockout: isKnockout,
      is_live_stale: isLiveStale,
      home_team: db.teams.find((t) => t.id === m.home_team_id) || null,
      away_team: db.teams.find((t) => t.id === m.away_team_id) || null,
      winner_team: db.teams.find((t) => t.id === m.winner_team_id) || null,
      venue,
      broadcaster: db.creators.find((c) => c.id === m.broadcaster_creator_id) || null,
      tournament,
    };
  };

  const computeTrophyCabinet = (playerId) => {
    const rows = [];
    for (const t of db.tournaments.filter((x) => x.status === 'finished')) {
      for (const e of db.entries.filter((x) => x.tournament_id === t.id && ['champion', 'runner_up'].includes(x.placement))) {
        if ((e.player_ids || []).includes(playerId)) {
          const tm = db.teams.find((x) => x.id === e.team_id);
          rows.push({
            player_id: playerId,
            tournament_id: t.id,
            tournament_name: t.name,
            tournament_edition: t.edition,
            tournament_slug: t.slug,
            end_date: t.end_date,
            trophy_type: e.placement,
            team_id: tm?.id || null,
            team_name: tm?.name || null,
          });
        }
      }
      if (t.top_scorer_player_id === playerId) {
        rows.push({ player_id: playerId, tournament_id: t.id, tournament_name: t.name, tournament_edition: t.edition, tournament_slug: t.slug, end_date: t.end_date, trophy_type: 'top_scorer', team_id: null, team_name: null });
      }
      if (t.mvp_player_id === playerId) {
        rows.push({ player_id: playerId, tournament_id: t.id, tournament_name: t.name, tournament_edition: t.edition, tournament_slug: t.slug, end_date: t.end_date, trophy_type: 'mvp', team_id: null, team_name: null });
      }
    }
    return rows;
  };

  const repos = {
    venueRepository: {
      async findMany({ stateCodes, search } = {}) {
        let items = [...db.venues];
        if (stateCodes) items = items.filter((v) => stateCodes.includes(v.state_code));
        if (search) items = items.filter((v) => v.name.toLowerCase().includes(search.toLowerCase()));
        return { items, total: items.length };
      },
      async findBySlug(slug) { return db.venues.find((v) => v.slug === slug) || null; },
      async count() { return db.venues.length; },
    },
    creatorRepository: {
      async findAllForHome() { return [...db.creators]; },
      async findMany({ stateCodes, search } = {}) {
        let items = [...db.creators];
        if (stateCodes) items = items.filter((c) => stateCodes.includes(c.state_code));
        if (search) items = items.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
        return { items, total: items.length };
      },
      async findBySlug(slug) { return db.creators.find((c) => c.slug === slug) || null; },
      async count() { return db.creators.length; },
    },
    teamRepository: {
      async findMany() { return { items: [...db.teams], total: db.teams.length }; },
      async create(p) { const r = { id: '30000000-0000-4000-8000-000000000099', slug: 'new-team', ...p }; db.teams.push(r); return r; },
    },
    playerRepository: {
      async findMany({ stateCodes, search } = {}) {
        let items = [...db.players];
        if (stateCodes) items = items.filter((p) => stateCodes.includes(p.state_code));
        if (search) items = items.filter((p) => p.nickname.toLowerCase().includes(search.toLowerCase()));
        return { items, total: items.length };
      },
      async findBySlug(slug) { return db.players.find((p) => p.slug === slug) || null; },
      async findTrophyCabinetByPlayerId(id) { return computeTrophyCabinet(id); },
      async findTrophiesByPlayerIds(ids) { return ids.flatMap((id) => computeTrophyCabinet(id)); },
      async count() { return db.players.length; },
    },
    tournamentRepository: {
      async findMany({ stateCodes, status } = {}) {
        let items = db.tournaments.map((t) => ({
          ...t,
          entries: db.entries
            .filter((e) => e.tournament_id === t.id)
            .map((e) => ({ ...e, team: db.teams.find((tm) => tm.id === e.team_id) })),
        }));
        if (stateCodes) items = items.filter((t) => stateCodes.includes(t.state_code));
        if (status) items = items.filter((t) => t.status === status);
        return { items, total: items.length };
      },
      async findById(id) { return db.tournaments.find((t) => t.id === id) || null; },
      async findBySlug(slug) {
        const t = db.tournaments.find((x) => x.slug === slug);
        if (!t) return null;
        return {
          ...t,
          venue: db.venues.find((v) => v.id === t.venue_id) || null,
          broadcaster: db.creators.find((c) => c.id === t.broadcaster_creator_id) || null,
          top_scorer: db.players.find((p) => p.id === t.top_scorer_player_id) || null,
          mvp: db.players.find((p) => p.id === t.mvp_player_id) || null,
        };
      },
      async findByVenueId(venueId) { return db.tournaments.filter((t) => t.venue_id === venueId); },
      async findByBroadcasterId(cId) { return db.tournaments.filter((t) => t.broadcaster_creator_id === cId); },
      async findEntriesByTournamentId(tId) {
        return db.entries
          .filter((e) => e.tournament_id === tId)
          .map((e) => ({
            ...e,
            team: db.teams.find((tm) => tm.id === e.team_id) || null,
            players: (e.player_ids || []).map((pid) => db.players.find((p) => p.id === pid)).filter(Boolean),
          }));
      },
      async replaceEntries(tId, entries) {
        db.entries = db.entries.filter((e) => e.tournament_id !== tId);
        entries.forEach((e, idx) => {
          db.entries.push({ id: `e-new-${idx}`, tournament_id: tId, ...e });
        });
        return this.findEntriesByTournamentId(tId);
      },
      async count() { return db.tournaments.length; },
    },
    matchRepository: {
      async findForHome({ regionGroup }) {
        let items = db.matches.map(enrichMatch);
        if (regionGroup && regionGroup !== 'ALL') items = items.filter((m) => m.region_group === regionGroup);
        return items;
      },
      async findMany({ regionGroup, venueId } = {}) {
        let items = db.matches.map(enrichMatch);
        if (regionGroup && regionGroup !== 'ALL') items = items.filter((m) => m.region_group === regionGroup);
        if (venueId) items = items.filter((m) => m.venue_id === venueId);
        return { items, total: items.length };
      },
      async findById(id) {
        const found = db.matches.find((m) => m.id === id);
        return found ? enrichMatch(found) : null;
      },
      async findByTournamentId(tId) { return db.matches.filter((m) => m.tournament_id === tId).map(enrichMatch); },
      async findStaleLiveMatches() { return db.matches.map(enrichMatch).filter((m) => m.is_live_stale); },
      async create(p) { const r = { id: '70000000-0000-4000-8000-000000000099', ...p }; db.matches.push(r); return enrichMatch(r); },
      async count() { return db.matches.length; },
    },
    momentRepository: {
      async findMany({ category, stateCodes, creatorId, tournamentId, matchId, playerId, onlyAvailable = true } = {}) {
        let items = db.moments.map((mom) => ({
          ...mom,
          creator: db.creators.find((c) => c.id === mom.creator_id) || null,
          tournament: db.tournaments.find((t) => t.id === mom.tournament_id) || null,
          player: db.players.find((p) => p.id === mom.player_id) || null,
        }));
        if (onlyAvailable) items = items.filter((m) => m.is_available);
        if (category && category !== 'all') items = items.filter((m) => m.category === category);
        if (stateCodes) items = items.filter((m) => stateCodes.includes(m.state_code));
        if (creatorId) items = items.filter((m) => m.creator_id === creatorId);
        if (tournamentId) items = items.filter((m) => m.tournament_id === tournamentId);
        if (matchId) items = items.filter((m) => m.match_id === matchId);
        if (playerId) items = items.filter((m) => m.player_id === playerId);
        return { items, total: items.length };
      },
      async findLatestPublishedAtByCreator() {
        const map = new Map();
        for (const mom of db.moments) map.set(mom.creator_id, mom.published_at);
        return map;
      },
      async create(p) {
        const r = {
          id: '80000000-0000-4000-8000-000000000099',
          is_available: true,
          is_featured: false,
          published_at: new Date().toISOString(),
          ...p,
        };
        db.moments.push(r);
        return r;
      },
      async count() { return db.moments.length; },
    },
    submissionRepository: {
      async findMany({ status, dataOrigin } = {}) {
        let items = [...db.submissions];
        if (status) items = items.filter((s) => s.status === status);
        if (dataOrigin) items = items.filter((s) => s.data_origin === dataOrigin);
        return { items, total: items.length };
      },
      async findById(id) { return db.submissions.find((s) => s.id === id) || null; },
      async create(p) {
        const r = {
          id: '90000000-0000-4000-8000-000000000050',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...p,
        };
        db.submissions.push(r);
        return r;
      },
      async update(id, patch) {
        const idx = db.submissions.findIndex((s) => s.id === id);
        if (idx < 0) return null;
        db.submissions[idx] = { ...db.submissions[idx], ...patch };
        return db.submissions[idx];
      },
      async countByStatus(st) { return db.submissions.filter((s) => s.status === st).length; },
    },
    storageRepository: {
      async uploadProofImage() { return { path: 'proofs/2026/11/e2e.png' }; },
      async createProofSignedUrl(p, exp) { return { signedUrl: `https://signed.local/${p}?exp=${exp}`, expiresIn: exp }; },
      async uploadEditorialMedia({ folder }) { return { path: `${folder}/img.png`, publicUrl: `https://public.local/${folder}/img.png` }; },
    },
  };

  const adminAuthService = {
    async verifyAdminToken(token) {
      if (token === 'admin-e2e-token') return { id: 'admin-e2e', email: 'admin@varzeafutsal.com', role: 'admin' };
      throw AppError.unauthorized('Token inválido.');
    },
  };

  const services = {
    adminAuthService,
    homeService: createHomeService(repos),
    tournamentService: createTournamentService(repos),
    matchService: createMatchService(repos),
    playerService: createPlayerService(repos),
    creatorService: createCreatorService(repos),
    venueService: createVenueService(repos),
    momentService: createMomentService(repos),
    teamService: createTeamService(repos),
    mediaService: createMediaService(repos),
    submissionService: createSubmissionService({
      ...repos,
      previewService: {
        async generateMomentPreview() {
          return null;
        },
      },
    }),
    adminDashboardService: createAdminDashboardService(repos),
  };

  return createApp({ services });
}

test('E2E CA01-CA12: full portal lifecycle from public consumption to submission, curation and Trophy Cabinet recalculation', async () => {
  const app = createInMemoryPortalApp();
  const adminHeader = { Authorization: 'Bearer admin-e2e-token' };

  // CA01 & CA02: Home hybrid feed + territorial filters (PA, NE, OTHER)
  const homeAll = await request(app).get('/api/v1/home');
  assert.equal(homeAll.status, 200);
  assert.equal(homeAll.body.data.creators[0].id, IDS.creatorPA); // featured first
  assert.equal(homeAll.body.data.matches[0].status, 'live'); // AO VIVO first
  assert.equal(homeAll.body.data.moments[0].is_featured, true);

  const homeOther = await request(app).get('/api/v1/home?region=OTHER');
  assert.equal(homeOther.status, 200);
  assert.equal(homeOther.body.data.matches.length, 1);
  assert.equal(homeOther.body.data.matches[0].effective_state_code, 'TO');

  const homeNE = await request(app).get('/api/v1/home?region=NE&momentCategory=memes');
  assert.equal(homeNE.status, 200);
  assert.equal(homeNE.body.data.matches[0].effective_state_code, 'CE');
  assert.equal(homeNE.body.data.moments[0].category, 'memes');
  assert.equal(homeNE.body.data.moments[0].embed_url, null); // CA03 Instagram fallback

  // CA04: Tournament detail returns podium, awards and aggregated distinct venues/broadcasters
  const tourRes = await request(app).get('/api/v1/tournaments/copa-belem-2026');
  assert.equal(tourRes.status, 200);
  assert.equal(tourRes.body.data.venues.length, 2); // primary PA + match PA2
  assert.equal(tourRes.body.data.broadcasters.length, 2); // primary PA + match PA2

  // CA05: Match detail returns bracket for knockout and null for standalone challenge
  const knockoutRes = await request(app).get(`/api/v1/matches/${IDS.matchFinal}`);
  assert.equal(knockoutRes.status, 200);
  assert.ok(knockoutRes.body.data.bracket);

  const standaloneRes = await request(app).get(`/api/v1/matches/${IDS.matchStandalone}`);
  assert.equal(standaloneRes.status, 200);
  assert.equal(standaloneRes.body.data.bracket, null);

  // CA06 & CB08: Player Trophy Cabinet updates automatically when admin edits tournament podium rosters
  const passportBefore = await request(app).get('/api/v1/players/bielzinho-manaus-am');
  assert.equal(passportBefore.body.data.trophy_cabinet.summary.champion, 0);
  assert.equal(passportBefore.body.data.trophy_cabinet.summary.runner_up, 1);

  const updatePodium = await request(app)
    .put(`/api/v1/admin/tournaments/${IDS.tournamentPA}/entries`)
    .set(adminHeader)
    .send({
      entries: [
        { team_id: IDS.team1, placement: 'champion', player_ids: [IDS.player1, IDS.player2] },
      ],
    });
  assert.equal(updatePodium.status, 200);

  const passportAfter = await request(app).get('/api/v1/players/bielzinho-manaus-am');
  assert.equal(passportAfter.body.data.trophy_cabinet.summary.champion, 1);
  assert.equal(passportAfter.body.data.trophy_cabinet.summary.runner_up, 0);

  // CA07: Radar & detail pages
  assert.equal((await request(app).get('/api/v1/creators/para-futsal-tv')).status, 200);
  assert.equal((await request(app).get('/api/v1/venues/arena-mangueirinho-belem-pa')).status, 200);

  // CA08, CA09, CA12: Public submission stays hidden until admin approves via curation queue
  const submitRes = await request(app)
    .post('/api/v1/submissions')
    .send({
      submission_type: 'moment',
      payload: {
        title: 'Drible viral enviado pela torcida',
        category: 'dribbles',
        external_url: 'https://www.youtube.com/shorts/9bZkp7q19f0',
        thumbnail_url: 'https://i.ytimg.com/vi/9bZkp7q19f0/hqdefault.jpg',
        duration_seconds: 21,
        creator_id: IDS.creatorPA,
        state_code: 'PA',
      },
      proof_url: 'https://www.youtube.com/shorts/9bZkp7q19f0',
    });
  assert.equal(submitRes.status, 201);
  const subId = submitRes.body.data.id;

  // Not yet visible publicly (RN01)
  const beforeApproveMoments = await request(app).get('/api/v1/moments?category=dribbles');
  assert.equal(beforeApproveMoments.body.data.length, 0);

  // Admin sees pending submission with community_submission origin & stale live match > 3h (CA10, CA12)
  const dashRes = await request(app).get('/api/v1/admin/dashboard').set(adminHeader);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.pending_submissions_count, 1);
  assert.equal(dashRes.body.data.stale_live_matches.length, 1);

  const queueRes = await request(app)
    .get('/api/v1/admin/submissions?dataOrigin=community_submission')
    .set(adminHeader);
  assert.equal(queueRes.status, 200);
  assert.equal(queueRes.body.data.length, 1);

  const approveRes = await request(app)
    .post(`/api/v1/admin/submissions/${subId}/approve`)
    .set(adminHeader)
    .send({});
  assert.equal(approveRes.status, 200);

  // Immediately visible publicly after approval!
  const afterApproveMoments = await request(app).get('/api/v1/moments?category=dribbles');
  assert.equal(afterApproveMoments.body.data.length, 1);
  assert.equal(afterApproveMoments.body.data[0].embed_url, 'https://www.youtube.com/embed/9bZkp7q19f0');

  // CA11: Empty filter combination returns clean empty array
  const emptyRes = await request(app).get('/api/v1/moments?region=AP&category=saves');
  assert.equal(emptyRes.status, 200);
  assert.deepEqual(emptyRes.body.data, []);
});
