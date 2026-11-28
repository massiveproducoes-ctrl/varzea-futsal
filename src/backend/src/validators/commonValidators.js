import { z } from 'zod';
import { AppError } from '../constants/errors.js';
import { REGION_FILTERS } from '../constants/regions.js';

export const uuidSchema = z.string().uuid('Identificador UUID inválido.');

export const slugSchema = z
  .string()
  .trim()
  .min(1, 'Slug obrigatório.')
  .max(160, 'Slug inválido.');

export const regionQuerySchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() ? val.trim().toUpperCase() : 'ALL'),
  z.enum(REGION_FILTERS, {
    errorMap: () => ({
      message: 'Filtro regional inválido. Use ALL, PA, AP, AM, NE ou OTHER.',
    }),
  }),
);

export const paginationFields = {
  page: z.coerce
    .number({ invalid_type_error: 'O parâmetro page deve ser numérico.' })
    .int('O parâmetro page deve ser inteiro.')
    .min(1, 'O parâmetro page deve ser maior ou igual a 1.')
    .default(1),
  limit: z.coerce
    .number({ invalid_type_error: 'O parâmetro limit deve ser numérico.' })
    .int('O parâmetro limit deve ser inteiro.')
    .min(1, 'O parâmetro limit deve ser maior ou igual a 1.')
    .max(100, 'O parâmetro limit deve ser no máximo 100.')
    .default(20),
};

export const optionalSearchSchema = z
  .string()
  .trim()
  .max(100, 'Termo de busca muito longo.')
  .optional()
  .default('');

export const uuidParamSchema = z.object({ id: uuidSchema });
export const slugParamSchema = z.object({ slug: slugSchema });

function formatIssues(zodError) {
  return zodError.issues.map((issue) => ({
    field: issue.path.join('.') || 'query',
    message: issue.message,
  }));
}

export function parseQuery(schema, rawQuery) {
  const result = schema.safeParse(rawQuery);
  if (!result.success) {
    throw AppError.badRequest(
      'Parâmetros de consulta inválidos.',
      formatIssues(result.error),
    );
  }
  return result.data;
}

export function parseParams(schema, rawParams) {
  const result = schema.safeParse(rawParams);
  if (!result.success) {
    throw AppError.badRequest(
      'Parâmetros da rota inválidos.',
      formatIssues(result.error),
    );
  }
  return result.data;
}

export function parseBody(schema, rawBody) {
  return schema.parse(rawBody);
}
