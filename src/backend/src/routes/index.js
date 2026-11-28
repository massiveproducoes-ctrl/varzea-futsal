import { Router } from 'express';
import { createAuthMiddleware } from '../middlewares/authMiddleware.js';
import { adminAuthService as defaultAdminAuthService } from '../services/adminAuthService.js';
import { createHealthRoutes } from './healthRoutes.js';
import { createHomeRoutes } from './homeRoutes.js';
import { createTournamentRoutes } from './tournamentRoutes.js';
import { createMatchRoutes } from './matchRoutes.js';
import { createPlayerRoutes } from './playerRoutes.js';
import { createCreatorRoutes } from './creatorRoutes.js';
import { createVenueRoutes } from './venueRoutes.js';
import { createMomentRoutes } from './momentRoutes.js';
import { createSubmissionRoutes } from './submissionRoutes.js';
import { createAdminAuthRoutes } from './admin/adminAuthRoutes.js';
import { createAdminDashboardRoutes } from './admin/adminDashboardRoutes.js';
import { createAdminSubmissionRoutes } from './admin/adminSubmissionRoutes.js';

export function createApiRouter({ services = {}, middlewares = {} } = {}) {
  const router = Router();
  const resolvedAdminAuthService =
    services.adminAuthService || defaultAdminAuthService;
  const authMiddleware =
    middlewares.authMiddleware || createAuthMiddleware(resolvedAdminAuthService);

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

  // Admin routes (C05, D05)
  router.use(
    '/admin/auth',
    createAdminAuthRoutes({
      adminAuthService: resolvedAdminAuthService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/dashboard',
    createAdminDashboardRoutes({
      adminDashboardService: services.adminDashboardService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/submissions',
    createAdminSubmissionRoutes({
      submissionService: services.submissionService,
      authMiddleware,
    }),
  );

  return router;
}
