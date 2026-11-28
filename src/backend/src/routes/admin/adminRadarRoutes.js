import { Router } from 'express';
import { radarWorkerService as defaultRadarWorkerService } from '../../services/radarWorkerService.js';
import {
  parseBody,
  parseParams,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createMonitoredProfileSchema,
  runRadarSchema,
  updateMonitoredProfileSchema,
} from '../../validators/radarValidators.js';

export function createAdminRadarRoutes({
  radarWorkerService = defaultRadarWorkerService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/profiles', async (_req, res, next) => {
    try {
      const data = await radarWorkerService.listProfilesWithStatus();
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/profiles', async (req, res, next) => {
    try {
      const body = parseBody(createMonitoredProfileSchema, req.body);
      const data = await radarWorkerService.createProfile(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/profiles/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateMonitoredProfileSchema, req.body);
      const data = await radarWorkerService.updateProfile(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/profiles/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await radarWorkerService.deleteProfile(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.post('/run', async (req, res, next) => {
    try {
      const body = parseBody(runRadarSchema, req.body || {});
      const data = await radarWorkerService.runRadarScan({
        profileId: body.profile_id || null,
      });
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
