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
import { createAdminTournamentRoutes } from './admin/adminTournamentRoutes.js';
import { createAdminTeamRoutes } from './admin/adminTeamRoutes.js';
import { createAdminMatchRoutes } from './admin/adminMatchRoutes.js';
import { createAdminPlayerRoutes } from './admin/adminPlayerRoutes.js';
import { createAdminCreatorRoutes } from './admin/adminCreatorRoutes.js';
import { createAdminVenueRoutes } from './admin/adminVenueRoutes.js';
import { createAdminMomentRoutes } from './admin/adminMomentRoutes.js';
import { createAdminMediaRoutes } from './admin/adminMediaRoutes.js';
import { createAdminRadarRoutes } from './admin/adminRadarRoutes.js';

export function createApiRouter({ services = {}, middlewares = {} } = {}) {
  const router = Router();
  const resolvedAdminAuthService =
    services.adminAuthService || defaultAdminAuthService;
  const authMiddleware =
    middlewares.authMiddleware || createAuthMiddleware(resolvedAdminAuthService);

  // Public routes (RN01)
  router.use('/health', createHealthRoutes());
  router.use('/home', createHomeRoutes(services.homeService));
  router.use('/tournaments', createTournamentRoutes(services.tournamentService));
  router.use('/matches', createMatchRoutes(services.matchService));
  router.use('/players', createPlayerRoutes(services.playerService));
  router.use('/creators', createCreatorRoutes(services.creatorService));
  router.use('/venues', createVenueRoutes(services.venueService));
  router.use(
    '/moments',
    createMomentRoutes(services.momentService, {
      likeRateLimitMiddleware: middlewares.momentLikeRateLimit,
    }),
  );
  router.use(
    '/submissions',
    createSubmissionRoutes(services.submissionService, {
      rateLimitMiddleware: middlewares.submissionRateLimit,
    }),
  );

  // Admin routes (C05, D05, RF11, RF12)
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
  router.use(
    '/admin/tournaments',
    createAdminTournamentRoutes({
      tournamentService: services.tournamentService,
      standingsVisionService: services.standingsVisionService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/teams',
    createAdminTeamRoutes({
      teamService: services.teamService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/matches',
    createAdminMatchRoutes({
      matchService: services.matchService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/players',
    createAdminPlayerRoutes({
      playerService: services.playerService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/creators',
    createAdminCreatorRoutes({
      creatorService: services.creatorService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/venues',
    createAdminVenueRoutes({
      venueService: services.venueService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/moments',
    createAdminMomentRoutes({
      momentService: services.momentService,
      previewService: services.previewService,
      repostKitService: services.repostKitService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/media',
    createAdminMediaRoutes({
      mediaService: services.mediaService,
      authMiddleware,
    }),
  );
  router.use(
    '/admin/radar',
    createAdminRadarRoutes({
      radarWorkerService: services.radarWorkerService,
      authMiddleware,
    }),
  );

  return router;
}
