import { AppError } from '../constants/errors.js';
import { getStatesForRegionFilter } from '../constants/regions.js';
import { venueRepository as defaultVenueRepository } from '../repositories/venueRepository.js';
import { tournamentRepository as defaultTournamentRepository } from '../repositories/tournamentRepository.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';

export function createVenueService({
  venueRepository = defaultVenueRepository,
  tournamentRepository = defaultTournamentRepository,
  matchRepository = defaultMatchRepository,
} = {}) {
  return {
    async listVenues({ region = 'ALL', search = '', page = 1, limit = 20 } = {}) {
      const stateCodes = getStatesForRegionFilter(region);
      const { items, total } = await venueRepository.findMany({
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
            limit: Number(limit) || 20,
            total,
          },
        },
      };
    },

    async getVenueBySlug(slug) {
      const venue = await venueRepository.findBySlug(slug);
      if (!venue) {
        throw AppError.notFound('Ginásio não encontrado.');
      }

      const [tournaments, matchesResult] = await Promise.all([
        tournamentRepository.findByVenueId(venue.id),
        matchRepository.findMany({ venueId: venue.id, page: 1, limit: 30 }),
      ]);

      return {
        ...venue,
        tournaments,
        matches: matchesResult.items || [],
      };
    },

    async createVenue(payload) {
      return venueRepository.create({
        ...payload,
        data_origin: 'manual_curation',
      });
    },

    async updateVenue(id, payload) {
      const updated = await venueRepository.update(id, payload);
      if (!updated) {
        throw AppError.notFound('Ginásio não encontrado.');
      }
      return updated;
    },

    async deleteVenue(id) {
      const removed = await venueRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Ginásio não encontrado.');
      }
      return true;
    },
  };
}

export const venueService = createVenueService();
