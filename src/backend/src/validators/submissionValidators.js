import { z } from 'zod';
import { SUBMISSION_TYPES } from '../constants/domain.js';

function parseSubmissionPayload(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value;
  }
  return null;
}

const optionalProofUrlSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z
    .string()
    .trim()
    .url('Informe um link de prova válido.')
    .refine(
      (url) => url.startsWith('http://') || url.startsWith('https://'),
      'O link de prova deve começar com http:// ou https://.',
    )
    .optional(),
);

export const createPublicSubmissionSchema = z.object({
  submission_type: z.enum(SUBMISSION_TYPES, {
    errorMap: () => ({
      message: 'Tipo de contribuição inválido.',
    }),
  }),
  payload: z
    .unknown()
    .transform((val) => parseSubmissionPayload(val))
    .refine(
      (val) => val !== null && Object.keys(val).length > 0,
      'Os dados da contribuição são obrigatórios e devem ser um objeto JSON válido.',
    ),
  proof_url: optionalProofUrlSchema,
  contributor_name: z
    .string()
    .trim()
    .max(120, 'Nome do colaborador muito longo.')
    .optional()
    .transform((val) => (val ? val : null)),
  contributor_contact: z
    .string()
    .trim()
    .max(160, 'Contato do colaborador muito longo.')
    .optional()
    .transform((val) => (val ? val : null)),
  website: z.string().optional().default(''),
});
