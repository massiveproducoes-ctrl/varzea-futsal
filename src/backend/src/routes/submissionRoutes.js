import { Router } from 'express';
import { env } from '../config/env.js';
import { createRateLimitMiddleware } from '../middlewares/rateLimitMiddleware.js';
import { proofImageUpload } from '../middlewares/uploadMiddleware.js';
import { submissionService as defaultSubmissionService } from '../services/submissionService.js';
import { parseBody } from '../validators/commonValidators.js';
import { createPublicSubmissionSchema } from '../validators/submissionValidators.js';

export function createSubmissionRoutes(
  submissionService = defaultSubmissionService,
  { rateLimitMiddleware } = {},
) {
  const router = Router();
  const limiter =
    rateLimitMiddleware ||
    createRateLimitMiddleware({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      maxRequests: env.RATE_LIMIT_MAX_REQUESTS,
    });

  router.post('/', limiter, proofImageUpload, async (req, res, next) => {
    try {
      const body = parseBody(createPublicSubmissionSchema, req.body);
      const data = await submissionService.submitPublicContribution({
        ...body,
        proofFile: req.file || null,
      });
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
