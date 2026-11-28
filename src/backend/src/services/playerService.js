import { AppError } from '../constants/errors.js';
import { getStatesForRegionFilter } from '../constants/regions.js';
import { playerRepository as defaultPlayerRepository } from '../repositories/playerRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';

export function summarizeTrophies(trophyRows = []) {
  const summary = {
    champion: 0,
    runner_up: 0,
    top_scorer: 0,
    mvp: 0,
    total: 0,
  };

  for (const row of trophyRows) {
    if (row.trophy_type === 'champion') summary.champion += 1;
    else if (row.trophy_type === 'runner_up') summary.runner_up += 1;
    else if (row.trophy_type === 'top_scorer') summary.top_scorer += 1;
    else if (row.trophy_type === 'mvp') summary.mvp += 1;
  }

  summary.total =
    summary.champion + summary.runner_up + summary.top_scorer + summary.mvp;
  return summary;
}

export function createPlayerService({
  playerRepository = defaultPlayerRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async listPlayers({ region = 'ALL', search = '', page = 1, limit = 20 } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await playerRepository.findMany({
        stateCodes,
        search,
        page,
        limit,
      });

      const playerIds = items.map((player) => player.id);
      const trophyRows = await playerRepository.findTrophiesByPlayerIds(playerIds);

      const trophiesByPlayer = new Map();
      for (const row of trophyRows) {
        if (!trophiesByPlayer.has(row.player_id)) {
          trophiesByPlayer.set(row.player_id, []);
        }
        trophiesByPlayer.get(row.player_id).push(row);
      }

      const enriched = items.map((player) => ({
        ...player,
        trophy_summary: summarizeTrophies(trophiesByPlayer.get(player.id) || []),
      }));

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

    async getPlayerBySlug(slug) {
      const player = await playerRepository.findBySlug(slug);
      if (!player) {
        throw AppError.notFound('Jogador não encontrado.');
      }

      const [trophyItems, momentsResult] = await Promise.all([
        playerRepository.findTrophyCabinetByPlayerId(player.id),
        momentRepository.findMany({
          playerId: player.id,
          onlyAvailable: true,
          page: 1,
          limit: 50,
        }),
      ]);

      return {
        ...player,
        trophy_cabinet: {
          summary: summarizeTrophies(trophyItems),
          items: trophyItems,
        },
        moments: momentsResult.items || [],
      };
    },

    async createPlayer(payload) {
      return playerRepository.create({
        ...payload,
        data_origin: 'manual_curation',
      });
    },

    async updatePlayer(id, payload) {
      const updated = await playerRepository.update(id, payload);
      if (!updated) {
        throw AppError.notFound('Jogador não encontrado.');
      }
      return updated;
    },

    async deletePlayer(id) {
      const removed = await playerRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Jogador não encontrado.');
      }
      return true;
    },
  };
}

export const playerService = createPlayerService();
