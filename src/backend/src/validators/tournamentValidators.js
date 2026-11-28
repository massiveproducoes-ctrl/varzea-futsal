import { z } from 'zod';
import { TOURNAMENT_STATUSES } from '../constants/domain.js';
import {
  optionalSearchSchema,
  paginationFields,
  regionQuerySchema,
} from './commonValidators.js';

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
