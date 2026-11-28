import { z } from 'zod';
import { PLAYER_POSITIONS } from '../constants/domain.js';
import {
  optionalSearchSchema,
  optionalUrlSchema,
  optionalUuidSchema,
  paginationFields,
  regionQuerySchema,
  stateCodeSchema,
} from './commonValidators.js';

export const listPlayersQuerySchema = z.object({
  region: regionQuerySchema,
  search: optionalSearchSchema,
  ...paginationFields,
});

export const createPlayerSchema = z.object({
  nickname: z
    .string({ required_error: 'Informe o apelido de quadra do jogador.' })
    .trim()
    .min(2, 'O apelido deve ter pelo menos 2 caracteres.')
    .max(80, 'Apelido muito longo.'),
  full_name: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(140).nullable().optional(),
  ),
  position: z.preprocess(
    (val) => (val === '' ? null : val),
    z
      .enum(PLAYER_POSITIONS, {
        errorMap: () => ({
          message: 'Posição inválida. Use goalkeeper, defender, winger, pivot ou universal.',
        }),
      })
      .nullable()
      .optional(),
  ),
  city: z
    .string({ required_error: 'Informe a cidade.' })
    .trim()
    .min(2, 'A cidade deve ter pelo menos 2 caracteres.')
    .max(100, 'Cidade muito longa.'),
  state_code: stateCodeSchema,
  current_team_id: optionalUuidSchema,
  avatar_url: optionalUrlSchema,
  social_url: optionalUrlSchema,
});

export const updatePlayerSchema = createPlayerSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o jogador.',
  );
