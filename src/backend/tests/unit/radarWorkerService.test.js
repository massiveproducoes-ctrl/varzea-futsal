import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import {
  canonicalizeMediaUrl,
  createRadarWorkerService,
  mapCategoryHintToEnum,
  parseYouTubeRssXml,
} from '../../src/services/radarWorkerService.js';

const PROFILE_YT_ID = '94000000-0000-4000-8000-000000000001';
const PROFILE_IG_ID = '94000000-0000-4000-8000-000000000002';

const SAMPLE_YT_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
  <entry>
    <yt:videoId>AbCdEfGhIj1</yt:videoId>
    <title>Golaço na final de Benevides &amp; Festa</title>
    <link rel="alternate" href="https://www.youtube.com/shorts/AbCdEfGhIj1"/>
    <published>2026-11-28T16:00:00+00:00</published>
    <media:group>
      <media:thumbnail url="https://i.ytimg.com/vi/AbCdEfGhIj1/hqdefault.jpg"/>
      <media:description>Lance decisivo da Série A Benevides</media:description>
    </media:group>
  </entry>
  <entry>
    <yt:videoId>AbCdEfGhIj2</yt:videoId>
    <title>Lance já existente na fila</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=AbCdEfGhIj2"/>
    <published>2026-11-28T15:00:00+00:00</published>
  </entry>
</feed>`;

test('parseYouTubeRssXml, canonicalizeMediaUrl and mapCategoryHintToEnum normalize radar metadata', () => {
  const parsed = parseYouTubeRssXml(SAMPLE_YT_RSS, 5);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].title, 'Golaço na final de Benevides & Festa');
  assert.equal(parsed[0].external_url, 'https://www.youtube.com/shorts/AbCdEfGhIj1');
  assert.equal(
    canonicalizeMediaUrl('https://www.instagram.com/reels/C0TestReel/?igsh=xyz123'),
    'https://www.instagram.com/reel/C0TestReel/',
  );
  assert.equal(mapCategoryHintToEnum('Gols'), 'goals');
  assert.equal(mapCategoryHintToEnum('Torcida'), 'memes');
  assert.equal(mapCategoryHintToEnum('Highlights'), 'highlights');
});

test('YouTube RSS radar scan queues 100% as pending and deduplicates against existing submissions and moments', async () => {
  const createdSubmissions = [];
  const profileUpdates = [];

  const service = createRadarWorkerService({
    getEnv: () => ({}),
    monitoredProfileRepository: {
      async findActive() {
        return [
          {
            id: PROFILE_YT_ID,
            platform: 'youtube',
            handle_or_url: 'UC1234567890123456789012',
            label: 'Série A Benevides TV',
            category_hint: 'Gols',
            priority: 'matchday',
            is_active: true,
          },
        ];
      },
      async findAll() {
        return this.findActive();
      },
      async update(id, patch) {
        profileUpdates.push({ id, patch });
        return { id, ...patch };
      },
    },
    submissionRepository: {
      async existsByExternalUrl(url) {
        return url === 'https://www.youtube.com/watch?v=AbCdEfGhIj2';
      },
      async create(payload) {
        createdSubmissions.push(payload);
        return { id: 'sub-new-1', ...payload };
      },
    },
    momentRepository: {
      async existsByExternalUrl() {
        return false;
      },
    },
    async fetchFn(url) {
      assert.match(url, /youtube\.com\/feeds\/videos\.xml\?channel_id=UC1234567890123456789012/);
      return {
        ok: true,
        status: 200,
        async text() {
          return SAMPLE_YT_RSS;
        },
      };
    },
  });

  const summary = await service.runRadarScan();
  assert.equal(summary.scanned_profiles, 1);
  assert.equal(summary.queued_items, 1);
  assert.equal(summary.skipped_duplicates, 1);
  assert.equal(createdSubmissions.length, 1);
  assert.equal(createdSubmissions[0].status, 'pending');
  assert.equal(createdSubmissions[0].data_origin, 'automated_scraper');
  assert.equal(createdSubmissions[0].submission_type, 'moment');
  assert.equal(createdSubmissions[0].payload.category, 'goals');
  assert.equal(createdSubmissions[0].payload.is_live, false);
  assert.equal(profileUpdates[0].patch.last_status, 'ok');
});

test('Instagram radar prioritizes Apify when APIFY_TOKEN is set and detects expired cookies on yt-dlp fallback', async () => {
  const apifyQueued = [];
  let ytDlpCalled = false;

  const apifyService = createRadarWorkerService({
    getEnv: () => ({ APIFY_TOKEN: 'apify-test-token' }),
    minInstagramDelayMs: 0,
    maxInstagramDelayMs: 0,
    monitoredProfileRepository: {
      async findById() {
        return {
          id: PROFILE_IG_ID,
          platform: 'instagram',
          handle_or_url: '@serieabenevides',
          label: 'Série A Benevides',
          category_hint: 'Dribles',
          priority: 'matchday',
          is_active: true,
        };
      },
      async findAll() {
        return [await this.findById()];
      },
      async update(id, patch) {
        return { id, ...patch };
      },
    },
    submissionRepository: {
      async existsByExternalUrl() {
        return false;
      },
      async create(payload) {
        apifyQueued.push(payload);
        return { id: 'sub-ig-1', ...payload };
      },
    },
    momentRepository: {
      async existsByExternalUrl() {
        return false;
      },
    },
    async runCommand() {
      ytDlpCalled = true;
      return { stdout: '' };
    },
    async fetchFn(url) {
      assert.match(url, /api\.apify\.com\/v2\/acts\/apify~instagram-scraper\//);
      return {
        ok: true,
        status: 200,
        async json() {
          return [
            {
              shortCode: 'C0Benevides01',
              type: 'Video',
              caption: 'Caneta na quadra lotada!\nSegunda linha',
              displayUrl: 'https://cdn.example.com/reel1.jpg',
            },
          ];
        },
      };
    },
  });

  const apifySummary = await apifyService.runRadarScan({ profileId: PROFILE_IG_ID });
  assert.equal(ytDlpCalled, false);
  assert.equal(apifySummary.queued_items, 1);
  assert.equal(apifySummary.cookie_health.status, 'apify');
  assert.equal(apifyQueued[0].status, 'pending');
  assert.equal(apifyQueued[0].payload.external_url, 'https://www.instagram.com/reel/C0Benevides01/');

  // Expired cookie detection on yt-dlp fallback
  const expiredUpdates = [];
  const ytDlpService = createRadarWorkerService({
    getEnv: () => ({ INSTAGRAM_COOKIES: '.instagram.com\tTRUE\t/\tTRUE\t0\tsessionid\tstale' }),
    minInstagramDelayMs: 0,
    maxInstagramDelayMs: 0,
    monitoredProfileRepository: {
      async findById() {
        return {
          id: PROFILE_IG_ID,
          platform: 'instagram',
          handle_or_url: '@serieabenevides',
          label: 'Série A Benevides',
          category_hint: 'Gols',
          priority: 'matchday',
          is_active: true,
        };
      },
      async findAll() {
        return [{ ...(await this.findById()), last_status: 'cookie_expired' }];
      },
      async update(id, patch) {
        expiredUpdates.push(patch);
        return { id, ...patch };
      },
    },
    async runCommand(_bin, args) {
      assert.ok(args.includes('--playlist-end'));
      assert.ok(args.includes('5'));
      throw Object.assign(new Error('ERROR: [Instagram] Login required. Cookies expired.'), {
        stderr: 'Login required',
      });
    },
  });

  const expiredSummary = await ytDlpService.runRadarScan({ profileId: PROFILE_IG_ID });
  assert.equal(expiredSummary.errors, 1);
  assert.equal(expiredSummary.results[0].status, 'cookie_expired');
  assert.equal(expiredSummary.cookie_health.status, 'expired');
  assert.equal(expiredUpdates[0].last_status, 'cookie_expired');
});

test('runScheduledRadarCheck respects Matchday window and 12h Daily cooldown', async () => {
  const nowMs = Date.parse('2026-11-28T18:00:00Z');
  const recentMs = new Date(nowMs - 2 * 3600 * 1000).toISOString();
  const oldMs = new Date(nowMs - 14 * 3600 * 1000).toISOString();

  const profiles = [
    {
      id: PROFILE_YT_ID,
      platform: 'youtube',
      handle_or_url: 'UC1234567890123456789012',
      label: 'Matchday Channel',
      category_hint: 'Gols',
      priority: 'matchday',
      is_active: true,
      last_checked_at: oldMs,
    },
    {
      id: PROFILE_IG_ID,
      platform: 'youtube',
      handle_or_url: 'UC9999999999999999999999',
      label: 'Daily Channel Recent',
      category_hint: 'Highlights',
      priority: 'daily',
      is_active: true,
      last_checked_at: recentMs,
    },
  ];

  // Outside matchday window & daily checked 2h ago -> zero scans
  const outsideService = createRadarWorkerService({
    monitoredProfileRepository: { async findActive() { return profiles; } },
    matchRepository: { async hasActiveOrUpcomingMatchWindow() { return false; } },
  });

  const skippedRes = await outsideService.runScheduledRadarCheck({ nowMs });
  assert.equal(skippedRes.skipped, true);
  assert.equal(skippedRes.reason, 'outside_matchday_window');
  assert.equal(skippedRes.scanned_profiles, 0);
});

test('Admin Radar routes require auth and support CRUD + manual POST /api/v1/admin/radar/run', async () => {
  const app = createApp({
    services: {
      adminAuthService: {
        async verifyAdminToken(token) {
          if (token === 'admin-radar-token') {
            return { id: 'admin-1', email: 'admin@varzeafutsal.test', role: 'admin' };
          }
          throw AppError.unauthorized('Não autorizado.');
        },
      },
      radarWorkerService: {
        async listProfilesWithStatus() {
          return {
            profiles: [],
            status: { is_scanning: false, cookie_health: { status: 'ok', label: 'OK' } },
          };
        },
        async createProfile(body) {
          return { id: PROFILE_IG_ID, ...body };
        },
        async runRadarScan({ profileId }) {
          return {
            scanned_profiles: 1,
            queued_items: 2,
            skipped_duplicates: 1,
            errors: 0,
            profile_id: profileId,
          };
        },
      },
    },
  });

  const unauth = await request(app).get('/api/v1/admin/radar/profiles');
  assert.equal(unauth.status, 401);

  const listRes = await request(app)
    .get('/api/v1/admin/radar/profiles')
    .set('Authorization', 'Bearer admin-radar-token');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.data.status.cookie_health.status, 'ok');

  const createRes = await request(app)
    .post('/api/v1/admin/radar/profiles')
    .set('Authorization', 'Bearer admin-radar-token')
    .send({
      platform: 'instagram',
      handle_or_url: '@serieabenevides',
      label: 'Série A Benevides',
      category_hint: 'Gols',
      priority: 'matchday',
    });
  assert.equal(createRes.status, 201);

  const runRes = await request(app)
    .post('/api/v1/admin/radar/run')
    .set('Authorization', 'Bearer admin-radar-token')
    .send({ profile_id: PROFILE_IG_ID });
  assert.equal(runRes.status, 200);
  assert.equal(runRes.body.data.queued_items, 2);
});
