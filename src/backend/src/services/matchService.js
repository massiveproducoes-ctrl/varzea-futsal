import { KNOCKOUT_STAGES } from '../constants/domain.js';
import { AppError } from '../constants/errors.js';
import { REGION_FILTERS } from '../constants/regions.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { buildKnockoutBracket } from './tournamentService.js';

const REGION_FILTER_SET = new Set(REGION_FILTERS);

export function createMatchService({
  matchRepository = defaultMatchRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async listMatches({
      region = 'ALL',
      status = null,
      tournamentId = null,
      page = 1,
      limit = 20,
    } = {}) {
      const normalizedRegion =
        typeof region === 'string' ? region.trim().toUpperCase() : 'ALL';
      if (!REGION_FILTER_SET.has(normalizedRegion)) {
        throw AppError.badRequest('Filtro regional inválido.');
      }

      const { items, total } = await matchRepository.findMany({
        regionGroup: normalizedRegion,
        status,
        tournamentId,
        page,
        limit,
      });

      return {
        items,
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 20,
            total,
          },
        },
      };
    },

    async getMatchById(id) {
      const match = await matchRepository.findById(id);
      if (!match) {
        throw AppError.notFound('Partida não encontrada.');
      }

      const isKnockout =
        Boolean(match.is_knockout) ||
        (Boolean(match.tournament_id) && KNOCKOUT_STAGES.includes(match.stage));

      const [momentsResult, tournamentMatches] = await Promise.all([
        momentRepository.findMany({
          matchId: match.id,
          onlyAvailable: true,
          page: 1,
          limit: 50,
        }),
        isKnockout && match.tournament_id
          ? matchRepository.findByTournamentId(match.tournament_id)
          : Promise.resolve(null),
      ]);

      // CB09 & RF06: bracket is strictly null for group stage and standalone challenges
      const bracket =
        isKnockout && tournamentMatches
          ? {
              current_match_id: match.id,
              stages: buildKnockoutBracket(tournamentMatches),
            }
          : null;

      return {
        ...match,
        is_knockout: isKnockout,
        moments: momentsResult.items || [],
        summary: {
          notes: match.summary_notes || null,
          events: Array.isArray(match.summary_events) ? match.summary_events : [],
          broadcaster: match.broadcaster || null,
        },
        bracket,
      };
    },
  };
}

export const matchService = createMatchService();
