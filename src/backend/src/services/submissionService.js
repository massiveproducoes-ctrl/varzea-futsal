import { PROOF_SIGNED_URL_TTL_SECONDS } from '../constants/domain.js';
import { AppError } from '../constants/errors.js';
import { submissionRepository as defaultSubmissionRepository } from '../repositories/submissionRepository.js';
import { storageRepository as defaultStorageRepository } from '../repositories/storageRepository.js';
import { venueRepository as defaultVenueRepository } from '../repositories/venueRepository.js';
import { creatorRepository as defaultCreatorRepository } from '../repositories/creatorRepository.js';
import { playerRepository as defaultPlayerRepository } from '../repositories/playerRepository.js';
import { tournamentRepository as defaultTournamentRepository } from '../repositories/tournamentRepository.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { detectMomentFormat, resolveVideoEmbed } from './momentService.js';
import { previewService as defaultPreviewService } from './previewService.js';
import { canonicalizeMediaUrl } from './radarWorkerService.js';
import { buildSocialCaption } from './repostKitService.js';

const SUBMISSION_TYPE_TO_ENTITY = Object.freeze({
  venue: 'venue',
  creator: 'creator',
  player: 'player',
  tournament: 'tournament',
  match_result: 'match',
  moment: 'moment',
});

// Real columns of public.moments that an approval may write (migrations 001–010).
// Anything else in a submission payload (tournament_name, match_label, city, type,
// entity_type, ...) is contributor context only and must never reach the insert,
// otherwise Supabase rejects it ("Could not find the 'tournament_name' column").
const MOMENT_WRITABLE_COLUMNS = Object.freeze([
  'title',
  'category',
  'external_url',
  'embed_url',
  'platform',
  'thumbnail_url',
  'duration_seconds',
  'creator_id',
  'creator_name',
  'tournament_id',
  'match_id',
  'player_id',
  'state_code',
  'is_featured',
  'is_available',
  'published_at',
  'data_origin',
  'context',
  'preview_url',
  'content_type',
  'card_size',
  'is_live',
  'social_caption',
  'source_url_canonical',
]);

const MOMENT_OPTIONAL_FK_FIELDS = Object.freeze({
  tournament_id: 'Torneio vinculado',
  match_id: 'Partida vinculada',
  player_id: 'Jogador vinculado',
  creator_id: 'Criador vinculado',
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeOptionalId(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined') return null;
  return trimmed;
}

export function sanitizeMomentEntityPayload(payload = {}) {
  const sanitized = {};
  for (const key of MOMENT_WRITABLE_COLUMNS) {
    if (payload[key] !== undefined) sanitized[key] = payload[key];
  }

  const invalid = [];
  for (const [field, label] of Object.entries(MOMENT_OPTIONAL_FK_FIELDS)) {
    if (!(field in sanitized)) continue;
    const normalized = normalizeOptionalId(sanitized[field]);
    if (normalized !== null && !UUID_REGEX.test(normalized)) {
      invalid.push({
        field,
        message: `${label} inválido: selecione um item da lista ou deixe em branco.`,
      });
    }
    sanitized[field] = normalized;
  }

  if (invalid.length > 0) {
    throw AppError.badRequest(invalid.map((i) => i.message).join(' '), invalid);
  }

  return sanitized;
}

export function createSubmissionService({
  submissionRepository = defaultSubmissionRepository,
  storageRepository = defaultStorageRepository,
  venueRepository = defaultVenueRepository,
  creatorRepository = defaultCreatorRepository,
  playerRepository = defaultPlayerRepository,
  tournamentRepository = defaultTournamentRepository,
  matchRepository = defaultMatchRepository,
  momentRepository = defaultMomentRepository,
  previewService = defaultPreviewService,
} = {}) {
  function getRepositoryForSubmissionType(submissionType) {
    switch (submissionType) {
      case 'venue':
        return venueRepository;
      case 'creator':
        return creatorRepository;
      case 'player':
        return playerRepository;
      case 'tournament':
        return tournamentRepository;
      case 'match_result':
        return matchRepository;
      case 'moment':
        return momentRepository;
      default:
        throw AppError.badRequest('Tipo de submissão não suportado para publicação.');
    }
  }

  function prepareEntityPayload(submissionType, rawPayload, dataOrigin) {
    const cleanPayload = { ...rawPayload, data_origin: dataOrigin };

    if (submissionType === 'moment' && cleanPayload.external_url) {
      const resolved = resolveVideoEmbed(cleanPayload.external_url);
      const detected = detectMomentFormat(cleanPayload.external_url);
      cleanPayload.platform = cleanPayload.platform || resolved.platform;
      if (cleanPayload.embed_url === undefined) {
        cleanPayload.embed_url = resolved.embed_url;
      }
      if (!cleanPayload.content_type) {
        cleanPayload.content_type = detected.content_type;
      }
      if (!cleanPayload.card_size) {
        cleanPayload.card_size = detected.card_size;
      }
      if (cleanPayload.is_live === undefined) {
        cleanPayload.is_live = false;
      }
      if (!cleanPayload.social_caption) {
        cleanPayload.social_caption = buildSocialCaption(cleanPayload);
      }
      if (!cleanPayload.source_url_canonical) {
        cleanPayload.source_url_canonical = canonicalizeMediaUrl(cleanPayload.external_url);
      }
      return sanitizeMomentEntityPayload(cleanPayload);
    }

    if (submissionType === 'match_result') {
      if (cleanPayload.status === 'live' && !cleanPayload.live_started_at) {
        cleanPayload.live_started_at = new Date().toISOString();
      } else if (cleanPayload.status && cleanPayload.status !== 'live') {
        cleanPayload.live_started_at = null;
      }
    }

    return cleanPayload;
  }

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

      let normalizedSubmissionPayload = payload;
      if (submission_type === 'moment' && payload && typeof payload === 'object') {
        const detected = detectMomentFormat(payload.external_url);
        // Public contributors never choose format/size/live — backend detects defaults automatically
        const {
          content_type: _ignoredType,
          card_size: _ignoredSize,
          is_live: _ignoredLive,
          ...publicRest
        } = payload;
        normalizedSubmissionPayload = {
          ...publicRest,
          content_type: detected.content_type,
          card_size: detected.card_size,
          is_live: false,
        };
      }

      const sourceUrlCanonical = canonicalizeMediaUrl(
        normalizedSubmissionPayload?.external_url || normalizedProofUrl,
      );

      try {
        // RN01 & RN02: Always force pending status and community_submission origin
        const created = await submissionRepository.create({
          submission_type,
          payload: normalizedSubmissionPayload,
          proof_url: normalizedProofUrl,
          source_url_canonical: sourceUrlCanonical,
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
        if (error?.code === '23505' || error?.cause?.code === '23505') {
          throw AppError.conflict('Este link já foi enviado anteriormente.');
        }
        throw error;
      }
    },

    async listAdminSubmissions({
      status = null,
      submissionType = null,
      dataOrigin = null,
      page = 1,
      limit = 20,
    } = {}) {
      const { items, total } = await submissionRepository.findMany({
        status,
        submissionType,
        dataOrigin,
        page,
        limit,
      });

      const formatted = items.map((item) => ({
        id: item.id,
        submission_type: item.submission_type,
        status: item.status,
        data_origin: item.data_origin,
        payload: item.payload,
        proof_url: item.proof_url,
        has_proof_image: Boolean(item.proof_image_path),
        contributor_name: item.contributor_name,
        rejection_reason: item.rejection_reason,
        reviewer_notes: item.reviewer_notes,
        reviewed_at: item.reviewed_at,
        published_entity_type: item.published_entity_type,
        published_entity_id: item.published_entity_id,
        created_at: item.created_at,
        updated_at: item.updated_at,
      }));

      return {
        items: formatted,
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 20,
            total,
          },
        },
      };
    },

    async getAdminSubmissionById(id) {
      const submission = await submissionRepository.findById(id);
      if (!submission) {
        throw AppError.notFound('Submissão não encontrada.');
      }

      let proofImageSignedUrl = null;
      let proofImageSignedUrlExpiresIn = null;

      if (submission.proof_image_path) {
        const signed = await storageRepository.createProofSignedUrl(
          submission.proof_image_path,
          PROOF_SIGNED_URL_TTL_SECONDS,
        );
        proofImageSignedUrl = signed.signedUrl;
        proofImageSignedUrlExpiresIn = signed.expiresIn;
      }

      return {
        ...submission,
        proof_image_signed_url: proofImageSignedUrl,
        proof_image_signed_url_expires_in: proofImageSignedUrlExpiresIn,
      };
    },

    async updateSubmissionBeforeReview(id, { payload, proof_url, reviewer_notes }) {
      const existing = await submissionRepository.findById(id);
      if (!existing) {
        throw AppError.notFound('Submissão não encontrada.');
      }

      if (existing.status !== 'pending') {
        throw AppError.conflict('Apenas submissões pendentes podem ser editadas.');
      }

      const nextProofUrl = proof_url !== undefined ? proof_url : existing.proof_url;
      if (!nextProofUrl && !existing.proof_image_path) {
        throw AppError.unprocessable(
          'A submissão deve manter pelo menos um link de prova ou print anexado.',
        );
      }

      const patch = {};
      if (payload !== undefined) patch.payload = payload;
      if (proof_url !== undefined) patch.proof_url = proof_url;
      if (reviewer_notes !== undefined) patch.reviewer_notes = reviewer_notes;

      return submissionRepository.update(id, patch);
    },

    async approveSubmission(
      id,
      { normalized_payload, target_entity_id, reviewer_notes, reviewerId = null } = {},
    ) {
      const submission = await submissionRepository.findById(id);
      if (!submission) {
        throw AppError.notFound('Submissão não encontrada.');
      }

      if (submission.status !== 'pending') {
        throw AppError.conflict('Esta submissão já foi revisada anteriormente.');
      }

      const mergedPayload = normalized_payload
        ? { ...submission.payload, ...normalized_payload }
        : { ...submission.payload };

      const targetRepo = getRepositoryForSubmissionType(submission.submission_type);
      const entityPayload = prepareEntityPayload(
        submission.submission_type,
        mergedPayload,
        submission.data_origin,
      );

      let published;
      if (target_entity_id) {
        published = await targetRepo.update(target_entity_id, entityPayload);
        if (!published) {
          throw AppError.notFound(
            'Registro de destino não encontrado para atualização.',
          );
        }
      } else {
        published = await targetRepo.create(entityPayload);
      }

      const entityType = SUBMISSION_TYPE_TO_ENTITY[submission.submission_type];
      const updatedSubmission = await submissionRepository.update(id, {
        status: 'approved',
        payload: mergedPayload,
        reviewer_notes: reviewer_notes ?? submission.reviewer_notes ?? null,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
        published_entity_type: entityType,
        published_entity_id: published.id,
      });

      // Trigger animated MP4/WebP preview generation in background (never blocks or fails approval)
      const skipPreviewTypes = new Set(['live', 'photo', 'promo']);
      if (
        entityType === 'moment' &&
        published?.id &&
        published?.external_url &&
        !published?.is_live &&
        !skipPreviewTypes.has(published?.content_type) &&
        typeof previewService?.generateMomentPreview === 'function'
      ) {
        Promise.resolve()
          .then(() =>
            previewService.generateMomentPreview(published.id, published.external_url),
          )
          .catch((error) => {
            console.error(
              '[PREVIEW GENERATION FAILED]',
              published.id,
              published.external_url,
              error,
            );
          });
      }

      return {
        submission: updatedSubmission,
        published_entity: {
          type: entityType,
          id: published.id,
          record: published,
        },
      };
    },

    async rejectSubmission(
      id,
      { rejection_reason, reviewer_notes = null, reviewerId = null },
    ) {
      const submission = await submissionRepository.findById(id);
      if (!submission) {
        throw AppError.notFound('Submissão não encontrada.');
      }

      if (submission.status !== 'pending') {
        throw AppError.conflict('Esta submissão já foi revisada anteriormente.');
      }

      const updated = await submissionRepository.update(id, {
        status: 'rejected',
        rejection_reason,
        reviewer_notes: reviewer_notes ?? submission.reviewer_notes ?? null,
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
      });

      return {
        id: updated.id,
        status: updated.status,
        rejection_reason: updated.rejection_reason,
        reviewer_notes: updated.reviewer_notes,
        reviewed_at: updated.reviewed_at,
      };
    },
  };
}

export const submissionService = createSubmissionService();
