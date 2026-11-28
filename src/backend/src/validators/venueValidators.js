import { z } from 'zod';
import {
  optionalSearchSchema,
  optionalUrlSchema,
  paginationFields,
  regionQuerySchema,
  stateCodeSchema,
} from './commonValidators.js';

export const listVenuesQuerySchema = z.object({
  region: regionQuerySchema,
  search: optionalSearchSchema,
  ...paginationFields,
});

export const createVenueSchema = z.object({
  name: z
    .string({ required_error: 'Informe o nome do ginásio.' })
    .trim()
    .min(2, 'O nome do ginásio deve ter pelo menos 2 caracteres.')
    .max(140, 'Nome do ginásio muito longo.'),
  city: z
    .string({ required_error: 'Informe a cidade.' })
    .trim()
    .min(2, 'A cidade deve ter pelo menos 2 caracteres.')
    .max(100, 'Cidade muito longa.'),
  state_code: stateCodeSchema,
  neighborhood: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(120).nullable().optional(),
  ),
  address_reference: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(240).nullable().optional(),
  ),
  photo_url: optionalUrlSchema,
});

export const updateVenueSchema = createVenueSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o ginásio.',
  );
