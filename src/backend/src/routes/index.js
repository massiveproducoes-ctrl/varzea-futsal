import { Router } from 'express';
import { createHealthRoutes } from './healthRoutes.js';

export function createApiRouter() {
  const router = Router();

  router.use('/health', createHealthRoutes());

  return router;
}
