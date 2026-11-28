import { Router } from 'express';
import { venueService as defaultVenueService } from '../services/venueService.js';
import {
  parseParams,
  parseQuery,
  slugParamSchema,
} from '../validators/commonValidators.js';
import { listVenuesQuerySchema } from '../validators/venueValidators.js';

export function createVenueRoutes(venueService = defaultVenueService) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listVenuesQuerySchema, req.query);
      const result = await venueService.listVenues(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const data = await venueService.getVenueBySlug(slug);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
