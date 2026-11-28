import test from 'node:test';
import assert from 'node:assert/strict';
import { createMomentRepository } from '../../src/repositories/momentRepository.js';
import { createSubmissionRepository } from '../../src/repositories/submissionRepository.js';
import { canonicalizeMediaUrl } from '../../src/services/radarWorkerService.js';

// Minimal PostgREST-like fake: rows filtered by every .eq(col, val) in the chain
function fakeClient(tables) {
  return {
    from(table) {
      const filters = [];
      const chain = {
        select() {
          return chain;
        },
        eq(col, val) {
          filters.push([col, val]);
          return chain;
        },
        limit() {
          const rows = (tables[table] || []).filter((row) =>
            filters.every(([col, val]) => {
              if (col === 'payload->>external_url') return row.payload?.external_url === val;
              return row[col] === val;
            }),
          );
          return Promise.resolve({ data: rows.map((r) => ({ id: r.id })), error: null });
        },
      };
      return chain;
    },
  };
}

const PUBLISHED = {
  id: '7b2a8494',
  external_url: 'https://www.instagram.com/reel/DgRPAO8xxCU/?evlk=MzlrM2xncHlhemYw',
  source_url_canonical: 'https://www.instagram.com/reel/DgRPAO8xxCU/',
};

test('canonicalizeMediaUrl keeps Instagram shortcode case and drops every query param', () => {
  assert.equal(canonicalizeMediaUrl(PUBLISHED.external_url), PUBLISHED.source_url_canonical);
  assert.equal(
    canonicalizeMediaUrl('https://instagram.com/reels/DgRPAO8xxCU?igsh=abc'),
    'https://www.instagram.com/reel/DgRPAO8xxCU/',
  );
});

test('momentRepository.existsByExternalUrl matches a published moment whose raw link has tracking params (prod Raiozera dup)', async () => {
  const repo = createMomentRepository(() => fakeClient({ moments: [PUBLISHED] }));
  assert.equal(await repo.existsByExternalUrl('https://www.instagram.com/reel/DgRPAO8xxCU/'), true);
  assert.equal(await repo.existsByExternalUrl('https://www.instagram.com/reel/OutroPost01/'), false);
});

test('submissionRepository.existsByExternalUrl also matches by source_url_canonical', async () => {
  const repo = createSubmissionRepository(() =>
    fakeClient({
      submissions: [
        {
          id: 'sub-1',
          proof_url: 'https://www.instagram.com/reel/DgSF3jPxOu2/?utm_source=ig_web_copy_link',
          payload: {},
          source_url_canonical: 'https://www.instagram.com/reel/DgSF3jPxOu2/',
        },
      ],
    }),
  );
  assert.equal(await repo.existsByExternalUrl('https://www.instagram.com/reel/DgSF3jPxOu2/'), true);
  assert.equal(await repo.existsByExternalUrl('https://www.instagram.com/reel/Nada000000/'), false);
});
