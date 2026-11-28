import { AppError } from '../constants/errors.js';
import { submissionRepository as defaultSubmissionRepository } from '../repositories/submissionRepository.js';
import { storageRepository as defaultStorageRepository } from '../repositories/storageRepository.js';

export function createSubmissionService({
  submissionRepository = defaultSubmissionRepository,
  storageRepository = defaultStorageRepository,
} = {}) {
  return {
    async submitPublicContribution({
      submission_type,
      payload,
      proof_url = null,
      proofFile = null,
      contributor_name = null,
      contributor_contact = null,
      website = '',
    }) {
      // D13: Reject automated bots that fill the hidden honeypot field
      if (typeof website === 'string' && website.trim().length > 0) {
        throw AppError.badRequest('Envio bloqueado pela proteção anti-spam.');
      }

      const normalizedProofUrl =
        typeof proof_url === 'string' && proof_url.trim().length > 0
          ? proof_url.trim()
          : null;

      // RN02 & CB07: At least one verifiable proof (link or image) is mandatory
      if (!normalizedProofUrl && !proofFile) {
        throw AppError.unprocessable(
          'É obrigatório informar um link público de prova ou enviar um print comprobatório.',
          [
            {
              field: 'proof',
              message: 'Informe um link de prova ou anexe uma imagem PNG, JPG ou WEBP.',
            },
          ],
        );
      }

      let proofImagePath = null;
      if (proofFile) {
        const uploaded = await storageRepository.uploadProofImage({
          buffer: proofFile.buffer,
          contentType: proofFile.mimetype,
        });
        proofImagePath = uploaded.path;
      }

      try {
        // RN01 & RN02: Always force pending status and community_submission origin
        const created = await submissionRepository.create({
          submission_type,
          payload,
          proof_url: normalizedProofUrl,
          proof_image_path: proofImagePath,
          data_origin: 'community_submission',
          contributor_name,
          contributor_contact,
          status: 'pending',
        });

        return {
          id: created.id,
          status: created.status,
          created_at: created.created_at,
          message:
            'Envio recebido! Nossa curadoria vai conferir a prova antes de publicar.',
        };
      } catch (error) {
        if (proofImagePath) {
          await storageRepository.removeProofImage(proofImagePath).catch(() => {});
        }
        throw error;
      }
    },
  };
}

export const submissionService = createSubmissionService();
