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
      city = '',
      search = '',
      page = 1,
      limit = 20,
    } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const statuses =
        status === 'archived'
          ? ['archived', 'finished']
          : status === 'upcoming'
            ? ['upcoming', 'scheduled']
            : null;

      const { items, total } = await tournamentRepository.findMany({
        stateCodes,
        status: statuses ? null : status,
        statuses,
        city,
        search,
        page,
        limit,
      });

      const ids = items.map((t) => t.id).filter(Boolean);
      const counts =
        typeof tournamentRepository.findCountsByTournamentIds === 'function'
          ? await tournamentRepository.findCountsByTournamentIds(ids)
          : { momentsCount: new Map(), archivesCount: new Map() };

      const enriched = items.map((tournament) => {
        const championEntry = (tournament.entries || []).find(
          (entry) => entry.placement === 'champion',
        );
        const runnerUpEntry = (tournament.entries || []).find(
          (entry) => entry.placement === 'runner_up',
        );
        const { entries: _entries, ...rest } = tournament;
        const championName =
          championEntry?.team?.name ||
          (typeof tournament.champion_team === 'string' ? tournament.champion_team : null);
        const runnerUpName =
          runnerUpEntry?.team?.name ||
          (typeof tournament.runner_up_team === 'string' ? tournament.runner_up_team : null);

        return {
          ...rest,
          season_year:
            tournament.season_year ||
            (tournament.start_date ? Number(String(tournament.start_date).slice(0, 4)) : null),
          champion_team:
            championEntry?.team || (championName ? { name: championName } : null),
          champion_team_name: championName,
          runner_up_team_name: runnerUpName,
          moments_count: counts.momentsCount.get(tournament.id) || 0,
          archives_count: counts.archivesCount.get(tournament.id) || 0,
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

      const [entries, matches, momentsResult, standings, archives] = await Promise.all([
        tournamentRepository.findEntriesByTournamentId(tournament.id),
        matchRepository.findByTournamentId(tournament.id),
        momentRepository.findMany({
          tournamentId: tournament.id,
          onlyAvailable: true,
          page: 1,
          limit: 50,
        }),
        typeof tournamentRepository.findStandingsByTournamentId === 'function'
          ? tournamentRepository.findStandingsByTournamentId(tournament.id)
          : Promise.resolve([]),
        typeof tournamentRepository.findArchivesByTournamentId === 'function'
          ? tournamentRepository.findArchivesByTournamentId(tournament.id)
          : Promise.resolve([]),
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
      const championName =
        podium.champion?.team?.name ||
        (typeof tournament.champion_team === 'string' ? tournament.champion_team : null);
      const runnerUpName =
        podium.runner_up?.team?.name ||
        (typeof tournament.runner_up_team === 'string' ? tournament.runner_up_team : null);

      return {
        ...tournamentCore,
        season_year:
          tournament.season_year ||
          (tournament.start_date ? Number(String(tournament.start_date).slice(0, 4)) : null),
        champion_team_name: championName,
        runner_up_team_name: runnerUpName,
        podium,
        awards,
        venue: tournament.venue || null,
        venues,
        broadcaster: tournament.broadcaster || null,
        broadcasters,
        standings,
        archives,
        matches,
        knockout_bracket: knockoutBracket,
        group_matches: groupMatches,
        moments: momentsResult.items || [],
        moments_count: (momentsResult.items || []).length,
        archives_count: (archives || []).length,
      };
    },

    async createTournament(payload) {
      if (payload.end_date && payload.start_date && payload.end_date < payload.start_date) {
        throw AppError.unprocessable(
          'A data de término do torneio não pode ser anterior à data de início.',
        );
      }
      const seasonYear =
        payload.season_year ||
        (payload.start_date ? Number(String(payload.start_date).slice(0, 4)) : new Date().getUTCFullYear());
      const edition = payload.edition || String(seasonYear);

      return tournamentRepository.create({
        ...payload,
        edition,
        season_year: seasonYear,
        data_origin: 'manual_curation',
      });
    },

    async updateTournament(id, payload) {
      const existing = await tournamentRepository.findById(id);
      if (!existing) {
        throw AppError.notFound('Torneio não encontrado.');
      }
      const nextStart = payload.start_date ?? existing.start_date;
      const nextEnd = payload.end_date !== undefined ? payload.end_date : existing.end_date;
      if (nextEnd && nextStart && nextEnd < nextStart) {
        throw AppError.unprocessable(
          'A data de término do torneio não pode ser anterior à data de início.',
        );
      }

      return tournamentRepository.update(id, payload);
    },

    async deleteTournament(id) {
      const removed = await tournamentRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Torneio não encontrado.');
      }
      return true;
    },

    async replaceTournamentEntries(tournamentId, entries) {
      const existing = await tournamentRepository.findById(tournamentId);
      if (!existing) {
        throw AppError.notFound('Torneio não encontrado.');
      }

      const seenTeams = new Set();
      const seenPodiumSlots = new Set();
      const uniquePodiumSlots = new Set(['champion', 'runner_up', 'third_place']);

      for (const entry of entries) {
        if (seenTeams.has(entry.team_id)) {
          throw AppError.unprocessable(
            'Não é permitido repetir a mesma equipe nas inscrições do torneio.',
          );
        }
        seenTeams.add(entry.team_id);

        if (uniquePodiumSlots.has(entry.placement)) {
          if (seenPodiumSlots.has(entry.placement)) {
            throw AppError.unprocessable(
              'Cada posição do pódio (Campeão, Vice, 3º Lugar) pode ter apenas uma equipe.',
            );
          }
          seenPodiumSlots.add(entry.placement);
        }
      }

      return tournamentRepository.replaceEntries(tournamentId, entries);
    },

    async getTournamentStandings(tournamentId) {
      const existing = await tournamentRepository.findById(tournamentId);
      if (!existing) throw AppError.notFound('Torneio não encontrado.');
      return tournamentRepository.findStandingsByTournamentId(tournamentId);
    },

    async replaceTournamentStandings(tournamentId, rows) {
      const existing = await tournamentRepository.findById(tournamentId);
      if (!existing) throw AppError.notFound('Torneio não encontrado.');
      return tournamentRepository.replaceStandings(tournamentId, rows);
    },

    async listTournamentArchives(tournamentId) {
      const existing = await tournamentRepository.findById(tournamentId);
      if (!existing) throw AppError.notFound('Torneio não encontrado.');
      return tournamentRepository.findArchivesByTournamentId(tournamentId);
    },

    async createTournamentArchive(tournamentId, payload) {
      const existing = await tournamentRepository.findById(tournamentId);
      if (!existing) throw AppError.notFound('Torneio não encontrado.');
      return tournamentRepository.createArchive(tournamentId, payload);
    },

    async deleteTournamentArchive(archiveId) {
      const removed = await tournamentRepository.removeArchive(archiveId);
      if (!removed) throw AppError.notFound('Documento do acervo não encontrado.');
      return true;
    },
  };
}

export const tournamentService = createTournamentService();
