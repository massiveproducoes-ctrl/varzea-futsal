import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { createPreviewService } from '../../src/services/previewService.js';
import { createSubmissionService } from '../../src/services/submissionService.js';

const MOMENT_ID = '91000000-0000-4000-8000-000000000001';
const SUB_ID = '92000000-0000-4000-8000-000000000001';

test('generateMomentPreview downloads with yt-dlp + cookies, encodes MP4 & WebP with ffmpeg, uploads, updates moment and cleans /tmp', async () => {
  const testTmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'vf-preview-test-root-'));
  const calls = [];
  const uploads = [];
  let updatedRow = null;
  let capturedCookiesText = null;
  let capturedTmpDir = null;

  try {
    const previewService = createPreviewService({
      tmpBaseDir: testTmpRoot,
      getInstagramCookies: () => '# Netscape HTTP Cookie File\\n.instagram.com\tTRUE\t/\tTRUE\t0\tsessionid\tabc123',
      async runCommand(bin, args, opts) {
        calls.push({ bin, args, opts });

        if (bin === 'yt-dlp') {
          const outIdx = args.indexOf('-o');
          const outTemplate = args[outIdx + 1];
          capturedTmpDir = path.dirname(outTemplate);

          const cookieIdx = args.indexOf('--cookies');
          assert.ok(cookieIdx > -1, 'yt-dlp should receive --cookies when INSTAGRAM_COOKIES is set');
          capturedCookiesText = await fs.readFile(args[cookieIdx + 1], 'utf8');

          await fs.writeFile(path.join(capturedTmpDir, 'source.mp4'), Buffer.alloc(4096, 1));
          return { stdout: '', stderr: '' };
        }

        if (bin === 'ffmpeg') {
          const outputPath = args[args.length - 1];
          if (outputPath.endsWith('preview.mp4')) {
            await fs.writeFile(outputPath, Buffer.alloc(2048, 2));
          } else if (outputPath.endsWith('poster.webp')) {
            await fs.writeFile(outputPath, Buffer.alloc(512, 3));
          }
          return { stdout: '', stderr: '' };
        }

        throw new Error(`Unexpected binary: ${bin}`);
      },
      storageRepository: {
        async uploadMomentPreviewFile(entry) {
          uploads.push(entry);
          return {
            path: `${entry.momentId}/${entry.filename}`,
            publicUrl: `https://cdn.example.com/storage/v1/object/public/moment-previews/${entry.momentId}/${entry.filename}`,
          };
        },
      },
      momentRepository: {
        async update(id, patch) {
          updatedRow = { id, ...patch };
          return updatedRow;
        },
      },
    });

    const result = await previewService.generateMomentPreview(
      MOMENT_ID,
      'https://www.instagram.com/reel/C0Varzea99/',
    );

    assert.equal(calls.length, 3);
    assert.equal(calls[0].bin, 'yt-dlp');
    assert.equal(calls[0].opts.timeout, 45_000);
    assert.ok(calls[0].args.includes('bv*[height<=720]+ba/b[height<=720]/b'));
    assert.ok(calls[0].args.includes('50M'));
    assert.ok(capturedCookiesText.includes('sessionid'));
    assert.ok(capturedCookiesText.includes('\n'));

    // Preview ffmpeg checks
    assert.equal(calls[1].bin, 'ffmpeg');
    assert.ok(calls[1].args.includes('-an'));
    assert.ok(calls[1].args.includes('3.5'));
    assert.ok(calls[1].args.includes('scale=360:-2,fps=20'));
    assert.ok(calls[1].args.includes('libx264'));
    assert.ok(calls[1].args.includes('yuv420p'));
    assert.ok(calls[1].args.includes('+faststart'));

    // Poster ffmpeg checks
    assert.equal(calls[2].bin, 'ffmpeg');
    assert.ok(calls[2].args.includes('libwebp'));
    assert.ok(calls[2].args.includes('75'));

    // Storage uploads
    assert.equal(uploads.length, 2);
    assert.equal(uploads[0].filename, 'preview.mp4');
    assert.equal(uploads[0].contentType, 'video/mp4');
    assert.equal(uploads[1].filename, 'poster.webp');
    assert.equal(uploads[1].contentType, 'image/webp');

    // Moment update
    assert.equal(
      result.preview_url,
      `https://cdn.example.com/storage/v1/object/public/moment-previews/${MOMENT_ID}/preview.mp4`,
    );
    assert.equal(
      result.thumbnail_url,
      `https://cdn.example.com/storage/v1/object/public/moment-previews/${MOMENT_ID}/poster.webp`,
    );
    assert.equal(updatedRow.preview_url, result.preview_url);
    assert.equal(updatedRow.thumbnail_url, result.thumbnail_url);

    // Temp directory MUST be cleaned up in finally
    const remaining = await fs.readdir(testTmpRoot);
    assert.deepEqual(remaining, []);
  } finally {
    await fs.rm(testTmpRoot, { recursive: true, force: true }).catch(() => {});
  }
});

test('generateMomentPreview falls back to startSeconds=0 for short clips and cleans /tmp even on failure', async () => {
  const testTmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'vf-preview-fallback-root-'));
  const ffmpegStarts = [];

  try {
    const previewService = createPreviewService({
      tmpBaseDir: testTmpRoot,
      getInstagramCookies: () => '',
      async runCommand(bin, args) {
        if (bin === 'yt-dlp') {
          const outDir = path.dirname(args[args.indexOf('-o') + 1]);
          await fs.writeFile(path.join(outDir, 'source.mp4'), Buffer.alloc(2048, 1));
          return { stdout: '', stderr: '' };
        }
        if (bin === 'ffmpeg') {
          const ssVal = args[args.indexOf('-ss') + 1];
          const outputPath = args[args.length - 1];
          if (outputPath.endsWith('preview.mp4')) {
            ffmpegStarts.push(ssVal);
            if (ssVal === '1') {
              // Simulate empty output because clip is shorter than 1s
              await fs.writeFile(outputPath, Buffer.alloc(0));
              return { stdout: '', stderr: '' };
            }
            await fs.writeFile(outputPath, Buffer.alloc(2048, 5));
          } else {
            await fs.writeFile(outputPath, Buffer.alloc(256, 6));
          }
          return { stdout: '', stderr: '' };
        }
        throw new Error(`Unexpected binary: ${bin}`);
      },
      storageRepository: {
        async uploadMomentPreviewFile(entry) {
          return {
            path: `${entry.momentId}/${entry.filename}`,
            publicUrl: `https://cdn.example.com/moment-previews/${entry.momentId}/${entry.filename}`,
          };
        },
      },
      momentRepository: {
        async update(id, patch) {
          return { id, ...patch };
        },
      },
    });

    const res = await previewService.generateMomentPreview(
      MOMENT_ID,
      'https://www.youtube.com/shorts/ShortClip01',
    );
    assert.deepEqual(ffmpegStarts, ['1', '0']);
    assert.equal(res.start_seconds, 0);

    // Error cleanup verification
    const failingService = createPreviewService({
      tmpBaseDir: testTmpRoot,
      getInstagramCookies: () => '',
      async runCommand() {
        throw new Error('yt-dlp download failed');
      },
    });

    await assert.rejects(
      () =>
        failingService.generateMomentPreview(
          MOMENT_ID,
          'https://www.youtube.com/shorts/Broken00001',
        ),
      /yt-dlp download failed/,
    );

    const remaining = await fs.readdir(testTmpRoot);
    assert.deepEqual(remaining, []);
  } finally {
    await fs.rm(testTmpRoot, { recursive: true, force: true }).catch(() => {});
  }
});

test('submissionService.approveSubmission triggers preview generation in background and never fails if preview throws', async () => {
  const triggered = [];
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const submissionService = createSubmissionService({
      submissionRepository: {
        async findById(id) {
          return {
            id,
            submission_type: 'moment',
            status: 'pending',
            data_origin: 'community_submission',
            payload: {
              title: 'Golaço de cavadinha',
              category: 'goals',
              external_url: 'https://www.youtube.com/shorts/Cavadinha01',
            },
          };
        },
        async update(id, patch) {
          return { id, ...patch };
        },
      },
      momentRepository: {
        async create(payload) {
          return { id: MOMENT_ID, ...payload };
        },
      },
      previewService: {
        async generateMomentPreview(momentId, externalUrl) {
          triggered.push({ momentId, externalUrl });
          throw new Error('Simulated yt-dlp outage');
        },
      },
    });

    const approval = await submissionService.approveSubmission(SUB_ID, {
      reviewerId: 'admin-1',
    });

    // Wait one tick so the background promise settles and exercises .catch()
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(approval.submission.status, 'approved');
    assert.equal(approval.published_entity.id, MOMENT_ID);
    assert.deepEqual(triggered, [
      { momentId: MOMENT_ID, externalUrl: 'https://www.youtube.com/shorts/Cavadinha01' },
    ]);
  } finally {
    console.error = originalConsoleError;
  }
});

test('POST /api/v1/admin/moments/:id/regenerate-preview requires auth, validates startSeconds and returns updated preview URLs', async () => {
  const regenCalls = [];
  const app = createApp({
    services: {
      adminAuthService: {
        async verifyAdminToken(token) {
          if (token === 'valid-admin-token') {
            return { id: 'admin-1', email: 'admin@varzeafutsal.test', role: 'admin' };
          }
          throw AppError.unauthorized('Token inválido.');
        },
      },
      previewService: {
        async regenerateMomentPreview(id, options) {
          regenCalls.push({ id, options });
          return {
            moment_id: id,
            preview_url: `https://cdn.example.com/moment-previews/${id}/preview.mp4`,
            thumbnail_url: `https://cdn.example.com/moment-previews/${id}/poster.webp`,
            start_seconds: options.startSeconds ?? 1,
          };
        },
      },
    },
  });

  // Unauthenticated -> 401
  const unauth = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/regenerate-preview`)
    .send({ startSeconds: 2.5 });
  assert.equal(unauth.status, 401);

  // Invalid startSeconds -> 422
  const invalid = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/regenerate-preview`)
    .set('Authorization', 'Bearer valid-admin-token')
    .send({ startSeconds: -3 });
  assert.equal(invalid.status, 422);

  // Valid -> 200
  const ok = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/regenerate-preview`)
    .set('Authorization', 'Bearer valid-admin-token')
    .send({ startSeconds: 2.5 });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.start_seconds, 2.5);
  assert.match(ok.body.data.preview_url, /preview\.mp4$/);
  assert.deepEqual(regenCalls, [{ id: MOMENT_ID, options: { startSeconds: 2.5 } }]);
});
