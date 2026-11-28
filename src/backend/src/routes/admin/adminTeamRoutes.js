import { Router } from 'express';
import { teamService as defaultTeamService } from '../../services/teamService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createTeamSchema,
  listTeamsQuerySchema,
  updateTeamSchema,
} from '../../validators/teamValidators.js';

export function createAdminTeamRoutes({
  teamService = defaultTeamService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listTeamsQuerySchema, req.query);
      const result = await teamService.listTeams(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createTeamSchema, req.body);
      const data = await teamService.createTeam(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateTeamSchema, req.body);
      const data = await teamService.updateTeam(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await teamService.deleteTeam(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
