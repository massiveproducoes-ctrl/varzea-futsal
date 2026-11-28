import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { AppError } from '../../src/constants/errors.js';
import { createPreviewService, isPhotoMoment } from '../../src/services/previewService.js';
import { createSubmissionService } from '../../src/services/submissionService.js';

const MOMENT_ID = '93000000-0000-4000-8000-000000000001';
const POST_URL = 'https://www.instagram.com/p/DgSgaD8gDYV/';
const IMAGE_URL = 'https://scontent.cdninstagram.com/v/t51/audax-campeao.jpg?stp=1080';
const FAKE_JPEG = Buffer.alloc(4096, 0xff);

function imageResponse(buffer = FAKE_JPEG, type = 'image/jpeg') {
  return {
    ok: true,
    headers: { get: (k) => (k.toLowerCase() === 'content-type' ? type : null) },
    arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length),
    text: async () => '',
  };
}

function buildService({ ytDlpJson = null, ytDlpFails = false, ogImage = null, moment = null } = {}) {
  const calls = { commands: [], fetches: [], uploads: [], updates: [] };
  const runCommand = async (cmd, args) => {
    calls.commands.push({ cmd, args });
    if (cmd === 'yt-dlp') {
      if (ytDlpFails) throw new Error('ERROR: [Instagram] There is no video in this post');
      return { stdout: JSON.stringify(ytDlpJson || {}) };
    }
    if (cmd === 'ffmpeg') {
      const out = args[args.length - 1];
      await fs.writeFile(out, Buffer.alloc(2048, 1));
      return { stdout: '' };
    }
    throw new Error(`unexpected command ${cmd}`);
  };
  const fetchImpl = async (url, opts = {}) => {
    calls.fetches.push(url);
    if (opts.headers?.Accept === 'text/html') {
      return {
        ok: Boolean(ogImage),
        text: async () =>
          ogImage ? `<html><head><meta property="og:image" content="${ogImage.replace(/&/g, '&amp;')}" /></head></html>` : '',
      };
    }
    return imageResponse();
  };

  return {
    calls,
    service: createPreviewService({
      runCommand,
      fetchImpl,
      getInstagramCookies: () => '# Netscape HTTP Cookie File\n.instagram.com\tTRUE\t/\tTRUE\t0\tsessionid\tabc',
      storageRepository: {
        async uploadMomentPreviewFile(payload) {
          calls.uploads.push(payload);
          return { publicUrl: `https://cdn.test/moment-previews/${payload.momentId}/${payload.filename}` };
        },
      },
      momentRepository: {
        async update(id, patch) {
          calls.updates.push({ id, patch });
          return { id, ...(moment || {}), ...patch };
        },
        async findById() {
          return moment;
        },
      },
    }),
  };
}

test('isPhotoMoment detects photo/carousel types, Instagram /p/ posts and direct image links', () => {
  assert.equal(isPhotoMoment({ content_type: 'photo' }), true);
  assert.equal(isPhotoMoment({ content_type: 'carousel' }), true);
  assert.equal(isPhotoMoment({ content_type: 'reel', external_url: POST_URL }), true);
  assert.equal(isPhotoMoment({ content_type: 'reel', external_url: 'https://cdn.x/a.webp' }), true);
  assert.equal(isPhotoMoment({ content_type: 'reel', external_url: 'https://www.instagram.com/reel/Abc/' }), false);
});

test('generatePhotoCover uses yt-dlp metadata (no download, ignore-no-formats) and stores the biggest image as WebP cover', async () => {
  const { service, calls } = buildService({
    ytDlpJson: {
      thumbnails: [
        { url: 'https://scontent.cdninstagram.com/small.jpg', width: 320, height: 320 },
        { url: IMAGE_URL, width: 1080, height: 1080 },
      ],
    },
  });

  const result = await service.generatePhotoCover(MOMENT_ID, POST_URL);

  const ytCall = calls.commands.find((c) => c.cmd === 'yt-dlp');
  assert.ok(ytCall.args.includes('--skip-download'));
  assert.ok(ytCall.args.includes('--ignore-no-formats-error'));
  assert.ok(ytCall.args.includes('--cookies'));
  assert.ok(calls.fetches.includes(IMAGE_URL), 'downloads the largest thumbnail');
  assert.equal(calls.uploads[0].filename, 'cover.webp');
  assert.equal(calls.uploads[0].contentType, 'image/webp');
  assert.deepEqual(calls.updates[0].patch, {
    thumbnail_url: `https://cdn.test/moment-previews/${MOMENT_ID}/cover.webp`,
    preview_url: null,
  });
  assert.equal(result.thumbnail_url, `https://cdn.test/moment-previews/${MOMENT_ID}/cover.webp`);
});

test('generatePhotoCover falls back to the og:image of the post when yt-dlp fails', async () => {
  const og = 'https://scontent.cdninstagram.com/og.jpg?a=1&b=2';
  const { service, calls } = buildService({ ytDlpFails: true, ogImage: og });
  await service.generatePhotoCover(MOMENT_ID, POST_URL);
  assert.ok(calls.fetches.includes(POST_URL), 'fetched the post page');
  assert.ok(calls.fetches.includes(og), 'og:image decoded (&amp; -> &) and downloaded');
  assert.equal(calls.updates.length, 1);
});

test('generatePhotoCover gives a clear PT-BR error when no image can be found', async () => {
  const { service, calls } = buildService({ ytDlpFails: true, ogImage: null });
  await assert.rejects(() => service.generatePhotoCover(MOMENT_ID, POST_URL), (err) => {
    assert.equal(err.statusCode, 422);
    assert.match(err.message, /Envie a imagem manualmente/);
    return true;
  });
  assert.equal(calls.updates.length, 0);
});

test('regenerateMomentPreview on an Instagram /p/ post saved as "reel" fetches the photo and fixes it to photo 1:1', async () => {
  const { service, calls } = buildService({
    ytDlpJson: { thumbnail: IMAGE_URL },
    moment: { id: MOMENT_ID, content_type: 'reel', card_size: '9:16', external_url: POST_URL },
  });
  const result = await service.regenerateMomentPreview(MOMENT_ID, { startSeconds: 1 });
  assert.equal(calls.commands.some((c) => c.cmd === 'yt-dlp' && !c.args.includes('--skip-download')), false,
    'never tries to download a video for a photo');
  assert.deepEqual(calls.updates[1].patch, { content_type: 'photo', card_size: '1:1' });
  assert.equal(result.moment.content_type, 'photo');
});

test('approving a photo moment generates the cover in background instead of a video preview', async () => {
  const coverCalls = [];
  const videoCalls = [];
  const service = createSubmissionService({
    submissionRepository: {
      async findById() {
        return {
          id: 'sub-1',
          submission_type: 'moment',
          status: 'pending',
          data_origin: 'community_submission',
          payload: { title: 'AUDAX CAMPEÃO', category: 'highlights', external_url: POST_URL },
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
      async generatePhotoCover(id, url) {
        coverCalls.push({ id, url });
      },
      async generateMomentPreview(id, url) {
        videoCalls.push({ id, url });
      },
    },
  });

  await service.approveSubmission('sub-1', {});
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(coverCalls, [{ id: MOMENT_ID, url: POST_URL }]);
  assert.deepEqual(videoCalls, []);
});

test('POST /api/v1/admin/moments/:id/cover requires auth, accepts an image upload and rejects other files', async () => {
  const uploads = [];
  const app = createApp({
    services: {
      adminAuthService: {
        async verifyAdminToken(token) {
          if (token === 'valid-admin-token') return { id: 'admin-1', role: 'admin' };
          throw AppError.unauthorized('Token inválido.');
        },
      },
      previewService: {
        async uploadPhotoCover(id, file) {
          uploads.push({ id, mimetype: file?.mimetype, size: file?.buffer?.length });
          return { moment_id: id, thumbnail_url: `https://cdn.test/${id}/cover.webp`, preview_url: null };
        },
      },
    },
  });

  const unauth = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/cover`)
    .attach('image', FAKE_JPEG, { filename: 'capa.jpg', contentType: 'image/jpeg' });
  assert.equal(unauth.status, 401);

  const ok = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/cover`)
    .set('Authorization', 'Bearer valid-admin-token')
    .attach('image', FAKE_JPEG, { filename: 'capa.jpg', contentType: 'image/jpeg' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.data.thumbnail_url, `https://cdn.test/${MOMENT_ID}/cover.webp`);
  assert.deepEqual(uploads, [{ id: MOMENT_ID, mimetype: 'image/jpeg', size: FAKE_JPEG.length }]);

  const wrong = await request(app)
    .post(`/api/v1/admin/moments/${MOMENT_ID}/cover`)
    .set('Authorization', 'Bearer valid-admin-token')
    .attach('image', Buffer.from('%PDF-1.4'), { filename: 'doc.pdf', contentType: 'application/pdf' });
  assert.equal(wrong.status, 422);
});

test('uploadPhotoCover stores the manual image and 404s for unknown moments', async () => {
  const { service, calls } = buildService({ moment: { id: MOMENT_ID, content_type: 'photo' } });
  const res = await service.uploadPhotoCover(MOMENT_ID, { buffer: FAKE_JPEG, mimetype: 'image/jpeg' });
  assert.equal(res.thumbnail_url, `https://cdn.test/moment-previews/${MOMENT_ID}/cover.webp`);
  assert.equal(calls.uploads.length, 1);

  const missing = buildService({ moment: null });
  await assert.rejects(
    () => missing.service.uploadPhotoCover(MOMENT_ID, { buffer: FAKE_JPEG, mimetype: 'image/jpeg' }),
    (err) => err.statusCode === 404,
  );
});
