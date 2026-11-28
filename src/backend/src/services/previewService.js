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
} = {}) {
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

    return generateMomentPreview(moment.id, moment.external_url, options);
  }

  return {
    generateMomentPreview,
    regenerateMomentPreview,
  };
}

export const previewService = createPreviewService();

export function generateMomentPreview(momentId, externalUrl, options = {}) {
  return previewService.generateMomentPreview(momentId, externalUrl, options);
}
