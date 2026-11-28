import { Router } from 'express';
import { tournamentService as defaultTournamentService } from '../services/tournamentService.js';
import {
  parseParams,
  parseQuery,
  slugParamSchema,
} from '../validators/commonValidators.js';
import {
  listTournamentArchivesQuerySchema,
  listTournamentsQuerySchema,
} from '../validators/tournamentValidators.js';

export function createTournamentRoutes(
  tournamentService = defaultTournamentService,
) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listTournamentsQuerySchema, req.query);
      const result = await tournamentService.listTournaments(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  // Registered BEFORE /:slug so "archive" is never captured as a tournament slug
  router.get('/archive', async (_req, res, next) => {
    try {
      const data = await tournamentService.listHistoricalArchive();
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug/standings', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const data = await tournamentService.listTournamentStandingsBySlug(slug);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug/archives', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const query = parseQuery(listTournamentArchivesQuerySchema, req.query);
      const data = await tournamentService.listTournamentArchivesBySlug(slug, {
        docType: query.doc_type || null,
      });
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:slug', async (req, res, next) => {
    try {
      const { slug } = parseParams(slugParamSchema, req.params);
      const data = await tournamentService.getTournamentBySlug(slug);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
