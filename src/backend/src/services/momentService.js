import { MOMENT_CATEGORIES } from '../constants/domain.js';
import { AppError } from '../constants/errors.js';
import { getStatesForRegionFilter } from '../constants/regions.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { computeHotFlags } from './engagementScoring.js';

const CATEGORY_SET = new Set(MOMENT_CATEGORIES);

export function resolveVideoEmbed(externalUrl) {
  if (typeof externalUrl !== 'string' || !externalUrl.trim()) {
    return { platform: 'other', embed_url: null };
  }

  let parsed;
  try {
    parsed = new URL(externalUrl.trim());
  } catch {
    return { platform: 'other', embed_url: null };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const pathname = parsed.pathname;

  // YouTube Shorts / Watch / youtu.be — native iframe supported without external JS SDKs (D08, C06)
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const shortsMatch = pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (shortsMatch) {
      return {
        platform: 'youtube_shorts',
        embed_url: `https://www.youtube.com/embed/${shortsMatch[1]}`,
      };
    }
    const watchId = parsed.searchParams.get('v');
    if (pathname === '/watch' && watchId && /^[A-Za-z0-9_-]{11}$/.test(watchId)) {
      return {
        platform: 'youtube_shorts',
        embed_url: `https://www.youtube.com/embed/${watchId}`,
      };
    }
  }

  if (host === 'youtu.be') {
    const shortLinkMatch = pathname.match(/^\/([A-Za-z0-9_-]{11})/);
    if (shortLinkMatch) {
      return {
        platform: 'youtube_shorts',
        embed_url: `https://www.youtube.com/embed/${shortLinkMatch[1]}`,
      };
    }
  }

  // TikTok — native iframe embed v2 without external JS SDKs
  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    const tiktokMatch = pathname.match(/\/video\/(\d+)/);
    if (tiktokMatch) {
      return {
        platform: 'tiktok',
        embed_url: `https://www.tiktok.com/embed/v2/${tiktokMatch[1]}`,
      };
    }
    return { platform: 'tiktok', embed_url: null };
  }

  // Instagram Reels — uses 9:16 cover + direct link fallback to avoid third-party CDN JS scripts (C06, D08)
  if (host === 'instagram.com' || host === 'm.instagram.com') {
    return { platform: 'instagram_reels', embed_url: null };
  }

  return { platform: 'other', embed_url: null };
}

export function detectMomentFormat(externalUrl) {
  if (typeof externalUrl !== 'string' || !externalUrl.trim()) {
    return { content_type: 'reel', card_size: '9:16' };
  }

  let parsed;
  try {
    parsed = new URL(externalUrl.trim());
  } catch {
    return { content_type: 'reel', card_size: '9:16' };
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const pathname = parsed.pathname.toLowerCase();

  if (
    host === 'twitch.tv' ||
    host === 'kick.com' ||
    ((host === 'youtube.com' || host === 'm.youtube.com') && pathname.startsWith('/live/'))
  ) {
    return { content_type: 'live', card_size: '16:9' };
  }

  if (
    (host === 'youtube.com' || host === 'm.youtube.com') &&
    pathname.startsWith('/shorts/')
  ) {
    return { content_type: 'reel', card_size: '9:16' };
  }

  if (
    host === 'youtu.be' ||
    ((host === 'youtube.com' || host === 'm.youtube.com') && pathname === '/watch')
  ) {
    return { content_type: 'highlight', card_size: '16:9' };
  }

  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    return { content_type: 'reel', card_size: '9:16' };
  }

  if (host === 'instagram.com' || host === 'm.instagram.com') {
    if (pathname.startsWith('/reel/') || pathname.startsWith('/reels/')) {
      return { content_type: 'reel', card_size: '9:16' };
    }
    if (pathname.startsWith('/p/')) {
      return { content_type: 'photo', card_size: '1:1' };
    }
  }

  if (/\.(png|jpe?g|webp|gif)$/i.test(pathname)) {
    return { content_type: 'photo', card_size: '3:4' };
  }

  return { content_type: 'reel', card_size: '9:16' };
}

export function createMomentService({
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    resolveVideoEmbed,
    detectMomentFormat,

    async listMoments({
      category = 'all',
      region = 'ALL',
      creatorId = null,
      tournamentId = null,
      matchId = null,
      playerId = null,
      page = 1,
      limit = 24,
    } = {}) {
      const normalizedCategory =
        typeof category === 'string' ? category.trim().toLowerCase() : 'all';
      if (normalizedCategory !== 'all' && !CATEGORY_SET.has(normalizedCategory)) {
        throw AppError.badRequest('Categoria de vídeo inválida.');
      }

      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await momentRepository.findMany({
        category: normalizedCategory,
        stateCodes,
        creatorId,
        tournamentId,
        matchId,
        playerId,
        onlyAvailable: true,
        page,
        limit,
      });

      return {
        items: computeHotFlags(items || []),
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 24,
            total,
          },
        },
      };
    },

    async getMomentById(id) {
      const moment = await momentRepository.findById(id, { includeUnavailable: false });
      if (!moment) {
        throw AppError.notFound('Vídeo não encontrado.');
      }
      return moment;
    },

    async listAdminMoments({
      category = 'all',
      region = 'ALL',
      creatorId = null,
      tournamentId = null,
      matchId = null,
      playerId = null,
      page = 1,
      limit = 24,
    } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await momentRepository.findMany({
        category,
        stateCodes,
        creatorId,
        tournamentId,
        matchId,
        playerId,
        onlyAvailable: false,
        page,
        limit,
      });

      return {
        items: computeHotFlags(items || []),
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 24,
            total,
          },
        },
      };
    },

    async likeMoment(id) {
      const updated = await momentRepository.incrementLikes(id);
      if (!updated) {
        throw AppError.notFound('Vídeo não encontrado.');
      }
      return {
        id: updated.id,
        likes_count: Number(updated.likes_count) || 0,
      };
    },

    async reactToMoment(id, kind) {
      const updated = await momentRepository.incrementReaction(id, kind);
      if (!updated) {
        throw AppError.notFound('Vídeo não encontrado.');
      }
      const reactions = {
        brabo: Number(updated.reactions?.brabo) || 0,
        absurdo: Number(updated.reactions?.absurdo) || 0,
        respeito: Number(updated.reactions?.respeito) || 0,
      };
      return {
        id: updated.id || id,
        kind,
        reactions,
      };
    },

    async createMoment(payload) {
      const resolved = resolveVideoEmbed(payload.external_url);
      const detected = detectMomentFormat(payload.external_url);
      const contentType = payload.content_type || detected.content_type;
      const cardSize = payload.card_size || detected.card_size;
      const isLive =
        payload.is_live !== undefined ? Boolean(payload.is_live) : contentType === 'live';

      return momentRepository.create({
        ...payload,
        platform: resolved.platform,
        embed_url: resolved.embed_url,
        content_type: contentType,
        card_size: cardSize,
        is_live: isLive,
        data_origin: 'manual_curation',
      });
    },

    async updateMoment(id, payload) {
      const updateData = { ...payload };
      if (payload.external_url) {
        const resolved = resolveVideoEmbed(payload.external_url);
        updateData.platform = resolved.platform;
        updateData.embed_url = resolved.embed_url;
      }

      const updated = await momentRepository.update(id, updateData);
      if (!updated) {
        throw AppError.notFound('Vídeo não encontrado.');
      }
      return updated;
    },

    async deleteMoment(id) {
      const removed = await momentRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Vídeo não encontrado.');
      }
      return true;
    },
  };
}

export const momentService = createMomentService();
