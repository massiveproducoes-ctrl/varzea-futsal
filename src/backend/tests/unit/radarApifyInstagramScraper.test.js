import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApifyNewerThan,
  createRadarWorkerService,
  mapApifyPostFormat,
} from '../../src/services/radarWorkerService.js';

const PROFILE_ID = '95000000-0000-4000-8000-000000000001';

function buildService({ lastCheckedAt = null, lastStatus = 'ok', apifyItems = [], existing = new Set() } = {}) {
  const queued = [];
  const apifyRequests = [];
  const service = createRadarWorkerService({
    getEnv: () => ({ APIFY_TOKEN: 'apify-test-token' }),
    minInstagramDelayMs: 0,
    maxInstagramDelayMs: 0,
    monitoredProfileRepository: {
      async findById() {
        return {
          id: PROFILE_ID,
          platform: 'instagram',
          handle_or_url: '@futsalaturiai',
          label: 'Futsal Aturiaí',
          category_hint: 'Gols',
          priority: 'matchday',
          is_active: true,
          last_checked_at: lastCheckedAt,
          last_status: lastCheckedAt ? lastStatus : null,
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
      async existsByExternalUrl(url) {
        return existing.has(url);
      },
      async create(payload) {
        queued.push(payload);
        return { id: `sub-${queued.length}`, ...payload };
      },
    },
    momentRepository: {
      async existsByExternalUrl() {
        return false;
      },
    },
    async runCommand() {
      throw new Error('yt-dlp must not run when APIFY_TOKEN is set');
    },
    async fetchFn(url, opts) {
      apifyRequests.push({ url, body: JSON.parse(opts.body) });
      return { ok: true, status: 200, json: async () => apifyItems };
    },
  });
  return { service, queued, apifyRequests };
}

test('mapApifyPostFormat maps Video/clips -> reel 9:16, Image -> photo 1:1, Sidecar -> carousel 1:1', () => {
  assert.deepEqual(mapApifyPostFormat({ type: 'Video' }), { segment: 'reel', content_type: 'reel', card_size: '9:16' });
  assert.deepEqual(mapApifyPostFormat({ type: 'Image', productType: 'clips' }).content_type, 'reel');
  assert.deepEqual(mapApifyPostFormat({ type: 'Image' }), { segment: 'p', content_type: 'photo', card_size: '1:1' });
  assert.deepEqual(mapApifyPostFormat({ type: 'Sidecar' }), { segment: 'p', content_type: 'carousel', card_size: '1:1' });
});

test('buildApifyNewerThan: "1 day" for new profiles, last check minus 30min otherwise, capped at 7 days', () => {
  const now = Date.parse('2026-11-29T12:00:00.000Z');
  assert.equal(buildApifyNewerThan(null, now), '1 day');
  assert.equal(buildApifyNewerThan('lixo', now), '1 day');
  assert.equal(buildApifyNewerThan('2026-11-29T11:00:00.000Z', now), '2026-11-29T10:30:00Z');
  assert.equal(buildApifyNewerThan('2026-10-01T00:00:00.000Z', now), '2026-11-22T12:00:00Z');
  // Must match the actor input pattern (ISO without milliseconds)
  assert.match(buildApifyNewerThan('2026-11-29T11:00:00.123Z', now), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

test('Apify instagram-scraper: sends directUrls/posts/newerThan and queues reels AND photos as pending with the right type', async () => {
  const { service, queued, apifyRequests } = buildService({
    lastCheckedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    apifyItems: [
      {
        type: 'Video',
        productType: 'clips',
        shortCode: 'DgS0KERRqJp',
        url: 'https://www.instagram.com/p/DgS0KERRqJp/',
        caption: 'GOLAÇO NA FINAL EM ATURIAÍ\n#futsal',
        displayUrl: 'https://cdn.test/v.jpg',
        timestamp: '2026-11-28T22:00:00.000Z',
      },
      {
        type: 'Image',
        shortCode: 'DgSgaD8gDYV',
        url: 'https://www.instagram.com/p/DgSgaD8gDYV/',
        caption: 'AUDAX CAMPEÃO',
        displayUrl: 'https://cdn.test/foto.jpg',
      },
      { type: 'Sidecar', shortCode: 'DgCarrossel1', caption: '' },
      { error: 'not_found' },
    ],
  });

  const summary = await service.runRadarScan({ profileId: PROFILE_ID });

  assert.equal(apifyRequests.length, 1);
  assert.match(apifyRequests[0].url, /\/acts\/apify~instagram-scraper\/run-sync-get-dataset-items\?token=apify-test-token$/);
  const body = apifyRequests[0].body;
  assert.deepEqual(body.directUrls, ['https://www.instagram.com/futsalaturiai/']);
  assert.equal(body.resultsType, 'posts');
  assert.equal(body.resultsLimit, 5);
  assert.match(body.onlyPostsNewerThan, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

  assert.equal(summary.queued_items, 3);
  assert.ok(queued.every((q) => q.status === 'pending' && q.data_origin === 'automated_scraper'));

  const [reel, photo, carousel] = queued.map((q) => q.payload);
  assert.equal(reel.external_url, 'https://www.instagram.com/reel/DgS0KERRqJp/', 'video becomes /reel/ even if Apify says /p/');
  assert.equal(reel.content_type, 'reel');
  assert.equal(reel.card_size, '9:16');
  assert.equal(reel.title, 'GOLAÇO NA FINAL EM ATURIAÍ');

  assert.equal(photo.external_url, 'https://www.instagram.com/p/DgSgaD8gDYV/');
  assert.equal(photo.content_type, 'photo');
  assert.equal(photo.card_size, '1:1');
  assert.equal(photo.thumbnail_url, 'https://cdn.test/foto.jpg');

  assert.equal(carousel.content_type, 'carousel');
  assert.equal(carousel.title, 'Post de @futsalaturiai');
});

test('Apify instagram-scraper: first scan of a profile asks only for the last day and dedups known URLs', async () => {
  const { service, queued, apifyRequests } = buildService({
    lastCheckedAt: null,
    existing: new Set(['https://www.instagram.com/reel/JaNaFila01/']),
    apifyItems: [
      { type: 'Video', shortCode: 'JaNaFila01', caption: 'Repetido' },
      { type: 'Video', shortCode: 'Novo000001', caption: 'Lance novo' },
    ],
  });

  const summary = await service.runRadarScan({ profileId: PROFILE_ID });
  assert.equal(apifyRequests[0].body.onlyPostsNewerThan, '1 day');
  assert.equal(summary.queued_items, 1);
  assert.equal(queued[0].payload.external_url, 'https://www.instagram.com/reel/Novo000001/');
});

test('isCookieExpiredError ignores the echoed --cookies flag but still detects real auth errors', async () => {
  const { isCookieExpiredError } = await import('../../src/services/radarWorkerService.js');
  const unsupported = new Error(
    'Command failed: yt-dlp --flat-playlist --dump-json --cookies /tmp/vf-radar-1/cookies.txt https://www.instagram.com/x/reels/\nERROR: Unsupported URL: https://www.instagram.com/x/reels/',
  );
  assert.equal(isCookieExpiredError(unsupported), false);

  const loginRequired = new Error(
    'Command failed: yt-dlp --cookies /tmp/c/cookies.txt https://www.instagram.com/reel/abc/\nERROR: [Instagram] abc: Requested content is not available, rate-limit reached or login required. Use --cookies, --cookies-from-browser, --username and --password',
  );
  assert.equal(isCookieExpiredError(loginRequired), true);
  assert.equal(isCookieExpiredError(new Error('HTTP Error 401: Unauthorized')), true);
});

test('a previous FAILED scan does not narrow the Apify window (prod Tropa do Pará: yt-dlp error stamped last_checked_at)', async () => {
  const { service, apifyRequests } = buildService({
    lastCheckedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    lastStatus: 'cookie_expired',
    apifyItems: [],
  });
  await service.runRadarScan({ profileId: PROFILE_ID });
  assert.equal(apifyRequests[0].body.onlyPostsNewerThan, '1 day');

  const ok = buildService({
    lastCheckedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    lastStatus: 'ok',
  });
  await ok.service.runRadarScan({ profileId: PROFILE_ID });
  assert.match(ok.apifyRequests[0].body.onlyPostsNewerThan, /^\d{4}-\d{2}-\d{2}T/);
});
