import { z } from 'zod';
import { MOMENT_CATEGORIES } from '../constants/domain.js';
import {
  httpUrlSchema,
  optionalStateCodeSchema,
  optionalUuidSchema,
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

export const createMomentSchema = z.object({
  title: z
    .string({ required_error: 'Informe o título curto do vídeo.' })
    .trim()
    .min(3, 'O título deve ter pelo menos 3 caracteres.')
    .max(160, 'O título é muito longo.'),
  category: z.enum(MOMENT_CATEGORIES, {
    errorMap: () => ({
      message:
        'Categoria inválida. Use goals, edits, narrations, highlights, dribbles, saves ou memes.',
    }),
  }),
  external_url: httpUrlSchema,
  thumbnail_url: httpUrlSchema,
  duration_seconds: z.coerce
    .number({ invalid_type_error: 'A duração deve ser numérica em segundos.' })
    .int('A duração deve ser inteira em segundos.')
    .positive('A duração deve ser maior que zero.'),
  creator_id: uuidSchema,
  tournament_id: optionalUuidSchema,
  match_id: optionalUuidSchema,
  player_id: optionalUuidSchema,
  state_code: optionalStateCodeSchema,
  is_featured: z.boolean().optional().default(false),
  is_available: z.boolean().optional().default(true),
});

export const updateMomentSchema = createMomentSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o vídeo.',
  );
