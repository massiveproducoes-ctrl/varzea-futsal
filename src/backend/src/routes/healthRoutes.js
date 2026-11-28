import { Router } from 'express';
import { env } from '../config/env.js';

export function createHealthRoutes() {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      data: {
        status: 'ok',
        portal: env.PORTAL_NAME,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
}
