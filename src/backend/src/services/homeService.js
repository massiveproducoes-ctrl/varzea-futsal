import { MOMENT_CATEGORIES } from '../constants/domain.js';
import { AppError } from '../constants/errors.js';
import {
  REGION_FILTERS,
  getStatesForRegionFilter,
} from '../constants/regions.js';
import { creatorRepository as defaultCreatorRepository } from '../repositories/creatorRepository.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { computeHotFlags } from './engagementScoring.js';

const REGION_FILTER_SET = new Set(REGION_FILTERS);
const MOMENT_CATEGORY_SET = new Set(MOMENT_CATEGORIES);

function toTimestamp(value) {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function sortCreatorsForHome(creators, latestPublishedMap = new Map()) {
  return [...creators].sort((a, b) => {
    if (Boolean(a.is_featured) !== Boolean(b.is_featured)) {
      return a.is_featured ? -1 : 1;
    }

    const latestA = toTimestamp(latestPublishedMap.get(a.id));
    const latestB = toTimestamp(latestPublishedMap.get(b.id));
    if (latestA !== latestB) {
      return latestB - latestA;
    }

    return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
  });
}

function getMatchHomePriority(match) {
  if (match.status === 'live') return 0;
  if (match.status === 'finished' && match.is_knockout) return 1;
  if (match.status === 'finished') return 2;
  if (match.status === 'scheduled') return 3;
  return 4;
}

export function sortMatchesForHome(matches) {
  return [...matches].sort((a, b) => {
    const prioA = getMatchHomePriority(a);
    const prioB = getMatchHomePriority(b);
    if (prioA !== prioB) return prioA - prioB;

    const timeA = toTimestamp(a.kickoff_at);
    const timeB = toTimestamp(b.kickoff_at);

    // Scheduled matches: nearest upcoming kickoff first (ASC)
    if (prioA === 3) {
      return timeA - timeB;
    }

    // Live and finished matches: most recent first (DESC)
    return timeB - timeA;
  });
}

export function sortMomentsForHome(moments) {
  return [...moments].sort((a, b) => {
    if (Boolean(a.is_live) !== Boolean(b.is_live)) {
      return a.is_live ? -1 : 1;
    }
    if (Boolean(a.is_featured) !== Boolean(b.is_featured)) {
      return a.is_featured ? -1 : 1;
    }
    return toTimestamp(b.published_at) - toTimestamp(a.published_at);
  });
}

export function createHomeService({
  creatorRepository = defaultCreatorRepository,
  matchRepository = defaultMatchRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async getHomeFeed({ region = 'ALL', momentCategory = 'all' } = {}) {
      const normalizedRegion =
        typeof region === 'string' ? region.trim().toUpperCase() : 'ALL';
      if (!REGION_FILTER_SET.has(normalizedRegion)) {
        throw AppError.badRequest('Filtro regional inválido.');
      }

      const normalizedCategory =
        typeof momentCategory === 'string'
          ? momentCategory.trim().toLowerCase()
          : 'all';
      if (
        normalizedCategory !== 'all' &&
        !MOMENT_CATEGORY_SET.has(normalizedCategory)
      ) {
        throw AppError.badRequest('Categoria de vídeo inválida.');
      }

      const stateCodes = getStatesForRegionFilter(normalizedRegion);

      const [rawCreators, latestPublishedMap, rawMatches, momentsResult] =
        await Promise.all([
          creatorRepository.findAllForHome(),
          momentRepository.findLatestPublishedAtByCreator(),
          matchRepository.findForHome({ regionGroup: normalizedRegion, limit: 60 }),
          momentRepository.findMany({
            category: normalizedCategory,
            stateCodes,
            onlyAvailable: true,
            page: 1,
            limit: 24,
          }),
        ]);

      const creators = sortCreatorsForHome(rawCreators, latestPublishedMap).slice(0, 20);
      const matches = sortMatchesForHome(rawMatches).slice(0, 20);
      const moments = computeHotFlags(sortMomentsForHome(momentsResult.items || []));

      return {
        creators,
        matches,
        moments,
        filters: {
          region: normalizedRegion,
          momentCategory: normalizedCategory,
        },
      };
    },
  };
}

export const homeService = createHomeService();
