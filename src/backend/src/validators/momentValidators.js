import { z } from 'zod';
import {
  MOMENT_CARD_SIZES,
  MOMENT_CATEGORIES,
  MOMENT_CONTENT_TYPES,
} from '../constants/domain.js';
import {
  httpUrlSchema,
  optionalStateCodeSchema,
  optionalUrlSchema,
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
  thumbnail_url: optionalUrlSchema,
  preview_url: optionalUrlSchema,
  duration_seconds: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? null : val),
    z.coerce
      .number({ invalid_type_error: 'A duração deve ser numérica em segundos.' })
      .int('A duração deve ser inteira em segundos.')
      .positive('A duração deve ser maior que zero.')
      .nullable()
      .optional(),
  ),
  creator_id: optionalUuidSchema,
  creator_name: z
    .string()
    .trim()
    .max(120, 'O nome do criador é muito longo.')
    .nullable()
    .optional(),
  context: z
    .string()
    .trim()
    .max(240, 'O contexto do vídeo é muito longo.')
    .nullable()
    .optional(),
  social_caption: z
    .string()
    .trim()
    .max(2200, 'A legenda social é muito longa.')
    .nullable()
    .optional(),
  tournament_id: optionalUuidSchema,
  match_id: optionalUuidSchema,
  player_id: optionalUuidSchema,
  state_code: optionalStateCodeSchema,
  content_type: z
    .enum(MOMENT_CONTENT_TYPES, {
      errorMap: () => ({
        message:
          'Tipo de conteúdo inválido. Use reel, highlight, photo, carousel, live ou promo.',
      }),
    })
    .optional(),
  card_size: z
    .enum(MOMENT_CARD_SIZES, {
      errorMap: () => ({
        message: 'Tamanho do card inválido. Use 9:16, 16:9, 1:1 ou 3:4.',
      }),
    })
    .optional(),
  is_live: z.boolean().optional(),
  is_featured: z.boolean().optional().default(false),
  is_available: z.boolean().optional().default(true),
});

export const updateMomentSchema = createMomentSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o vídeo.',
  );

export const regeneratePreviewSchema = z.object({
  startSeconds: z.coerce
    .number({ invalid_type_error: 'O segundo inicial deve ser numérico.' })
    .min(0, 'O segundo inicial não pode ser negativo.')
    .max(600, 'O segundo inicial deve ser no máximo 600 segundos.')
    .optional(),
});

export const MOMENT_REACTION_KINDS = Object.freeze(['brabo', 'absurdo', 'respeito']);

export const reactMomentSchema = z.object({
  kind: z.enum(MOMENT_REACTION_KINDS, {
    errorMap: () => ({
      message: 'Reação inválida. Use brabo, absurdo ou respeito.',
    }),
  }),
});
