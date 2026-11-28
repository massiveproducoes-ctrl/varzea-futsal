import { z } from 'zod';
import { CREATOR_ROLES } from '../constants/domain.js';
import {
  httpUrlSchema,
  optionalSearchSchema,
  optionalUrlSchema,
  paginationFields,
  regionQuerySchema,
  stateCodeSchema,
} from './commonValidators.js';

export const listCreatorsQuerySchema = z.object({
  region: regionQuerySchema,
  role: z
    .enum(CREATOR_ROLES, {
      errorMap: () => ({
        message: 'Tipo de criador ou canal inválido.',
      }),
    })
    .optional(),
  search: optionalSearchSchema,
  ...paginationFields,
});

export const createCreatorSchema = z.object({
  name: z
    .string({ required_error: 'Informe o nome do criador ou canal.' })
    .trim()
    .min(2, 'O nome deve ter pelo menos 2 caracteres.')
    .max(120, 'Nome muito longo.'),
  handle: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(80).nullable().optional(),
  ),
  role: z
    .enum(CREATOR_ROLES, {
      errorMap: () => ({ message: 'Tipo de criador ou canal inválido.' }),
    })
    .default('media'),
  city: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(100).nullable().optional(),
  ),
  state_code: stateCodeSchema,
  avatar_url: optionalUrlSchema,
  external_url: httpUrlSchema,
  bio: z.string().trim().max(500).nullable().optional(),
  is_featured: z.boolean().optional().default(false),
});

export const updateCreatorSchema = createCreatorSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o criador ou canal.',
  );
