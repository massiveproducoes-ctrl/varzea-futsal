import { z } from 'zod';
import { MOMENT_CATEGORIES } from '../constants/domain.js';
import {
  paginationFields,
  regionQuerySchema,
  uuidSchema,
} from './commonValidators.js';

const momentCategoryWithAll = ['all', ...MOMENT_CATEGORIES];

export const momentCategoryQuerySchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() ? val.trim().toLowerCase() : 'all'),
  z.enum(momentCategoryWithAll, {
    errorMap: () => ({
      message: 'Categoria de vídeo inválida.',
    }),
  }),
);

export const homeQuerySchema = z.object({
  region: regionQuerySchema,
  momentCategory: momentCategoryQuerySchema,
});

export const listMomentsQuerySchema = z.object({
  category: momentCategoryQuerySchema,
  region: regionQuerySchema,
  creatorId: uuidSchema.optional(),
  tournamentId: uuidSchema.optional(),
  matchId: uuidSchema.optional(),
  playerId: uuidSchema.optional(),
  page: paginationFields.page,
  limit: paginationFields.limit.default(24),
});
