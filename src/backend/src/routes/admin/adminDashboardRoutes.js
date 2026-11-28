import { Router } from 'express';
import { adminDashboardService as defaultAdminDashboardService } from '../../services/adminDashboardService.js';

export function createAdminDashboardRoutes({
  adminDashboardService = defaultAdminDashboardService,
  authMiddleware,
} = {}) {
  const router = Router();

  router.get('/', authMiddleware, async (_req, res, next) => {
    try {
      const data = await adminDashboardService.getDashboardStats();
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
