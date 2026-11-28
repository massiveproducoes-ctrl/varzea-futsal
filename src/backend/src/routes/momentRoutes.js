import { Router } from 'express';
import { momentService as defaultMomentService } from '../services/momentService.js';
import {
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../validators/commonValidators.js';
import { listMomentsQuerySchema } from '../validators/momentValidators.js';

export function createMomentRoutes(momentService = defaultMomentService) {
  const router = Router();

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

  return router;
}
