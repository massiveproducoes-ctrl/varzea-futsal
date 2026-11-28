import { Router } from 'express';
import { homeService as defaultHomeService } from '../services/homeService.js';
import { parseQuery } from '../validators/commonValidators.js';
import { homeQuerySchema } from '../validators/momentValidators.js';

export function createHomeRoutes(homeService = defaultHomeService) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(homeQuerySchema, req.query);
      const data = await homeService.getHomeFeed(query);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
