import test from 'node:test';
import assert from 'node:assert/strict';
import { createStandingsVisionService } from '../../src/services/standingsVisionService.js';

const FAKE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('parseStandingsImage throws 503 AppError when neither GEMINI_API_KEY nor OPENAI_API_KEY is set', async () => {
  const service = createStandingsVisionService({ envVars: {} });

  await assert.rejects(
    () => service.parseStandingsImage({ buffer: FAKE_PNG, mimeType: 'image/png' }),
    (err) => {
      assert.equal(err.statusCode, 503);
      assert.match(err.message, /GEMINI_API_KEY/);
      assert.match(err.message, /OPENAI_API_KEY/);
      return true;
    },
  );
});

test('parseStandingsImage throws 422 on malformed AI JSON response', async () => {
  const service = createStandingsVisionService({
    envVars: { GEMINI_API_KEY: 'gem-key' },
    async httpClient() {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [{ content: { parts: [{ text: 'not valid json at all' }] } }],
          };
        },
      };
    },
  });

  await assert.rejects(
    () => service.parseStandingsImage({ buffer: FAKE_PNG, mimeType: 'image/png' }),
    (err) => {
      assert.equal(err.statusCode, 422);
      return true;
    },
  );
});

test('parseStandingsImage prefers Gemini over OpenAI when both keys are set and falls back to OpenAI when only OpenAI is set', async () => {
  const calledUrls = [];

  const bothKeysService = createStandingsVisionService({
    envVars: { GEMINI_API_KEY: 'gem-key', OPENAI_API_KEY: 'oai-key' },
    async httpClient(url) {
      calledUrls.push(url);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        group_name: 'Grupo A',
                        rows: [
                          {
                            position: 1,
                            team_name: 'Real Benevides',
                            points: 12,
                            played: 4,
                            wins: 4,
                            draws: 0,
                            losses: 0,
                            goals_for: 19,
                            goals_against: 6,
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          };
        },
      };
    },
  });

  const gemResult = await bothKeysService.parseStandingsImage({
    buffer: FAKE_PNG,
    mimeType: 'image/png',
  });
  assert.equal(gemResult.provider, 'gemini');
  assert.equal(gemResult.group_name, 'Grupo A');
  assert.equal(gemResult.rows[0].goal_diff, 13);
  assert.match(calledUrls[0], /generativelanguage\.googleapis\.com/);

  const openAiOnlyService = createStandingsVisionService({
    envVars: { OPENAI_API_KEY: 'oai-key' },
    async httpClient(url) {
      calledUrls.push(url);
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    group_name: 'Grupo Único',
                    rows: [
                      {
                        position: 1,
                        team_name: 'União Itaituba',
                        points: 10,
                        played: 4,
                        wins: 3,
                        draws: 1,
                        losses: 0,
                        goals_for: 10,
                        goals_against: 4,
                      },
                    ],
                  }),
                },
              },
            ],
          };
        },
      };
    },
  });

  const oaiResult = await openAiOnlyService.parseStandingsImage({
    buffer: FAKE_PNG,
    mimeType: 'image/png',
  });
  assert.equal(oaiResult.provider, 'openai');
  assert.equal(oaiResult.rows[0].team_name, 'União Itaituba');
  assert.equal(oaiResult.rows[0].goal_diff, 6);
  assert.match(calledUrls[1], /api\.openai\.com/);
});
