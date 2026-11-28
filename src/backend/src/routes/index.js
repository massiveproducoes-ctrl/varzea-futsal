import { Router } from 'express';
import { createHealthRoutes } from './healthRoutes.js';
import { createHomeRoutes } from './homeRoutes.js';
import { createTournamentRoutes } from './tournamentRoutes.js';
import { createMatchRoutes } from './matchRoutes.js';
import { createPlayerRoutes } from './playerRoutes.js';
import { createCreatorRoutes } from './creatorRoutes.js';
import { createVenueRoutes } from './venueRoutes.js';
import { createMomentRoutes } from './momentRoutes.js';
import { createSubmissionRoutes } from './submissionRoutes.js';

export function createApiRouter({ services = {}, middlewares = {} } = {}) {
  const router = Router();

  router.use('/health', createHealthRoutes());
  router.use('/home', createHomeRoutes(services.homeService));
  router.use('/tournaments', createTournamentRoutes(services.tournamentService));
  router.use('/matches', createMatchRoutes(services.matchService));
  router.use('/players', createPlayerRoutes(services.playerService));
  router.use('/creators', createCreatorRoutes(services.creatorService));
  router.use('/venues', createVenueRoutes(services.venueService));
  router.use('/moments', createMomentRoutes(services.momentService));
  router.use(
    '/submissions',
    createSubmissionRoutes(services.submissionService, {
      rateLimitMiddleware: middlewares.submissionRateLimit,
    }),
  );

  return router;
}
