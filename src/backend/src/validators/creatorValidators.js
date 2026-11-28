import { z } from 'zod';
import { CREATOR_ROLES } from '../constants/domain.js';
import {
  optionalSearchSchema,
  paginationFields,
  regionQuerySchema,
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
