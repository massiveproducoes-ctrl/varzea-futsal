import { Router } from 'express';
import { adminAuthService as defaultAdminAuthService } from '../../services/adminAuthService.js';
import { parseBody } from '../../validators/commonValidators.js';
import { adminLoginSchema } from '../../validators/authValidators.js';

export function createAdminAuthRoutes({
  adminAuthService = defaultAdminAuthService,
  authMiddleware,
} = {}) {
  const router = Router();

  router.post('/login', async (req, res, next) => {
    try {
      const body = parseBody(adminLoginSchema, req.body);
      const data = await adminAuthService.login(body);
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  });

  router.post('/logout', authMiddleware, async (req, res, next) => {
    try {
      const token = req.headers.authorization?.slice('Bearer '.length).trim();
      await adminAuthService.logout(token);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', authMiddleware, (req, res) => {
    res.status(200).json({ data: req.adminUser });
  });

  return router;
}
