import { AppError } from '../constants/errors.js';
import { getStatesForRegionFilter } from '../constants/regions.js';
import { teamRepository as defaultTeamRepository } from '../repositories/teamRepository.js';

export function createTeamService({
  teamRepository = defaultTeamRepository,
} = {}) {
  return {
    async listTeams({ region = 'ALL', search = '', page = 1, limit = 50 } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await teamRepository.findMany({
        stateCodes,
        search,
        page,
        limit,
      });

      return {
        items,
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 50,
            total,
          },
        },
      };
    },

    async createTeam(payload) {
      return teamRepository.create({
        ...payload,
        data_origin: 'manual_curation',
      });
    },

    async updateTeam(id, payload) {
      const updated = await teamRepository.update(id, payload);
      if (!updated) {
        throw AppError.notFound('Equipe não encontrada.');
      }
      return updated;
    },

    async deleteTeam(id) {
      const removed = await teamRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Equipe não encontrada.');
      }
      return true;
    },
  };
}

export const teamService = createTeamService();
