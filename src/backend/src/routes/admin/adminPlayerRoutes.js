import { Router } from 'express';
import { playerService as defaultPlayerService } from '../../services/playerService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createPlayerSchema,
  listPlayersQuerySchema,
  updatePlayerSchema,
} from '../../validators/playerValidators.js';

export function createAdminPlayerRoutes({
  playerService = defaultPlayerService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listPlayersQuerySchema, req.query);
      const result = await playerService.listPlayers(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createPlayerSchema, req.body);
      const data = await playerService.createPlayer(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updatePlayerSchema, req.body);
      const data = await playerService.updatePlayer(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await playerService.deletePlayer(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
