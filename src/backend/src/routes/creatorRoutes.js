import { Router } from 'express';
import { creatorService as defaultCreatorService } from '../services/creatorService.js';
import {
  parseParams,
  parseQuery,
  slugParamSchema,
} from '../validators/commonValidators.js';
import { listCreatorsQuerySchema } from '../validators/creatorValidators.js';

export function createCreatorRoutes(creatorService = defaultCreatorService) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listCreatorsQuerySchema, req.query);
      const result = await creatorService.listCreators(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const data = await creatorService.getCreatorBySlug(slug);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
