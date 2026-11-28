import { Router } from 'express';
import { matchService as defaultMatchService } from '../../services/matchService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createMatchSchema,
  listMatchesQuerySchema,
  updateMatchSchema,
} from '../../validators/matchValidators.js';

export function createAdminMatchRoutes({
  matchService = defaultMatchService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listMatchesQuerySchema, req.query);
      const result = await matchService.listMatches(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createMatchSchema, req.body);
      const data = await matchService.createMatch(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateMatchSchema, req.body);
      const data = await matchService.updateMatch(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await matchService.deleteMatch(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
