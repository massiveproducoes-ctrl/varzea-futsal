import { AppError } from '../constants/errors.js';
import { getStatesForRegionFilter } from '../constants/regions.js';
import { creatorRepository as defaultCreatorRepository } from '../repositories/creatorRepository.js';
import { tournamentRepository as defaultTournamentRepository } from '../repositories/tournamentRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';

export function createCreatorService({
  creatorRepository = defaultCreatorRepository,
  tournamentRepository = defaultTournamentRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async listCreators({
      region = 'ALL',
      role = null,
      search = '',
      page = 1,
      limit = 20,
    } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await creatorRepository.findMany({
        stateCodes,
        role,
        search,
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

    async getCreatorBySlug(slug) {
      const creator = await creatorRepository.findBySlug(slug);
      if (!creator) {
        throw AppError.notFound('Criador ou canal não encontrado.');
      }

      const [tournaments, momentsResult] = await Promise.all([
        tournamentRepository.findByBroadcasterId(creator.id),
        momentRepository.findMany({
          creatorId: creator.id,
          onlyAvailable: true,
          page: 1,
          limit: 50,
        }),
      ]);

      return {
        ...creator,
        tournaments,
        moments: momentsResult.items || [],
      };
    },

    async createCreator(payload) {
      return creatorRepository.create({
        ...payload,
        data_origin: 'manual_curation',
      });
    },

    async updateCreator(id, payload) {
      const updated = await creatorRepository.update(id, payload);
      if (!updated) {
        throw AppError.notFound('Criador ou canal não encontrado.');
      }
      return updated;
    },

    async deleteCreator(id) {
      const removed = await creatorRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Criador ou canal não encontrado.');
      }
      return true;
    },
  };
}

export const creatorService = createCreatorService();
