import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { AppError } from '../constants/errors.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { monitoredProfileRepository as defaultMonitoredProfileRepository } from '../repositories/monitoredProfileRepository.js';
import { submissionRepository as defaultSubmissionRepository } from '../repositories/submissionRepository.js';
import { detectMomentFormat, resolveVideoEmbed } from './momentService.js';

const execFilePromisified = promisify(execFile);

const YT_DLP_TIMEOUT_MS = 45_000;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;
const MAX_ITEMS_PER_PROFILE = 5;
const APIFY_INSTAGRAM_ACTOR = 'apify~instagram-scraper';
// Re-scan a little before the last check so posts indexed late are not missed
const APIFY_NEWER_THAN_OVERLAP_MS = 30 * 60 * 1000;

export function buildApifyNewerThan(lastCheckedAt, now = Date.now()) {
  const last = lastCheckedAt ? Date.parse(lastCheckedAt) : NaN;
  if (!Number.isFinite(last) || last > now) return '1 day';
  const from = new Date(Math.max(last - APIFY_NEWER_THAN_OVERLAP_MS, now - 7 * 24 * 3600 * 1000));
  return from.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function mapApifyPostFormat(item = {}) {
  const type = String(item.type || '').toLowerCase();
  const isVideo = type === 'video' || item.productType === 'clips' || Boolean(item.videoUrl);
  if (isVideo) return { segment: 'reel', content_type: 'reel', card_size: '9:16' };
  if (type === 'sidecar') return { segment: 'p', content_type: 'carousel', card_size: '1:1' };
  return { segment: 'p', content_type: 'photo', card_size: '1:1' };
}
const MATCHDAY_COOLDOWN_MS = 25 * 60 * 1000;
const DEFAULT_MORNING_WINDOW = '07:00-10:00';
const DEFAULT_RADAR_TIMEZONE = 'America/Belem';

function parseWindowBounds(windowStr = DEFAULT_MORNING_WINDOW) {
  const match = String(windowStr || DEFAULT_MORNING_WINDOW)
    .trim()
    .match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
  if (!match) {
    return { startHour: 7, startMinute: 0, endHour: 10, endMinute: 0 };
  }
  return {
    startHour: Number(match[1]),
    startMinute: Number(match[2]),
    endHour: Number(match[3]),
    endMinute: Number(match[4]),
  };
}

function getTimePartsInTimezone(dateInput, tz = DEFAULT_RADAR_TIMEZONE) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((p) => p.type !== 'literal')
      .map((p) => [p.type, p.value]),
  );
  const hour = Number(parts.hour) === 24 ? 0 : Number(parts.hour);
  const minute = Number(parts.minute);
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
    minute,
    totalMinutes: hour * 60 + minute,
  };
}

export function isWithinMorningWindow(
  now = new Date(),
  windowStr = DEFAULT_MORNING_WINDOW,
  tz = DEFAULT_RADAR_TIMEZONE,
) {
  const { startHour, startMinute, endHour, endMinute } = parseWindowBounds(windowStr);
  const { totalMinutes } = getTimePartsInTimezone(now, tz);
  const startTotal = startHour * 60 + startMinute;
  const endTotal = endHour * 60 + endMinute;
  return totalMinutes >= startTotal && totalMinutes < endTotal;
}

function wasCheckedDuringCurrentMorningWindow(
  lastCheckedAt,
  nowDate,
  windowStr = DEFAULT_MORNING_WINDOW,
  tz = DEFAULT_RADAR_TIMEZONE,
) {
  if (!lastCheckedAt) return false;
  const lastMs = Date.parse(lastCheckedAt);
  if (Number.isNaN(lastMs)) return false;

  const nowParts = getTimePartsInTimezone(nowDate, tz);
  const lastParts = getTimePartsInTimezone(new Date(lastMs), tz);
  if (lastParts.dateKey !== nowParts.dateKey) return false;

  const { startHour, startMinute } = parseWindowBounds(windowStr);
  const startTotal = startHour * 60 + startMinute;
  return lastParts.totalMinutes >= startTotal;
}

const CATEGORY_HINT_TO_ENUM = Object.freeze({
  goals: 'goals',
  gol: 'goals',
  gols: 'goals',
  edits: 'edits',
  edit: 'edits',
  narrations: 'narrations',
  narracao: 'narrations',
  narracoes: 'narrations',
  highlights: 'highlights',
  highlight: 'highlights',
  melhores: 'highlights',
  dribbles: 'dribbles',
  drible: 'dribbles',
  dribles: 'dribbles',
  saves: 'saves',
  defesa: 'saves',
  defesas: 'saves',
  memes: 'memes',
  meme: 'memes',
  torcida: 'memes',
  arquivo: 'highlights',
});

export function mapCategoryHintToEnum(hint) {
  if (typeof hint !== 'string' || !hint.trim()) return 'highlights';
  const normalized = hint
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  return CATEGORY_HINT_TO_ENUM[normalized] || 'highlights';
}

export function canonicalizeMediaUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

    // Strip volatile tracking params while preserving YouTube ?v=
    const trackingParams = ['igsh', 'igshid', 'si', 'feature', 'utm_source', 'utm_medium', 'utm_campaign', 'fbclid'];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }

    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'instagram.com' || host === 'm.instagram.com') {
      const reelMatch = parsed.pathname.match(/\/(reel|reels|p)\/([A-Za-z0-9_-]+)/i);
      if (reelMatch) {
        const segment = reelMatch[1].toLowerCase() === 'p' ? 'p' : 'reel';
        return `https://www.instagram.com/${segment}/${reelMatch[2]}/`;
      }
    }

    if ((host === 'youtube.com' || host === 'm.youtube.com') && parsed.pathname.startsWith('/shorts/')) {
      const m = parsed.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
      if (m) return `https://www.youtube.com/shorts/${m[1]}`;
    }

    return parsed.href.replace(/\/$/, host.includes('instagram.com') ? '/' : '');
  } catch {
    return null;
  }
}

export function normalizeInstagramHandle(handleOrUrl) {
  const raw = String(handleOrUrl || '').trim();
  if (!raw) return '';
  try {
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      const parsed = new URL(raw);
      const firstSeg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return firstSeg.replace(/^@/, '').trim();
    }
  } catch {
    // fallback to plain handle cleanup
  }
  return raw.replace(/^@/, '').replace(/\/+$/, '').trim();
}

export function extractYouTubeChannelId(handleOrUrl) {
  const raw = String(handleOrUrl || '').trim();
  if (/^UC[A-Za-z0-9_-]{20,}$/.test(raw)) {
    return raw;
  }
  const urlMatch = raw.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})/i);
  if (urlMatch) {
    return urlMatch[1];
  }
  return null;
}

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

export function parseYouTubeRssXml(xml, limit = MAX_ITEMS_PER_PROFILE) {
  if (typeof xml !== 'string' || !xml.includes('<entry>')) return [];
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;

  while ((match = entryRegex.exec(xml)) !== null && entries.length < limit) {
    const block = match[1];
    const videoId = (block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1]?.trim();
    const rawTitle = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1]?.trim();
    const linkHref = (block.match(/<link[^>]+href="([^"]+)"/) || [])[1]?.trim();
    const thumbUrl = (block.match(/<media:thumbnail[^>]+url="([^"]+)"/) || [])[1]?.trim();
    const published = (block.match(/<published>([^<]+)<\/published>/) || [])[1]?.trim();
    const description = (block.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1]?.trim();

    const externalUrl =
      linkHref || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : null);
    if (!externalUrl) continue;

    entries.push({
      title: decodeXmlEntities(rawTitle || 'Novo vídeo no YouTube').slice(0, 150),
      external_url: canonicalizeMediaUrl(externalUrl) || externalUrl,
      thumbnail_url:
        thumbUrl || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null),
      context: description ? decodeXmlEntities(description).slice(0, 220) : null,
      published_at: published || null,
    });
  }

  return entries;
}

export function isCookieExpiredError(error) {
  // Ignore the echoed command line ("Command failed: yt-dlp ... --cookies /tmp/x/cookies.txt ...")
  // so the mere presence of the --cookies flag is never read as "cookie expired".
  const text = `${error?.message || ''} ${error?.stderr || ''} ${error?.stdout || ''}`
    .split(/\r?\n/)
    .filter((line) => !/^\s*command failed:/i.test(line))
    .join('\n')
    .replace(/--cookies\s+\S+/gi, '')
    .replace(/\S*cookies\.txt/gi, '')
    .toLowerCase();
  return (
    text.includes('login required') ||
    /\buse --cookies\b|\bcookies (are|have) (expired|invalid)|\bpass(ing)? cookies\b|\bcookies-from-browser\b|\bfresh cookies\b/.test(
      `${error?.message || ''} ${error?.stderr || ''}`.toLowerCase(),
    ) ||
    text.includes('sign in') ||
    text.includes('checkpoint') ||
    text.includes('challenge_required') ||
    text.includes('please wait a few minutes') ||
    text.includes('empty media response') ||
    text.includes('http error 401') ||
    text.includes('http error 403')
  );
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

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createRadarWorkerService({
  monitoredProfileRepository = defaultMonitoredProfileRepository,
  submissionRepository = defaultSubmissionRepository,
  momentRepository = defaultMomentRepository,
  matchRepository = defaultMatchRepository,
  fetchFn = globalThis.fetch,
  runCommand = execFilePromisified,
  sleepFn = defaultSleep,
  tmpBaseDir = os.tmpdir(),
  getEnv = () => process.env,
  minInstagramDelayMs = 2500,
  maxInstagramDelayMs = 5500,
} = {}) {
  let isScanning = false;
  let lastRunSummary = null;
  let runtimeCookieState = null; // null | 'ok' | 'expired'

  function getInstagramCookieHealth(profiles = []) {
    const envVars = getEnv() || {};
    if (envVars.APIFY_TOKEN && String(envVars.APIFY_TOKEN).trim()) {
      return {
        status: 'apify',
        label: 'Apify ativo (sem risco de cookie)',
      };
    }

    const hasCookies = Boolean(normalizeCookiesContent(envVars.INSTAGRAM_COOKIES));
    if (!hasCookies) {
      return {
        status: 'missing',
        label: 'Cookie ausente (configure INSTAGRAM_COOKIES ou APIFY_TOKEN)',
      };
    }

    const hasExpiredProfile = (profiles || []).some(
      (p) => p.platform === 'instagram' && p.last_status === 'cookie_expired',
    );
    if (runtimeCookieState === 'expired' || hasExpiredProfile) {
      return {
        status: 'expired',
        label: 'Cookie expirado — atualize INSTAGRAM_COOKIES no Railway',
      };
    }

    return {
      status: 'ok',
      label: 'INSTAGRAM_COOKIES OK',
    };
  }

  async function resolveYouTubeChannelId(handleOrUrl, youtubeApiKey) {
    const direct = extractYouTubeChannelId(handleOrUrl);
    if (direct) return direct;

    const raw = String(handleOrUrl || '').trim();
    const handle = raw.startsWith('http')
      ? (raw.match(/youtube\.com\/(@[A-Za-z0-9._-]+)/i) || [])[1] || null
      : raw.startsWith('@')
        ? raw
        : `@${raw}`;

    if (youtubeApiKey && handle) {
      const apiUrl = `https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${encodeURIComponent(
        handle.replace(/^@/, ''),
      )}&key=${encodeURIComponent(youtubeApiKey)}`;
      const res = await fetchFn(apiUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.ok) {
        const json = await res.json();
        const foundId = json?.items?.[0]?.id;
        if (foundId) return foundId;
      }
    }

    // Fallback: fetch public YouTube handle page and extract channelId
    const pageUrl = raw.startsWith('http')
      ? raw
      : `https://www.youtube.com/${handle}`;
    const res = await fetchFn(pageUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; VarzeaFutsalRadar/1.0)' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Não foi possível resolver o canal YouTube (${res.status}).`);
    }
    const html = await res.text();
    const idMatch =
      html.match(/"channelId":"(UC[A-Za-z0-9_-]{20,})"/) ||
      html.match(/"externalId":"(UC[A-Za-z0-9_-]{20,})"/) ||
      html.match(/channel_id=(UC[A-Za-z0-9_-]{20,})/);
    if (!idMatch) {
      throw new Error('Channel ID do YouTube não encontrado. Informe o ID iniciando com UC...');
    }
    return idMatch[1];
  }

  async function collectYouTubeItems(profile) {
    const envVars = getEnv() || {};
    const youtubeApiKey = envVars.YOUTUBE_API_KEY?.trim() || null;
    const channelId = await resolveYouTubeChannelId(profile.handle_or_url, youtubeApiKey);

    if (youtubeApiKey) {
      const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(
        channelId,
      )}&order=date&type=video&maxResults=${MAX_ITEMS_PER_PROFILE}&key=${encodeURIComponent(
        youtubeApiKey,
      )}`;
      const res = await fetchFn(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.ok) {
        const json = await res.json();
        return (json?.items || [])
          .filter((item) => item?.id?.videoId)
          .map((item) => {
            const videoId = item.id.videoId;
            return {
              title: decodeXmlEntities(item.snippet?.title || 'Novo vídeo no YouTube').slice(0, 150),
              external_url: `https://www.youtube.com/watch?v=${videoId}`,
              thumbnail_url:
                item.snippet?.thumbnails?.high?.url ||
                `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              context: item.snippet?.description
                ? decodeXmlEntities(item.snippet.description).slice(0, 220)
                : null,
              published_at: item.snippet?.publishedAt || null,
            };
          });
      }
    }

    // Free, zero-block public YouTube RSS feed
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
      channelId,
    )}`;
    const rssRes = await fetchFn(rssUrl, {
      headers: { Accept: 'application/atom+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!rssRes.ok) {
      throw new Error(`Falha ao ler RSS do YouTube (${rssRes.status}).`);
    }
    const xml = await rssRes.text();
    return parseYouTubeRssXml(xml, MAX_ITEMS_PER_PROFILE);
  }

  // apify/instagram-scraper (posts feed): returns reels AND photos/carousels.
  // Billed per result, so `onlyPostsNewerThan` limits charges to posts published
  // after the previous scan of this profile (minus a small overlap).
  async function collectInstagramViaApify(username, apifyToken, { newerThan = '1 day' } = {}) {
    const endpoint = `https://api.apify.com/v2/acts/${APIFY_INSTAGRAM_ACTOR}/run-sync-get-dataset-items?token=${encodeURIComponent(
      apifyToken,
    )}`;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        directUrls: [`https://www.instagram.com/${username}/`],
        resultsType: 'posts',
        resultsLimit: MAX_ITEMS_PER_PROFILE,
        onlyPostsNewerThan: newerThan,
        addParentData: false,
      }),
      signal: AbortSignal.timeout(YT_DLP_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error(`Apify retornou HTTP ${res.status} para @${username}.`);
    }

    const items = await res.json();
    if (!Array.isArray(items)) return [];

    return items
      .filter((item) => item && !item.error)
      .slice(0, MAX_ITEMS_PER_PROFILE)
      .map((item) => {
        const format = mapApifyPostFormat(item);
        // Build the URL from shortCode + real type: the scraper reports every post
        // as /p/, which would turn videos into "photo" and break dedup with /reel/.
        const rawUrl = item.shortCode
          ? `https://www.instagram.com/${format.segment}/${item.shortCode}/`
          : item.url || null;
        const canonical = canonicalizeMediaUrl(rawUrl);
        if (!canonical) return null;

        const caption = String(item.caption || '').trim();
        const firstLine = caption.split(/\r?\n/)[0]?.trim() || '';
        const fallbackTitle = format.content_type === 'reel' ? `Reel de @${username}` : `Post de @${username}`;
        const title = (firstLine || fallbackTitle).slice(0, 150);

        return {
          title: title.length >= 3 ? title : fallbackTitle,
          external_url: canonical,
          thumbnail_url: item.displayUrl || item.thumbnailUrl || null,
          context: caption ? caption.slice(0, 220) : null,
          published_at: item.timestamp || null,
          content_type: format.content_type,
          card_size: format.card_size,
        };
      })
      .filter(Boolean);
  }

  async function collectInstagramViaYtDlp(username, rawCookies) {
    const cookiesContent = normalizeCookiesContent(rawCookies);
    if (!cookiesContent) {
      const err = new Error(
        'INSTAGRAM_COOKIES não configurado e APIFY_TOKEN ausente. Configure um deles no Railway.',
      );
      err.isCookieExpired = true;
      throw err;
    }

    const tmpDir = path.join(
      tmpBaseDir,
      `vf-radar-${crypto.randomBytes(4).toString('hex')}`,
    );
    await fs.mkdir(tmpDir, { recursive: true });

    try {
      const cookiesPath = path.join(tmpDir, 'cookies.txt');
      await fs.writeFile(cookiesPath, cookiesContent, 'utf8');

      const profileUrl = `https://www.instagram.com/${username}/reels/`;
      const args = [
        '--flat-playlist',
        '--dump-json',
        '--playlist-end',
        String(MAX_ITEMS_PER_PROFILE),
        '--no-warnings',
        '--cookies',
        cookiesPath,
        profileUrl,
      ];

      const { stdout } = await runCommand('yt-dlp', args, {
        timeout: YT_DLP_TIMEOUT_MS,
        maxBuffer: MAX_BUFFER_BYTES,
      });

      const lines = String(stdout || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const results = [];
      for (const line of lines.slice(0, MAX_ITEMS_PER_PROFILE)) {
        try {
          const entry = JSON.parse(line);
          const rawUrl =
            entry.webpage_url ||
            entry.url ||
            (entry.id ? `https://www.instagram.com/reel/${entry.id}/` : null);
          const canonical = canonicalizeMediaUrl(rawUrl);
          if (!canonical) continue;

          const rawTitle = String(entry.title || entry.description || '').trim();
          const title = (rawTitle.split(/\r?\n/)[0] || `Reel de @${username}`).slice(0, 150);

          results.push({
            title: title.length >= 3 ? title : `Reel de @${username}`,
            external_url: canonical,
            thumbnail_url: entry.thumbnail || entry.thumbnails?.[0]?.url || null,
            context: entry.description ? String(entry.description).slice(0, 220) : null,
            published_at: null,
          });
        } catch {
          // Skip malformed NDJSON line
        }
      }

      runtimeCookieState = 'ok';
      return results;
    } catch (error) {
      if (isCookieExpiredError(error)) {
        runtimeCookieState = 'expired';
        error.isCookieExpired = true;
      }
      throw error;
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  async function collectInstagramItems(profile) {
    const envVars = getEnv() || {};
    const username = normalizeInstagramHandle(profile.handle_or_url);
    if (!username) {
      throw new Error('Handle do Instagram inválido.');
    }

    const apifyToken = envVars.APIFY_TOKEN?.trim() || null;
    if (apifyToken) {
      return collectInstagramViaApify(username, apifyToken, {
        // Failed scans also stamp last_checked_at; only a successful one proves
        // that everything before it was already read.
        newerThan: buildApifyNewerThan(
          profile.last_status === 'ok' ? profile.last_checked_at : null,
        ),
      });
    }

    return collectInstagramViaYtDlp(username, envVars.INSTAGRAM_COOKIES);
  }

  async function enqueueCapturedItems(profile, items, seenInRun) {
    let queued = 0;
    let skipped = 0;
    const category = mapCategoryHintToEnum(profile.category_hint);

    for (const item of items) {
      const canonicalUrl = canonicalizeMediaUrl(item.external_url);
      if (!canonicalUrl) continue;

      if (seenInRun.has(canonicalUrl)) {
        skipped += 1;
        continue;
      }
      seenInRun.add(canonicalUrl);

      const [existsInQueue, existsInMoments] = await Promise.all([
        submissionRepository.existsByExternalUrl(canonicalUrl),
        momentRepository.existsByExternalUrl(canonicalUrl),
      ]);

      if (existsInQueue || existsInMoments) {
        skipped += 1;
        continue;
      }

      const resolved = resolveVideoEmbed(canonicalUrl);
      const detected = detectMomentFormat(canonicalUrl);

      // Absolute rule: 100% of radar items enter submissions as 'pending' — NEVER auto-publish!
      try {
        await submissionRepository.create({
          submission_type: 'moment',
          status: 'pending',
          data_origin: 'automated_scraper',
          proof_url: canonicalUrl,
          source_url_canonical: canonicalUrl,
          proof_image_path: null,
          contributor_name: `Radar: ${profile.label}`,
          contributor_contact: null,
          payload: {
            title: item.title,
            category,
            external_url: canonicalUrl,
            embed_url: resolved.embed_url,
            platform: resolved.platform,
            thumbnail_url: item.thumbnail_url || null,
            creator_name: profile.label,
            context: item.context || null,
            // Apify tells us the real post type (Video / Image / Sidecar)
            content_type: item.content_type || detected.content_type,
            card_size: item.card_size || detected.card_size,
            is_live: false,
            radar_profile_id: profile.id,
            radar_handle: profile.handle_or_url,
            radar_platform: profile.platform,
          },
        });
      } catch (err) {
        if (
          err?.code === '23505' ||
          err?.cause?.code === '23505' ||
          err?.statusCode === 409
        ) {
          skipped += 1;
          continue;
        }
        throw err;
      }

      queued += 1;
    }

    return { queued, skipped };
  }

  async function scanProfiles(profiles) {
    const seenInRun = new Set();
    const results = [];
    let totalQueued = 0;
    let totalSkipped = 0;
    let instagramIndex = 0;

    for (const profile of profiles) {
      // Safe random delay between Instagram profiles to protect Railway IP / cookies
      if (profile.platform === 'instagram' && instagramIndex > 0 && maxInstagramDelayMs > 0) {
        const span = Math.max(0, maxInstagramDelayMs - minInstagramDelayMs);
        const delayMs = minInstagramDelayMs + Math.floor(Math.random() * (span + 1));
        if (delayMs > 0) {
          await sleepFn(delayMs);
        }
      }
      if (profile.platform === 'instagram') {
        instagramIndex += 1;
      }

      const checkedAt = new Date().toISOString();
      try {
        const items =
          profile.platform === 'youtube'
            ? await collectYouTubeItems(profile)
            : await collectInstagramItems(profile);

        const { queued, skipped } = await enqueueCapturedItems(profile, items, seenInRun);
        totalQueued += queued;
        totalSkipped += skipped;

        await monitoredProfileRepository.update(profile.id, {
          last_checked_at: checkedAt,
          last_status: 'ok',
          last_error: null,
        });

        results.push({
          profile_id: profile.id,
          label: profile.label,
          platform: profile.platform,
          status: 'ok',
          fetched: items.length,
          queued,
          skipped_duplicates: skipped,
        });
      } catch (error) {
        const cookieExpired = Boolean(error.isCookieExpired || isCookieExpiredError(error));
        const statusCode = cookieExpired ? 'cookie_expired' : 'error';
        const shortMsg = String(error.message || 'Erro ao varrer perfil').slice(0, 300);

        await monitoredProfileRepository
          .update(profile.id, {
            last_checked_at: checkedAt,
            last_status: statusCode,
            last_error: shortMsg,
          })
          .catch(() => {});

        results.push({
          profile_id: profile.id,
          label: profile.label,
          platform: profile.platform,
          status: statusCode,
          fetched: 0,
          queued: 0,
          skipped_duplicates: 0,
          error: shortMsg,
        });
      }
    }

    const updatedProfiles = await monitoredProfileRepository.findAll().catch(() => profiles);
    const summary = {
      ran_at: new Date().toISOString(),
      scanned_profiles: profiles.length,
      queued_items: totalQueued,
      skipped_duplicates: totalSkipped,
      errors: results.filter((r) => r.status !== 'ok').length,
      cookie_health: getInstagramCookieHealth(updatedProfiles),
      results,
    };

    lastRunSummary = summary;
    return summary;
  }

  return {
    async listProfilesWithStatus() {
      const profiles = await monitoredProfileRepository.findAll();
      return {
        profiles,
        status: {
          is_scanning: isScanning,
          cookie_health: getInstagramCookieHealth(profiles),
          last_run: lastRunSummary,
        },
      };
    },

    async createProfile(payload) {
      return monitoredProfileRepository.create({
        platform: payload.platform,
        handle_or_url: payload.handle_or_url.trim(),
        label: payload.label.trim(),
        category_hint: payload.category_hint || 'Gols',
        priority: payload.priority || 'matchday',
        is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true,
      });
    },

    async updateProfile(id, patch) {
      const updated = await monitoredProfileRepository.update(id, patch);
      if (!updated) {
        throw AppError.notFound('Perfil monitorado não encontrado.');
      }
      return updated;
    },

    async deleteProfile(id) {
      const removed = await monitoredProfileRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Perfil monitorado não encontrado.');
      }
      return true;
    },

    async runRadarScan({ profileId = null } = {}) {
      if (isScanning) {
        throw AppError.conflict('Já existe uma varredura do radar em andamento. Aguarde concluir.');
      }

      isScanning = true;
      try {
        let targets = [];
        if (profileId) {
          const single = await monitoredProfileRepository.findById(profileId);
          if (!single) {
            throw AppError.notFound('Perfil monitorado não encontrado.');
          }
          targets = [single];
        } else {
          targets = await monitoredProfileRepository.findActive();
        }

        return await scanProfiles(targets);
      } finally {
        isScanning = false;
      }
    },

    async runScheduledRadarCheck({ nowMs = Date.now() } = {}) {
      if (isScanning) {
        return { skipped: true, reason: 'already_running' };
      }

      isScanning = true;
      try {
        const activeProfiles = await monitoredProfileRepository.findActive();
        if (activeProfiles.length === 0) {
          return { skipped: true, reason: 'no_active_profiles', scanned_profiles: 0 };
        }

        const isMatchdayWindow = await matchRepository.hasActiveOrUpcomingMatchWindow();
        const envVars = getEnv() || {};
        const morningWindow = envVars.RADAR_MORNING_WINDOW || DEFAULT_MORNING_WINDOW;
        const nowDate = new Date(nowMs);
        const inMorningWindow = isWithinMorningWindow(
          nowDate,
          morningWindow,
          DEFAULT_RADAR_TIMEZONE,
        );

        const eligible = activeProfiles.filter((profile) => {
          const lastChecked = profile.last_checked_at ? Date.parse(profile.last_checked_at) : 0;
          const elapsed = Number.isNaN(lastChecked) ? Infinity : nowMs - lastChecked;

          if (profile.priority === 'matchday') {
            return isMatchdayWindow && elapsed >= MATCHDAY_COOLDOWN_MS;
          }
          // daily priority: strictly once inside morning window (America/Belem)
          return (
            inMorningWindow &&
            !wasCheckedDuringCurrentMorningWindow(
              profile.last_checked_at,
              nowDate,
              morningWindow,
              DEFAULT_RADAR_TIMEZONE,
            )
          );
        });

        if (eligible.length === 0) {
          return {
            skipped: true,
            reason:
              isMatchdayWindow || inMorningWindow
                ? 'cooldown_active'
                : 'outside_matchday_window',
            is_matchday_window: isMatchdayWindow,
            is_morning_window: inMorningWindow,
            scanned_profiles: 0,
          };
        }

        const summary = await scanProfiles(eligible);
        return {
          skipped: false,
          is_matchday_window: isMatchdayWindow,
          is_morning_window: inMorningWindow,
          ...summary,
        };
      } finally {
        isScanning = false;
      }
    },
  };
}

export const radarWorkerService = createRadarWorkerService();
