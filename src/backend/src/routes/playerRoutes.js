import { Router } from 'express';
import { playerService as defaultPlayerService } from '../services/playerService.js';
import {
  parseParams,
  parseQuery,
  slugParamSchema,
} from '../validators/commonValidators.js';
import { listPlayersQuerySchema } from '../validators/playerValidators.js';

export function createPlayerRoutes(playerService = defaultPlayerService) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listPlayersQuerySchema, req.query);
      const result = await playerService.listPlayers(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const data = await playerService.getPlayerBySlug(slug);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
