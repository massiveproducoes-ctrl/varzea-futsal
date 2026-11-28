import { z } from 'zod';
import {
  TOURNAMENT_ARCHIVE_DOC_TYPES,
  TOURNAMENT_PLACEMENTS,
  TOURNAMENT_STATUSES,
} from '../constants/domain.js';
import {
  optionalSearchSchema,
  optionalUrlSchema,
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
        message: 'Status de torneio inválido. Use scheduled, upcoming, ongoing, finished ou archived.',
      }),
    })
    .optional(),
  city: optionalSearchSchema,
  search: optionalSearchSchema,
  ...paginationFields,
});

export const createTournamentSchema = z.object({
  name: z
    .string({ required_error: 'Informe o nome do torneio.' })
    .trim()
    .min(2, 'O nome do torneio deve ter pelo menos 2 caracteres.')
    .max(140, 'Nome do torneio muito longo.'),
  slug: z.string().trim().max(160).optional(),
  edition: z.string().trim().max(40, 'Edição muito longa.').optional(),
  season_year: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? undefined : val),
    z.coerce.number().int().min(1950).max(2100).optional(),
  ),
  city: z
    .string({ required_error: 'Informe a cidade.' })
    .trim()
    .min(2, 'A cidade deve ter pelo menos 2 caracteres.')
    .max(100, 'Cidade muito longa.'),
  state_code: stateCodeSchema.default('PA'),
  start_date: z.preprocess(
    (val) => (val === '' ? null : val),
    isoDateSchema.nullable().optional(),
  ),
  end_date: z.preprocess(
    (val) => (val === '' ? null : val),
    isoDateSchema.nullable().optional(),
  ),
  status: z
    .enum(TOURNAMENT_STATUSES, {
      errorMap: () => ({ message: 'Status de torneio inválido.' }),
    })
    .default('ongoing'),
  cover_url: optionalUrlSchema,
  champion_team: z.string().trim().max(120).nullable().optional(),
  runner_up_team: z.string().trim().max(120).nullable().optional(),
  venue_id: optionalUuidSchema,
  broadcaster_creator_id: optionalUuidSchema,
  top_scorer_player_id: optionalUuidSchema,
  top_scorer_goals: z.preprocess(
    (val) => (val === '' ? null : val),
    z.coerce.number().int().min(0, 'Gols devem ser >= 0.').nullable().optional(),
  ),
  mvp_player_id: optionalUuidSchema,
  description: z.string().trim().max(2500).nullable().optional(),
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

export const standingsRowSchema = z.object({
  group_name: z.string().trim().min(1).max(80).default('Classificação Geral'),
  position: z.coerce.number().int().min(1).default(1),
  team_name: z.string().trim().min(1, 'Informe o nome do time.').max(120),
  played: z.coerce.number().int().min(0).default(0),
  wins: z.coerce.number().int().min(0).default(0),
  draws: z.coerce.number().int().min(0).default(0),
  losses: z.coerce.number().int().min(0).default(0),
  goals_for: z.coerce.number().int().min(0).default(0),
  goals_against: z.coerce.number().int().min(0).default(0),
  goal_diff: z.coerce.number().int().optional(),
  points: z.coerce.number().int().default(0),
});

export const standingsPayloadSchema = z.object({
  group_name: z.string().trim().min(1).max(80).optional(),
  rows: z.array(standingsRowSchema),
});

export const replaceTournamentStandingsSchema = standingsPayloadSchema;

const optionalHttpsUrlSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .url('Informe um link válido.')
    .refine((url) => url.startsWith('https://'), 'O link do documento deve começar com https://.')
    .nullable()
    .optional(),
);

export const archiveCreateSchema = z.object({
  doc_type: z
    .enum(TOURNAMENT_ARCHIVE_DOC_TYPES, {
      errorMap: () => ({
        message: 'Tipo de documento inválido. Use scoresheet, photo, document ou story.',
      }),
    })
    .default('scoresheet'),
  title: z
    .string({ required_error: 'Informe o título do documento.' })
    .trim()
    .min(2, 'O título deve ter pelo menos 2 caracteres.')
    .max(200, 'Título muito longo.'),
  media_url: optionalHttpsUrlSchema,
  source_credit: z.string().trim().max(200).nullable().optional(),
  notes: z.string().trim().max(3000).nullable().optional(),
  recorded_year: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? null : val),
    z.coerce.number().int().min(1950).max(2100).nullable().optional(),
  ),
});

export const createTournamentArchiveSchema = archiveCreateSchema;

export const listTournamentArchivesQuerySchema = z.object({
  doc_type: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z
      .enum(TOURNAMENT_ARCHIVE_DOC_TYPES, {
        errorMap: () => ({
          message: 'Tipo de documento inválido. Use scoresheet, photo, document ou story.',
        }),
      })
      .optional(),
  ),
});
