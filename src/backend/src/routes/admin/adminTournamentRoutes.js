import { Router } from 'express';
import { createImageUploadMiddleware } from '../../middlewares/uploadMiddleware.js';
import { standingsVisionService as defaultStandingsVisionService } from '../../services/standingsVisionService.js';
import { tournamentService as defaultTournamentService } from '../../services/tournamentService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  createTournamentArchiveSchema,
  createTournamentSchema,
  listTournamentsQuerySchema,
  replaceTournamentEntriesSchema,
  replaceTournamentStandingsSchema,
  updateTournamentSchema,
} from '../../validators/tournamentValidators.js';

export function createAdminTournamentRoutes({
  tournamentService = defaultTournamentService,
  standingsVisionService = defaultStandingsVisionService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listTournamentsQuerySchema, req.query);
      const result = await tournamentService.listTournaments(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const body = parseBody(createTournamentSchema, req.body);
      const data = await tournamentService.createTournament(body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(updateTournamentSchema, req.body);
      const data = await tournamentService.updateTournament(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      await tournamentService.deleteTournament(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.put('/:id/entries', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(replaceTournamentEntriesSchema, req.body);
      const data = await tournamentService.replaceTournamentEntries(id, body.entries);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id/standings', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const data = await tournamentService.getTournamentStandings(id);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.put('/:id/standings', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(replaceTournamentStandingsSchema, req.body);
      const data = await tournamentService.replaceTournamentStandings(id, body.rows);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  const standingsImageUpload = createImageUploadMiddleware({ fieldName: 'image' });

  router.post(
    '/:id/parse-standings-image',
    standingsImageUpload,
    async (req, res, next) => {
      try {
        parseParams(uuidParamSchema, req.params);
        const data = await standingsVisionService.parseStandingsFromImage({
          buffer: req.file?.buffer,
          contentType: req.file?.mimetype,
        });
        res.status(200).json({ data });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get('/:id/archives', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const data = await tournamentService.listTournamentArchives(id);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/archives', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(createTournamentArchiveSchema, req.body);
      const data = await tournamentService.createTournamentArchive(id, body);
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/archives/:archiveId', async (req, res, next) => {
    try {
      const { id: archiveId } = parseParams(uuidParamSchema, { id: req.params.archiveId });
      await tournamentService.deleteTournamentArchive(archiveId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
