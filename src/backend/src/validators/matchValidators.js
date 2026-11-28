import { z } from 'zod';
import { MATCH_STATUSES } from '../constants/domain.js';
import {
  paginationFields,
  regionQuerySchema,
  uuidSchema,
} from './commonValidators.js';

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
