import { z } from 'zod';
import { MATCH_STAGES, MATCH_STATUSES } from '../constants/domain.js';
import {
  optionalStateCodeSchema,
  optionalUuidSchema,
  paginationFields,
  regionQuerySchema,
  uuidSchema,
} from './commonValidators.js';

const nullableScoreSchema = z.preprocess(
  (val) => (val === '' ? null : val),
  z.coerce
    .number({ invalid_type_error: 'O placar deve ser numérico.' })
    .int('O placar deve ser inteiro.')
    .min(0, 'O placar não pode ser negativo.')
    .nullable()
    .optional(),
);

const summaryEventSchema = z.object({
  minute: z.string().trim().max(20).optional(),
  type: z.string().trim().min(1).max(40),
  team: z.enum(['home', 'away']).optional(),
  player: z.string().trim().max(120).optional(),
  note: z.string().trim().max(240).optional(),
});

export const listMatchesQuerySchema = z.object({
  region: regionQuerySchema,
  status: z
    .enum(MATCH_STATUSES, {
      errorMap: () => ({
        message: 'Status de partida inválido.',
      }),
    })
    .optional(),
  tournamentId: uuidSchema.optional(),
  ...paginationFields,
});

export const createMatchSchema = z.object({
  tournament_id: optionalUuidSchema,
  stage: z
    .enum(MATCH_STAGES, {
      errorMap: () => ({ message: 'Fase da partida inválida.' }),
    })
    .default('friendly'),
  bracket_slot: z.preprocess(
    (val) => (val === '' ? null : val),
    z.coerce.number().int().positive().nullable().optional(),
  ),
  next_match_id: optionalUuidSchema,
  home_team_id: uuidSchema,
  away_team_id: uuidSchema,
  home_score: nullableScoreSchema,
  away_score: nullableScoreSchema,
  home_penalty_score: nullableScoreSchema,
  away_penalty_score: nullableScoreSchema,
  tiebreaker_note: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(240).nullable().optional(),
  ),
  winner_team_id: optionalUuidSchema,
  status: z
    .enum(MATCH_STATUSES, {
      errorMap: () => ({ message: 'Status de partida inválido.' }),
    })
    .default('scheduled'),
  kickoff_at: z
    .string({ required_error: 'Informe a data e hora da partida.' })
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Data/hora da partida inválida.'),
  venue_id: optionalUuidSchema,
  broadcaster_creator_id: optionalUuidSchema,
  fallback_state_code: optionalStateCodeSchema,
  summary_notes: z.string().trim().max(1500).nullable().optional(),
  summary_events: z.array(summaryEventSchema).optional().default([]),
});

export const updateMatchSchema = createMatchSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar a partida.',
  );
