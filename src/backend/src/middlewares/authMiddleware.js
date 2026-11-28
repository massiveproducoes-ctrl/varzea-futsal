import { AppError } from '../constants/errors.js';

export function createAuthMiddleware(adminAuthService) {
  if (!adminAuthService || typeof adminAuthService.verifyAdminToken !== 'function') {
    throw new Error('createAuthMiddleware requires an adminAuthService with verifyAdminToken.');
  }

  return async function authMiddleware(req, _res, next) {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw AppError.unauthorized(
          'Autenticação obrigatória para acessar o painel administrativo.',
        );
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw AppError.unauthorized('Token de autenticação ausente ou inválido.');
      }

      const adminUser = await adminAuthService.verifyAdminToken(token);
      req.adminUser = adminUser;
      next();
    } catch (error) {
      next(error);
    }
  };
}
