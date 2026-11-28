import { Router } from 'express';
import { submissionService as defaultSubmissionService } from '../../services/submissionService.js';
import {
  parseBody,
  parseParams,
  parseQuery,
  uuidParamSchema,
} from '../../validators/commonValidators.js';
import {
  approveSubmissionSchema,
  listAdminSubmissionsQuerySchema,
  patchSubmissionSchema,
  rejectSubmissionSchema,
} from '../../validators/submissionValidators.js';

export function createAdminSubmissionRoutes({
  submissionService = defaultSubmissionService,
  authMiddleware,
} = {}) {
  const router = Router();

  router.use(authMiddleware);

  router.get('/', async (req, res, next) => {
    try {
      const query = parseQuery(listAdminSubmissionsQuerySchema, req.query);
      const result = await submissionService.listAdminSubmissions(query);
      res.status(200).json({ data: result.items, meta: result.meta });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const data = await submissionService.getAdminSubmissionById(id);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(patchSubmissionSchema, req.body);
      const data = await submissionService.updateSubmissionBeforeReview(id, body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/approve', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(approveSubmissionSchema, req.body || {});
      const data = await submissionService.approveSubmission(id, {
        ...body,
        reviewerId: req.adminUser?.id || null,
      });
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:id/reject', async (req, res, next) => {
    try {
      const { id } = parseParams(uuidParamSchema, req.params);
      const body = parseBody(rejectSubmissionSchema, req.body);
      const data = await submissionService.rejectSubmission(id, {
        ...body,
        reviewerId: req.adminUser?.id || null,
      });
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
