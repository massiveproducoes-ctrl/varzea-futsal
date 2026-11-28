import { Router } from 'express';
import { venueService as defaultVenueService } from '../../services/venueService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createVenueSchema,
  listVenuesQuerySchema,
  updateVenueSchema,
} from '../../validators/venueValidators.js';

export function createAdminVenueRoutes({
  venueService = defaultVenueService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listVenuesQuerySchema, req.query);
      const result = await venueService.listVenues(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createVenueSchema, req.body);
      const data = await venueService.createVenue(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateVenueSchema, req.body);
      const data = await venueService.updateVenue(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await venueService.deleteVenue(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
