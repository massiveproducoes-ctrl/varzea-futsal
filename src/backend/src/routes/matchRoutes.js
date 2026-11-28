import { Router } from 'express';
import { matchService as defaultMatchService } from '../services/matchService.js';
import {
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../validators/commonValidators.js';
import { listMatchesQuerySchema } from '../validators/matchValidators.js';

export function createMatchRoutes(matchService = defaultMatchService) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listMatchesQuerySchema, req.query);
      const result = await matchService.listMatches(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id/moments', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const result = await matchService.getMatchMoments(id, { limit: 6 });
      res.status(200).json({ data: result.items, meta: { source: result.source } });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const data = await matchService.getMatchById(id);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
