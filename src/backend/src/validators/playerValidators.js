import { z } from 'zod';
import {
  optionalSearchSchema,
  paginationFields,
  regionQuerySchema,
} from './commonValidators.js';

export const listPlayersQuerySchema = z.object({
  region: regionQuerySchema,
  search: optionalSearchSchema,
  ...paginationFields,
});
