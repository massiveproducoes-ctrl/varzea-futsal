import { Router } from 'express';
import { editorialMediaUpload } from '../../middlewares/uploadMiddleware.js';
import { mediaService as defaultMediaService } from '../../services/mediaService.js';
import { parseBody } from '../../validators/commonValidators.js';
import { uploadEditorialMediaSchema } from '../../validators/mediaValidators.js';

export function createAdminMediaRoutes({
  mediaService = defaultMediaService,
  authMiddleware,
} = {}) {
  const router = Router();
  router.use(authMiddleware);

  router.post('/upload', editorialMediaUpload, async (req, res, next) => {
    try {
      const { folder } = parseBody(uploadEditorialMediaSchema, req.body);
      const data = await mediaService.uploadEditorialImage({
        folder,
        file: req.file || null,
      });
      res.status(201).json({ data });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
