import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { AppError } from '../constants/errors.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { storageRepository as defaultStorageRepository } from '../repositories/storageRepository.js';

const execFilePromisified = promisify(execFile);

const YT_DLP_TIMEOUT_MS = 45_000;
const FFMPEG_TIMEOUT_MS = 30_000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;
const PREVIEW_DURATION_SECONDS = '3.5';
const MIN_VALID_PREVIEW_BYTES = 1024;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const PHOTO_CONTENT_TYPES = new Set(['photo', 'carousel']);

export function isPhotoMoment(moment) {
  if (!moment) return false;
  if (PHOTO_CONTENT_TYPES.has(moment.content_type)) return true;
  try {
    const parsed = new URL(String(moment.external_url || ''));
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if ((host === 'instagram.com' || host === 'm.instagram.com') && parsed.pathname.startsWith('/p/')) {
      return true;
    }
    return /\.(png|jpe?g|webp|gif)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

function assertHttpUrl(externalUrl) {
  if (typeof externalUrl !== 'string' || !externalUrl.trim()) {
    throw AppError.unprocessable('Link externo do vídeo inválido para geração de prévia.');
  }
  let parsed;
  try {
    parsed = new URL(externalUrl.trim());
  } catch {
    throw AppError.unprocessable('Link externo do vídeo inválido para geração de prévia.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw AppError.unprocessable('O link externo do vídeo deve usar HTTP ou HTTPS.');
  }
  return parsed.href;
}

function normalizeCookiesContent(rawCookies) {
  if (typeof rawCookies !== 'string') return null;
  const trimmed = rawCookies.trim();
  if (!trimmed) return null;
  if (!trimmed.includes('\n') && trimmed.includes('\\n')) {
    return trimmed.replace(/\\n/g, '\n');
  }
  return trimmed;
}

async function hasUsableFile(filePath, minBytes = 1) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() && stat.size >= minBytes;
  } catch {
    return false;
  }
}

async function findDownloadedSourceFile(tmpDir) {
  const entries = await fs.readdir(tmpDir);
  const candidate = entries.find(
    (name) =>
      name.startsWith('source.') &&
      !name.endsWith('.part') &&
      !name.endsWith('.ytdl'),
  );
  return candidate ? path.join(tmpDir, candidate) : null;
}

export function createPreviewService({
  storageRepository = defaultStorageRepository,
  momentRepository = defaultMomentRepository,
  runCommand = execFilePromisified,
  tmpBaseDir = os.tmpdir(),
  getInstagramCookies = () => process.env.INSTAGRAM_COOKIES,
  fetchImpl = (...args) => globalThis.fetch(...args),
} = {}) {
  async function writeCookiesFile(tmpDir, rawCookies) {
    const cookiesContent = normalizeCookiesContent(rawCookies);
    if (!cookiesContent) return null;
    const cookiesPath = path.join(tmpDir, 'cookies.txt');
    await fs.writeFile(cookiesPath, cookiesContent, 'utf8');
    return cookiesPath;
  }

  // 1st source: yt-dlp metadata. Instagram image posts have no video formats, so
  // --ignore-no-formats-error is required to still get the thumbnails list.
  async function findPhotoUrlViaYtDlp(normalizedUrl, cookiesPath) {
    try {
      const { stdout } = await runCommand(
        'yt-dlp',
        [
          '--no-playlist',
          '--no-warnings',
          '--skip-download',
          '--ignore-no-formats-error',
          '--dump-single-json',
          ...(cookiesPath ? ['--cookies', cookiesPath] : []),
          normalizedUrl,
        ],
        { timeout: YT_DLP_TIMEOUT_MS, maxBuffer: MAX_BUFFER_BYTES },
      );
      const info = JSON.parse(String(stdout || '{}'));
      const first = Array.isArray(info.entries) && info.entries.length ? info.entries[0] : info;
      const thumbs = Array.isArray(first.thumbnails) ? first.thumbnails : [];
      const best = [...thumbs]
        .filter((t) => t && typeof t.url === 'string')
        .sort((a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0))[0];
      return best?.url || first.thumbnail || info.thumbnail || null;
    } catch {
      return null;
    }
  }

  // 2nd source: Open Graph image of the public post page.
  async function findPhotoUrlViaOpenGraph(normalizedUrl) {
    try {
      const res = await fetchImpl(normalizedUrl, {
        headers: { 'User-Agent': 'facebookexternalhit/1.1', Accept: 'text/html' },
        redirect: 'follow',
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return null;
      const html = await res.text();
      const match =
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
      return match ? match[1].replace(/&amp;/g, '&') : null;
    } catch {
      return null;
    }
  }

  async function downloadImage(imageUrl) {
    const res = await fetchImpl(imageUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw AppError.unprocessable('Não foi possível baixar a foto do post.');
    }
    const contentType = String(res.headers?.get?.('content-type') || '').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      throw AppError.unprocessable('O link encontrado não é uma imagem.');
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 512 || buffer.length > MAX_PHOTO_BYTES) {
      throw AppError.unprocessable('A foto do post é inválida ou grande demais.');
    }
    return { buffer, contentType };
  }

  // Shared by the automatic flow and the manual admin upload: normalizes to WebP
  // (max 1080px wide) when ffmpeg is available, otherwise stores the original.
  async function storePhotoCover(momentId, { buffer, contentType }, tmpDir) {
    let finalBuffer = buffer;
    let finalType = contentType;
    let filename = `cover.${(contentType.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`;
    try {
      const srcPath = path.join(tmpDir, 'cover-source');
      const outPath = path.join(tmpDir, 'cover.webp');
      await fs.writeFile(srcPath, buffer);
      await runCommand(
        'ffmpeg',
        ['-y', '-i', srcPath, '-vf', "scale='min(1080,iw)':-2", '-frames:v', '1', '-q:v', '80', outPath],
        { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: MAX_BUFFER_BYTES },
      );
      if (await hasUsableFile(outPath, 256)) {
        finalBuffer = await fs.readFile(outPath);
        finalType = 'image/webp';
        filename = 'cover.webp';
      }
    } catch {
      // keep original image
    }

    const upload = await storageRepository.uploadMomentPreviewFile({
      momentId,
      filename,
      buffer: finalBuffer,
      contentType: finalType,
    });
    const updatedMoment = await momentRepository.update(momentId, {
      thumbnail_url: upload.publicUrl,
      preview_url: null,
    });
    return {
      moment_id: momentId,
      preview_url: null,
      thumbnail_url: upload.publicUrl,
      moment: updatedMoment,
    };
  }

  async function withTmpDir(momentId, fn) {
    const safeMomentId = String(momentId).replace(/[^a-zA-Z0-9_-]/g, '');
    const tmpDir = path.join(
      tmpBaseDir,
      `vf-photo-${safeMomentId}-${crypto.randomBytes(4).toString('hex')}`,
    );
    await fs.mkdir(tmpDir, { recursive: true });
    try {
      return await fn(tmpDir);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  async function generatePhotoCover(momentId, externalUrl, options = {}) {
    if (!momentId || typeof momentId !== 'string') {
      throw AppError.badRequest('Identificador do lance inválido.');
    }
    const normalizedUrl = assertHttpUrl(externalUrl);

    return withTmpDir(momentId, async (tmpDir) => {
      let imageUrl = null;
      if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(new URL(normalizedUrl).pathname)) {
        imageUrl = normalizedUrl;
      } else {
        const rawCookies =
          options.instagramCookies !== undefined ? options.instagramCookies : getInstagramCookies();
        const cookiesPath = await writeCookiesFile(tmpDir, rawCookies);
        imageUrl =
          (await findPhotoUrlViaYtDlp(normalizedUrl, cookiesPath)) ||
          (await findPhotoUrlViaOpenGraph(normalizedUrl));
      }

      if (!imageUrl) {
        throw AppError.unprocessable(
          'Não foi possível encontrar a foto deste post automaticamente. Envie a imagem manualmente em "Enviar foto".',
        );
      }

      const image = await downloadImage(imageUrl);
      return storePhotoCover(momentId, image, tmpDir);
    });
  }

  async function uploadPhotoCover(momentId, file) {
    if (!file?.buffer) {
      throw AppError.badRequest('Envie uma imagem PNG, JPG ou WEBP.');
    }
    const moment = await momentRepository.findById(momentId, { includeUnavailable: true });
    if (!moment) throw AppError.notFound('Lance não encontrado.');
    return withTmpDir(momentId, (tmpDir) =>
      storePhotoCover(momentId, { buffer: file.buffer, contentType: file.mimetype }, tmpDir),
    );
  }

  async function runFfmpegPreview(sourcePath, previewPath, startSeconds) {
    const args = [
      '-y',
      '-ss',
      String(startSeconds),
      '-i',
      sourcePath,
      '-t',
      PREVIEW_DURATION_SECONDS,
      '-an',
      '-vf',
      'scale=360:-2,fps=20',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '28',
      '-preset',
      'veryfast',
      '-movflags',
      '+faststart',
      previewPath,
    ];
    await runCommand('ffmpeg', args, {
      timeout: FFMPEG_TIMEOUT_MS,
      maxBuffer: MAX_BUFFER_BYTES,
    });
  }

  async function runFfmpegPoster(sourcePath, posterPath, startSeconds) {
    const args = [
      '-y',
      '-ss',
      String(startSeconds),
      '-i',
      sourcePath,
      '-frames:v',
      '1',
      '-vf',
      'scale=360:-2',
      '-c:v',
      'libwebp',
      '-quality',
      '75',
      posterPath,
    ];
    await runCommand('ffmpeg', args, {
      timeout: FFMPEG_TIMEOUT_MS,
      maxBuffer: MAX_BUFFER_BYTES,
    });
  }

  async function generateMomentPreview(momentId, externalUrl, options = {}) {
    if (!momentId || typeof momentId !== 'string') {
      throw AppError.badRequest('Identificador do vídeo inválido.');
    }

    const normalizedUrl = assertHttpUrl(externalUrl);
    const safeMomentId = momentId.replace(/[^a-zA-Z0-9_-]/g, '');
    const uniqueSuffix = crypto.randomBytes(4).toString('hex');
    const tmpDir = path.join(tmpBaseDir, `vf-preview-${safeMomentId}-${uniqueSuffix}`);

    const parsedStart = Number(options.startSeconds);
    const requestedStart =
      options.startSeconds !== undefined &&
      options.startSeconds !== null &&
      Number.isFinite(parsedStart) &&
      parsedStart >= 0
        ? parsedStart
        : 1;

    await fs.mkdir(tmpDir, { recursive: true });

    try {
      // 1. Optional Instagram cookies file for yt-dlp
      const rawCookies =
        options.instagramCookies !== undefined
          ? options.instagramCookies
          : getInstagramCookies();
      const cookiesContent = normalizeCookiesContent(rawCookies);
      let cookiesPath = null;
      if (cookiesContent) {
        cookiesPath = path.join(tmpDir, 'cookies.txt');
        await fs.writeFile(cookiesPath, cookiesContent, 'utf8');
      }

      // 2. Download source video via yt-dlp (capped at 720p & 50MB, 45s timeout)
      const ytDlpArgs = [
        '--no-playlist',
        '--no-warnings',
        '-f',
        'bv*[height<=720]+ba/b[height<=720]/b',
        '--max-filesize',
        '50M',
        '--merge-output-format',
        'mp4',
        '-o',
        path.join(tmpDir, 'source.%(ext)s'),
        ...(cookiesPath ? ['--cookies', cookiesPath] : []),
        normalizedUrl,
      ];

      await runCommand('yt-dlp', ytDlpArgs, {
        timeout: YT_DLP_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER_BYTES,
      });

      const sourcePath = await findDownloadedSourceFile(tmpDir);
      if (!sourcePath) {
        throw AppError.internal(
          'Não foi possível localizar o vídeo baixado para gerar a prévia.',
        );
      }

      // 3. Encode silent 3.5s MP4 preview (with fallback to 0s for short clips)
      const previewPath = path.join(tmpDir, 'preview.mp4');
      let effectiveStart = requestedStart;

      try {
        await runFfmpegPreview(sourcePath, previewPath, effectiveStart);
        if (!(await hasUsableFile(previewPath, MIN_VALID_PREVIEW_BYTES))) {
          throw new Error('Generated preview too small at requested start offset.');
        }
      } catch (firstErr) {
        if (effectiveStart > 0) {
          effectiveStart = 0;
          await runFfmpegPreview(sourcePath, previewPath, 0);
        } else {
          throw firstErr;
        }
      }

      if (!(await hasUsableFile(previewPath, 1))) {
        throw AppError.internal('Falha ao gerar o arquivo MP4 de prévia.');
      }

      // 4. Extract static WebP poster at effectiveStart (with fallback to 0s)
      const posterPath = path.join(tmpDir, 'poster.webp');
      try {
        await runFfmpegPoster(sourcePath, posterPath, effectiveStart);
        if (!(await hasUsableFile(posterPath, 1))) {
          throw new Error('Generated poster is empty.');
        }
      } catch (posterErr) {
        if (effectiveStart > 0) {
          await runFfmpegPoster(sourcePath, posterPath, 0);
        } else {
          throw posterErr;
        }
      }

      if (!(await hasUsableFile(posterPath, 1))) {
        throw AppError.internal('Falha ao gerar o poster WebP do vídeo.');
      }

      // 5. Upload preview.mp4 and poster.webp to Supabase Storage (moment-previews)
      const [previewBuffer, posterBuffer] = await Promise.all([
        fs.readFile(previewPath),
        fs.readFile(posterPath),
      ]);

      const [previewUpload, posterUpload] = await Promise.all([
        storageRepository.uploadMomentPreviewFile({
          momentId,
          filename: 'preview.mp4',
          buffer: previewBuffer,
          contentType: 'video/mp4',
        }),
        storageRepository.uploadMomentPreviewFile({
          momentId,
          filename: 'poster.webp',
          buffer: posterBuffer,
          contentType: 'image/webp',
        }),
      ]);

      // 6. Persist public URLs on public.moments
      const updatedMoment = await momentRepository.update(momentId, {
        preview_url: previewUpload.publicUrl,
        thumbnail_url: posterUpload.publicUrl,
      });

      return {
        moment_id: momentId,
        preview_url: previewUpload.publicUrl,
        thumbnail_url: posterUpload.publicUrl,
        start_seconds: effectiveStart,
        moment: updatedMoment,
      };
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  async function regenerateMomentPreview(momentId, options = {}) {
    const moment = await momentRepository.findById(momentId, {
      includeUnavailable: true,
    });
    if (!moment) {
      throw AppError.notFound('Vídeo não encontrado.');
    }
    if (!moment.external_url) {
      throw AppError.unprocessable(
        'Este vídeo não possui link externo para gerar a prévia.',
      );
    }

    // Photos have nothing to animate: fetch the post's image as the card cover
    if (isPhotoMoment(moment)) {
      const result = await generatePhotoCover(moment.id, moment.external_url, options);
      if (!PHOTO_CONTENT_TYPES.has(moment.content_type)) {
        // e.g. an Instagram /p/ post saved as "reel": fix its Bento format too
        const fixed = await momentRepository.update(moment.id, {
          content_type: 'photo',
          card_size: '1:1',
        });
        return { ...result, moment: fixed || result.moment };
      }
      return result;
    }

    return generateMomentPreview(moment.id, moment.external_url, options);
  }

  return {
    generateMomentPreview,
    regenerateMomentPreview,
    generatePhotoCover,
    uploadPhotoCover,
  };
}

export const previewService = createPreviewService();

export function generatePhotoCover(momentId, externalUrl, options = {}) {
  return previewService.generatePhotoCover(momentId, externalUrl, options);
}

export function generateMomentPreview(momentId, externalUrl, options = {}) {
  return previewService.generateMomentPreview(momentId, externalUrl, options);
}
