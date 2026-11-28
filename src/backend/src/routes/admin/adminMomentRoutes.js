import { Router } from 'express';
import { momentService as defaultMomentService } from '../../services/momentService.js';
import { previewService as defaultPreviewService } from '../../services/previewService.js';
import { repostKitService as defaultRepostKitService } from '../../services/repostKitService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createMomentSchema,
  listMomentsQuerySchema,
  regeneratePreviewSchema,
  updateMomentSchema,
} from '../../validators/momentValidators.js';

export function createAdminMomentRoutes({
  momentService = defaultMomentService,
  previewService = defaultPreviewService,
  repostKitService = defaultRepostKitService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listMomentsQuerySchema, req.query);
      const result = await momentService.listAdminMoments(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createMomentSchema, req.body);
      const data = await momentService.createMoment(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateMomentSchema, req.body);
      const data = await momentService.updateMoment(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/regenerate-preview', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(regeneratePreviewSchema, req.body || {});
      const data = await previewService.regenerateMomentPreview(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/repost-kit', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const forceRegenerate = req.body?.forceRegenerate !== false;
      const data = await repostKitService.generateRepostKit(id, { forceRegenerate });
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await momentService.deleteMoment(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
