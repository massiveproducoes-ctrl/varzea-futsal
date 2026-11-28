import { z } from 'zod';
import {
  optionalSearchSchema,
  optionalUrlSchema,
  paginationFields,
  regionQuerySchema,
  stateCodeSchema,
} from './commonValidators.js';

export const listTeamsQuerySchema = z.object({
  region: regionQuerySchema,
  search: optionalSearchSchema,
  ...paginationFields,
});

export const createTeamSchema = z.object({
  name: z
    .string({ required_error: 'Informe o nome da equipe.' })
    .trim()
    .min(2, 'O nome da equipe deve ter pelo menos 2 caracteres.')
    .max(120, 'O nome da equipe é muito longo.'),
  short_name: z
    .string({ required_error: 'Informe a sigla da equipe.' })
    .trim()
    .min(2, 'A sigla deve ter entre 2 e 10 caracteres.')
    .max(10, 'A sigla deve ter entre 2 e 10 caracteres.'),
  city: z
    .string({ required_error: 'Informe a cidade.' })
    .trim()
    .min(2, 'A cidade deve ter pelo menos 2 caracteres.')
    .max(100, 'Nome da cidade muito longo.'),
  state_code: stateCodeSchema,
  badge_url: optionalUrlSchema,
});

export const updateTeamSchema = createTeamSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar a equipe.',
  );
