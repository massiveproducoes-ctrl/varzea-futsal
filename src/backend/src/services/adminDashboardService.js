import { submissionRepository as defaultSubmissionRepository } from '../repositories/submissionRepository.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { tournamentRepository as defaultTournamentRepository } from '../repositories/tournamentRepository.js';
import { playerRepository as defaultPlayerRepository } from '../repositories/playerRepository.js';
import { creatorRepository as defaultCreatorRepository } from '../repositories/creatorRepository.js';
import { venueRepository as defaultVenueRepository } from '../repositories/venueRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';

export function createAdminDashboardService({
  submissionRepository = defaultSubmissionRepository,
  matchRepository = defaultMatchRepository,
  tournamentRepository = defaultTournamentRepository,
  playerRepository = defaultPlayerRepository,
  creatorRepository = defaultCreatorRepository,
  venueRepository = defaultVenueRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async getDashboardStats() {
      const [
        pendingSubmissionsCount,
        staleLiveMatches,
        tournamentsCount,
        matchesCount,
        playersCount,
        creatorsCount,
        venuesCount,
        momentsCount,
      ] = await Promise.all([
        submissionRepository.countByStatus('pending'),
        matchRepository.findStaleLiveMatches(),
        tournamentRepository.count(),
        matchRepository.count(),
        playerRepository.count(),
        creatorRepository.count(),
        venueRepository.count(),
        momentRepository.count(),
      ]);

      return {
        pending_submissions_count: pendingSubmissionsCount,
        stale_live_matches: staleLiveMatches,
        totals: {
          tournaments: tournamentsCount,
          matches: matchesCount,
          players: playersCount,
          creators: creatorsCount,
          venues: venuesCount,
          moments: momentsCount,
        },
      };
    },
  };
}

export const adminDashboardService = createAdminDashboardService();
