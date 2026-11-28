import { z } from 'zod';
import {
  DATA_ORIGINS,
  REJECTION_REASONS,
  SUBMISSION_STATUSES,
  SUBMISSION_TYPES,
} from '../constants/domain.js';
import { paginationFields, uuidSchema } from './commonValidators.js';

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

export const listAdminSubmissionsQuerySchema = z.object({
  status: z
    .enum(SUBMISSION_STATUSES, {
      errorMap: () => ({
        message: 'Status de submissão inválido. Use pending, approved ou rejected.',
      }),
    })
    .optional(),
  submissionType: z
    .enum(SUBMISSION_TYPES, {
      errorMap: () => ({
        message: 'Tipo de contribuição inválido.',
      }),
    })
    .optional(),
  dataOrigin: z
    .enum(DATA_ORIGINS, {
      errorMap: () => ({
        message: 'Origem do dado inválida.',
      }),
    })
    .optional(),
  ...paginationFields,
});

const plainObjectSchema = z
  .record(z.unknown())
  .refine(
    (val) => Object.keys(val).length > 0,
    'O objeto de dados não pode estar vazio.',
  );

export const patchSubmissionSchema = z
  .object({
    payload: plainObjectSchema.optional(),
    proof_url: z
      .union([
        z.null(),
        z.literal(''),
        z
          .string()
          .trim()
          .url('Informe um link de prova válido.')
          .refine(
            (url) => url.startsWith('http://') || url.startsWith('https://'),
            'O link de prova deve começar com http:// ou https://.',
          ),
      ])
      .optional()
      .transform((val) => (val === '' ? null : val)),
    reviewer_notes: z
      .string()
      .trim()
      .max(1000, 'Observação do curador muito longa.')
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.payload !== undefined ||
      data.proof_url !== undefined ||
      data.reviewer_notes !== undefined,
    'Informe ao menos um campo para atualizar a submissão.',
  );

export const approveSubmissionSchema = z.object({
  normalized_payload: plainObjectSchema.optional(),
  target_entity_id: uuidSchema.optional(),
  publish_as: z
    .enum(['moment'], { errorMap: () => ({ message: 'publish_as aceita apenas "moment".' }) })
    .optional(),
  allow_duplicate: z.boolean().optional(),
  reviewer_notes: z
    .string()
    .trim()
    .max(1000, 'Observação do curador muito longa.')
    .nullable()
    .optional(),
});

export const rejectSubmissionSchema = z.object({
  rejection_reason: z.enum(REJECTION_REASONS, {
    errorMap: () => ({
      message: 'Selecione um motivo padronizado de rejeição válido.',
    }),
  }),
  reviewer_notes: z
    .string()
    .trim()
    .max(1000, 'Observação do curador muito longa.')
    .nullable()
    .optional(),
});
