import { Router } from 'express';
import { creatorService as defaultCreatorService } from '../../services/creatorService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createCreatorSchema,
  listCreatorsQuerySchema,
  updateCreatorSchema,
} from '../../validators/creatorValidators.js';

export function createAdminCreatorRoutes({
  creatorService = defaultCreatorService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listCreatorsQuerySchema, req.query);
      const result = await creatorService.listCreators(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createCreatorSchema, req.body);
      const data = await creatorService.createCreator(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateCreatorSchema, req.body);
      const data = await creatorService.updateCreator(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await creatorService.deleteCreator(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
