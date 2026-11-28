import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRadarWorkerService,
  isWithinMorningWindow,
} from '../../src/services/radarWorkerService.js';

const DAILY_PROFILE_ID = '98000000-0000-4000-8000-000000000001';

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
  <entry>
    <yt:videoId>ZxCvBnMaSd1</yt:videoId>
    <title>Gol de placa em Belém</title>
    <link rel="alternate" href="https://www.youtube.com/shorts/ZxCvBnMaSd1"/>
  </entry>
</feed>`;

test('isWithinMorningWindow evaluates 07:00-10:00 America/Belem (UTC-3) accurately', () => {
  // America/Belem is UTC-3: 10:00Z = 07:00 local, 12:59Z = 09:59 local, 13:00Z = 10:00 local
  assert.equal(isWithinMorningWindow(new Date('2026-11-28T09:59:00Z'), '07:00-10:00', 'America/Belem'), false);
  assert.equal(isWithinMorningWindow(new Date('2026-11-28T10:00:00Z'), '07:00-10:00', 'America/Belem'), true);
  assert.equal(isWithinMorningWindow(new Date('2026-11-28T11:30:00Z'), '07:00-10:00', 'America/Belem'), true);
  assert.equal(isWithinMorningWindow(new Date('2026-11-28T12:59:00Z'), '07:00-10:00', 'America/Belem'), true);
  assert.equal(isWithinMorningWindow(new Date('2026-11-28T13:00:00Z'), '07:00-10:00', 'America/Belem'), false);
  assert.equal(isWithinMorningWindow(new Date('2026-11-28T18:00:00Z'), '07:00-10:00', 'America/Belem'), false);
});

test('Daily profile makes 0 external fetches outside morning window, runs once inside, and skips repeat in same morning', async () => {
  let fetchCount = 0;
  let storedLastChecked = '2026-11-27T11:00:00Z'; // yesterday

  const service = createRadarWorkerService({
    getEnv: () => ({ RADAR_MORNING_WINDOW: '07:00-10:00' }),
    monitoredProfileRepository: {
      async findActive() {
        return [
          {
            id: DAILY_PROFILE_ID,
            platform: 'youtube',
            handle_or_url: 'UC1234567890123456789099',
            label: 'Canal Diário Pará',
            category_hint: 'Gols',
            priority: 'daily',
            is_active: true,
            last_checked_at: storedLastChecked,
          },
        ];
      },
      async findAll() {
        return this.findActive();
      },
      async update(_id, patch) {
        if (patch.last_checked_at) storedLastChecked = patch.last_checked_at;
        return { id: DAILY_PROFILE_ID, ...patch };
      },
    },
    matchRepository: {
      async hasActiveOrUpcomingMatchWindow() {
        return false;
      },
    },
    submissionRepository: {
      async existsByExternalUrl() {
        return false;
      },
      async create(payload) {
        return { id: 'sub-daily-1', ...payload };
      },
    },
    momentRepository: {
      async existsByExternalUrl() {
        return false;
      },
    },
    async fetchFn() {
      fetchCount += 1;
      return {
        ok: true,
        status: 200,
        async text() {
          return SAMPLE_RSS;
        },
      };
    },
  });

  // 1. Outside morning window (15:00 America/Belem) -> 0 fetches
  const outside = await service.runScheduledRadarCheck({
    nowMs: Date.parse('2026-11-28T18:00:00Z'),
  });
  assert.equal(outside.skipped, true);
  assert.equal(fetchCount, 0);

  // 2. Inside morning window (08:15 America/Belem = 11:15Z) -> runs once
  const inside = await service.runScheduledRadarCheck({
    nowMs: Date.parse('2026-11-28T11:15:00Z'),
  });
  assert.equal(inside.skipped, false);
  assert.equal(inside.scanned_profiles, 1);
  assert.equal(fetchCount, 1);

  // Set last_checked_at to 08:15 America/Belem on same day
  storedLastChecked = '2026-11-28T11:15:00Z';

  // 3. Second check in same morning window (09:00 America/Belem = 12:00Z) -> skipped!
  const repeat = await service.runScheduledRadarCheck({
    nowMs: Date.parse('2026-11-28T12:00:00Z'),
  });
  assert.equal(repeat.skipped, true);
  assert.equal(repeat.reason, 'cooldown_active');
  assert.equal(fetchCount, 1);
});

test('runScheduledRadarCheck enforces concurrency lock and treats Postgres 23505 as duplicate skipped', async () => {
  let releaseFetch;
  const fetchStarted = new Promise((resolve) => {
    releaseFetch = resolve;
  });
  let continueFetch;
  const waitGate = new Promise((resolve) => {
    continueFetch = resolve;
  });

  const service = createRadarWorkerService({
    getEnv: () => ({ RADAR_MORNING_WINDOW: '07:00-10:00' }),
    monitoredProfileRepository: {
      async findActive() {
        return [
          {
            id: DAILY_PROFILE_ID,
            platform: 'youtube',
            handle_or_url: 'UC1234567890123456789099',
            label: 'Canal Dedup',
            category_hint: 'Gols',
            priority: 'daily',
            is_active: true,
            last_checked_at: null,
          },
        ];
      },
      async findAll() {
        return this.findActive();
      },
      async update(id, patch) {
        return { id, ...patch };
      },
    },
    matchRepository: {
      async hasActiveOrUpcomingMatchWindow() {
        return false;
      },
    },
    submissionRepository: {
      async existsByExternalUrl() {
        return false;
      },
      async create(payload) {
        assert.equal(payload.source_url_canonical, 'https://www.youtube.com/shorts/ZxCvBnMaSd1');
        const err = new Error('duplicate key value violates unique constraint');
        err.code = '23505';
        throw err;
      },
    },
    momentRepository: {
      async existsByExternalUrl() {
        return false;
      },
    },
    async fetchFn() {
      releaseFetch();
      await waitGate;
      return {
        ok: true,
        status: 200,
        async text() {
          return SAMPLE_RSS;
        },
      };
    },
  });

  const firstRunPromise = service.runScheduledRadarCheck({
    nowMs: Date.parse('2026-11-28T11:30:00Z'),
  });
  await fetchStarted;

  // Concurrent run returns already_running immediately
  const overlapping = await service.runScheduledRadarCheck({
    nowMs: Date.parse('2026-11-28T11:31:00Z'),
  });
  assert.equal(overlapping.skipped, true);
  assert.equal(overlapping.reason, 'already_running');

  continueFetch();
  const firstResult = await firstRunPromise;
  assert.equal(firstResult.skipped, false);
  assert.equal(firstResult.errors, 0);
  assert.equal(firstResult.queued_items, 0);
  assert.equal(firstResult.skipped_duplicates, 1);
});
