import { AppError } from '../constants/errors.js';
import { authRepository as defaultAuthRepository } from '../repositories/authRepository.js';

function isAdminUser(user) {
  return user?.app_metadata?.role === 'admin';
}

export function createAdminAuthService({
  authRepository = defaultAuthRepository,
} = {}) {
  return {
    async login({ email, password }) {
      const result = await authRepository.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (!result || !result.user || !result.session?.access_token) {
        throw AppError.unauthorized('E-mail ou senha inválidos.');
      }

      if (!isAdminUser(result.user)) {
        throw AppError.forbidden(
          'Esta conta não possui permissão de curador administrador.',
        );
      }

      return {
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token || null,
        user: {
          id: result.user.id,
          email: result.user.email,
          role: 'admin',
        },
      };
    },

    async verifyAdminToken(accessToken) {
      if (!accessToken || typeof accessToken !== 'string') {
        throw AppError.unauthorized('Token de autenticação inválido.');
      }

      const user = await authRepository.getUserByToken(accessToken);
      if (!user) {
        throw AppError.unauthorized('Sessão inválida ou expirada. Faça login novamente.');
      }

      if (!isAdminUser(user)) {
        throw AppError.forbidden('Acesso restrito ao curador administrador.');
      }

      return {
        id: user.id,
        email: user.email,
        role: 'admin',
      };
    },

    async logout(accessToken) {
      if (accessToken) {
        await authRepository.signOutByToken(accessToken).catch(() => {});
      }
      return true;
    },
  };
}

export const adminAuthService = createAdminAuthService();
