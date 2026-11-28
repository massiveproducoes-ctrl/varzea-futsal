import { Router } from 'express';
import { AppError } from '../constants/errors.js';
import { createRateLimitMiddleware } from '../middlewares/rateLimitMiddleware.js';
import { momentService as defaultMomentService } from '../services/momentService.js';
import {
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../validators/commonValidators.js';
import {
  listMomentsQuerySchema,
  reactMomentSchema,
} from '../validators/momentValidators.js';

export function createMomentRoutes(
  momentService = defaultMomentService,
  { likeRateLimitMiddleware = null } = {},
) {
  const router = Router();
  const resolvedLikeLimiter =
    likeRateLimitMiddleware ||
    createRateLimitMiddleware({
      windowMs: 15 * 60 * 1000,
      maxRequests: 5,
      keyGenerator: (req) =>
        `${req.ip || req.socket?.remoteAddress || 'unknown'}:${req.params.id || 'moment'}`,
    });

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listMomentsQuerySchema, req.query);
      const result = await momentService.listMoments(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const data = await momentService.getMomentById(id);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/like', resolvedLikeLimiter, async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const data = await momentService.likeMoment(id);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/react', resolvedLikeLimiter, async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const parsed = reactMomentSchema.safeParse(req.body || {});
      if (!parsed.success) {
        throw AppError.badRequest(
          parsed.error.issues[0]?.message || 'Reação inválida. Use brabo, absurdo ou respeito.',
        );
      }
      const data = await momentService.reactToMoment(id, parsed.data.kind);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
