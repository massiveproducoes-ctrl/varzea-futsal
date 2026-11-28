import { KNOCKOUT_STAGES } from '../constants/domain.js';
import { AppError } from '../constants/errors.js';
import { getStatesForRegionFilter } from '../constants/regions.js';
import { tournamentRepository as defaultTournamentRepository } from '../repositories/tournamentRepository.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';

export function buildKnockoutBracket(matches) {
  const knockoutMatches = (matches || []).filter(
    (match) => match.is_knockout || KNOCKOUT_STAGES.includes(match.stage),
  );

  if (knockoutMatches.length === 0) return [];

  const stages = [];
  for (const stage of KNOCKOUT_STAGES) {
    const stageMatches = knockoutMatches
      .filter((match) => match.stage === stage)
      .sort((a, b) => (a.bracket_slot ?? 999) - (b.bracket_slot ?? 999));

    if (stageMatches.length > 0) {
      stages.push({
        stage,
        matches: stageMatches,
      });
    }
  }
  return stages;
}

function collectDistinctEntities(primary, list) {
  const map = new Map();
  if (primary?.id) {
    map.set(primary.id, primary);
  }
  for (const item of list) {
    if (item?.id && !map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return [...map.values()];
}

export function createTournamentService({
  tournamentRepository = defaultTournamentRepository,
  matchRepository = defaultMatchRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async listTournaments({
      region = 'ALL',
      status = null,
      search = '',
      page = 1,
      limit = 20,
    } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await tournamentRepository.findMany({
        stateCodes,
        status,
        search,
        page,
        limit,
      });

      const enriched = items.map((tournament) => {
        const championEntry = (tournament.entries || []).find(
          (entry) => entry.placement === 'champion',
        );
        const { entries: _entries, ...rest } = tournament;
        return {
          ...rest,
          champion_team: championEntry?.team || null,
        };
      });

      return {
        items: enriched,
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 20,
            total,
          },
        },
      };
    },

    async getTournamentBySlug(slug) {
      const tournament = await tournamentRepository.findBySlug(slug);
      if (!tournament) {
        throw AppError.notFound('Torneio não encontrado.');
      }

      const [entries, matches, momentsResult] = await Promise.all([
        tournamentRepository.findEntriesByTournamentId(tournament.id),
        matchRepository.findByTournamentId(tournament.id),
        momentRepository.findMany({
          tournamentId: tournament.id,
          onlyAvailable: true,
          page: 1,
          limit: 50,
        }),
      ]);

      const byPlacement = (placement) => {
        const entry = entries.find((item) => item.placement === placement);
        if (!entry) return null;
        return {
          entry_id: entry.id,
          team: entry.team,
          players: entry.players || [],
        };
      };

      const podium = {
        champion: byPlacement('champion'),
        runner_up: byPlacement('runner_up'),
        third_place: byPlacement('third_place'),
      };

      const awards = {
        top_scorer: tournament.top_scorer
          ? {
              player: tournament.top_scorer,
              goals: tournament.top_scorer_goals ?? null,
            }
          : null,
        mvp: tournament.mvp || null,
      };

      // RF05: aggregate primary venue/broadcaster + all venues/broadcasters linked to tournament matches
      const venues = collectDistinctEntities(
        tournament.venue,
        matches.map((m) => m.venue),
      );
      const broadcasters = collectDistinctEntities(
        tournament.broadcaster,
        matches.map((m) => m.broadcaster),
      );

      const knockoutBracket = buildKnockoutBracket(matches);
      const groupMatches = matches.filter((m) => m.stage === 'group');

      const { entries: _rawEntries, ...tournamentCore } = tournament;

      return {
        ...tournamentCore,
        podium,
        awards,
        venue: tournament.venue || null,
        venues,
        broadcaster: tournament.broadcaster || null,
        broadcasters,
        knockout_bracket: knockoutBracket,
        group_matches: groupMatches,
        moments: momentsResult.items || [],
      };
    },
  };
}

export const tournamentService = createTournamentService();
