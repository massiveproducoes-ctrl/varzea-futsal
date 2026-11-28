import { z } from 'zod';
import {
  TOURNAMENT_PLACEMENTS,
  TOURNAMENT_STATUSES,
} from '../constants/domain.js';
import {
  optionalSearchSchema,
  optionalUuidSchema,
  paginationFields,
  regionQuerySchema,
  stateCodeSchema,
  uuidSchema,
} from './commonValidators.js';

const isoDateSchema = z
  .string({ required_error: 'Informe a data no formato AAAA-MM-DD.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data no formato AAAA-MM-DD.');

export const listTournamentsQuerySchema = z.object({
  region: regionQuerySchema,
  status: z
    .enum(TOURNAMENT_STATUSES, {
      errorMap: () => ({
        message: 'Status de torneio inválido. Use scheduled, ongoing ou finished.',
      }),
    })
    .optional(),
  search: optionalSearchSchema,
  ...paginationFields,
});

export const createTournamentSchema = z.object({
  name: z
    .string({ required_error: 'Informe o nome do torneio.' })
    .trim()
    .min(2, 'O nome do torneio deve ter pelo menos 2 caracteres.')
    .max(140, 'Nome do torneio muito longo.'),
  edition: z
    .string({ required_error: 'Informe a edição ou ano do torneio.' })
    .trim()
    .min(1, 'Informe a edição ou ano do torneio.')
    .max(40, 'Edição muito longa.'),
  city: z
    .string({ required_error: 'Informe a cidade.' })
    .trim()
    .min(2, 'A cidade deve ter pelo menos 2 caracteres.')
    .max(100, 'Cidade muito longa.'),
  state_code: stateCodeSchema,
  start_date: isoDateSchema,
  end_date: z.preprocess(
    (val) => (val === '' ? null : val),
    isoDateSchema.nullable().optional(),
  ),
  status: z
    .enum(TOURNAMENT_STATUSES, {
      errorMap: () => ({ message: 'Status de torneio inválido.' }),
    })
    .default('scheduled'),
  venue_id: optionalUuidSchema,
  broadcaster_creator_id: optionalUuidSchema,
  top_scorer_player_id: optionalUuidSchema,
  top_scorer_goals: z.preprocess(
    (val) => (val === '' ? null : val),
    z.coerce.number().int().min(0, 'Gols devem ser >= 0.').nullable().optional(),
  ),
  mvp_player_id: optionalUuidSchema,
  description: z.string().trim().max(1000).nullable().optional(),
});

export const updateTournamentSchema = createTournamentSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o torneio.',
  );

const entryItemSchema = z.object({
  team_id: uuidSchema,
  placement: z
    .enum(TOURNAMENT_PLACEMENTS, {
      errorMap: () => ({ message: 'Colocação de torneio inválida.' }),
    })
    .default('participant'),
  player_ids: z.array(uuidSchema).optional().default([]),
});

export const replaceTournamentEntriesSchema = z.object({
  entries: z.array(entryItemSchema),
});
