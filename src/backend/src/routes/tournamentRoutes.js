import { Router } from 'express';
import { tournamentService as defaultTournamentService } from '../services/tournamentService.js';
import {
  parseParams,
  parseQuery,
  slugParamSchema,
} from '../validators/commonValidators.js';
import { listTournamentsQuerySchema } from '../validators/tournamentValidators.js';

export function createTournamentRoutes(
  tournamentService = defaultTournamentService,
) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listTournamentsQuerySchema, req.query);
      const result = await tournamentService.listTournaments(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const data = await tournamentService.getTournamentBySlug(slug);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
