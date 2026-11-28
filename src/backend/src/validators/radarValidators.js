import { z } from 'zod';
import { uuidSchema } from './commonValidators.js';

export const createMonitoredProfileSchema = z.object({
  platform: z.enum(['instagram', 'youtube'], {
    errorMap: () => ({
      message: 'Plataforma inválida. Use instagram ou youtube.',
    }),
  }),
  handle_or_url: z
    .string({ required_error: 'Informe o @usuário, URL ou Channel ID.' })
    .trim()
    .min(2, 'O identificador do perfil é muito curto.')
    .max(240, 'O identificador do perfil é muito longo.'),
  label: z
    .string({ required_error: 'Informe o nome amigável do perfil/canal.' })
    .trim()
    .min(2, 'O nome amigável deve ter pelo menos 2 caracteres.')
    .max(120, 'O nome amigável é muito longo.'),
  category_hint: z
    .string()
    .trim()
    .min(2, 'Informe uma categoria sugerida válida.')
    .max(40, 'Categoria sugerida muito longa.')
    .optional()
    .default('Gols'),
  priority: z
    .enum(['matchday', 'daily'], {
      errorMap: () => ({
        message: 'Frequência inválida. Use matchday ou daily.',
      }),
    })
    .optional()
    .default('matchday'),
  is_active: z.boolean().optional().default(true),
});

export const updateMonitoredProfileSchema = createMonitoredProfileSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Informe ao menos um campo para atualizar o perfil monitorado.',
  );

export const runRadarSchema = z.object({
  profile_id: uuidSchema.optional(),
});
