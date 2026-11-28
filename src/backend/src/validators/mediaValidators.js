import { z } from 'zod';
import { MEDIA_FOLDERS } from '../constants/domain.js';

export const uploadEditorialMediaSchema = z.object({
  folder: z.enum(MEDIA_FOLDERS, {
    errorMap: () => ({
      message: 'Pasta inválida. Use teams, players, creators, venues ou moments.',
    }),
  }),
});
