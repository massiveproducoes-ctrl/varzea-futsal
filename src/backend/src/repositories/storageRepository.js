import crypto from 'node:crypto';
import { getSupabaseAdminClient } from '../config/supabase.js';
import {
  ALLOWED_ARCHIVE_MIME_TYPES,
  MEDIA_FOLDERS,
  PROOF_SIGNED_URL_TTL_SECONDS,
  TOURNAMENT_ARCHIVE_MAX_BYTES,
} from '../constants/domain.js';
import { AppError } from '../constants/errors.js';

export const PUBLIC_MEDIA_BUCKET = 'public-media';
export const SUBMISSION_PROOFS_BUCKET = 'submission-proofs';
export const MOMENT_PREVIEWS_BUCKET = 'moment-previews';
export const TOURNAMENT_ARCHIVES_BUCKET = 'tournament-archives';

const MIME_TO_EXTENSION = Object.freeze({
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
});

const ALLOWED_ARCHIVE_MIME_SET = new Set(ALLOWED_ARCHIVE_MIME_TYPES);

const ALLOWED_FOLDER_SET = new Set(MEDIA_FOLDERS);

function buildObjectPath(prefix, contentType) {
  const ext = MIME_TO_EXTENSION[contentType] || 'bin';
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const uniqueId = crypto.randomUUID();
  return `${prefix}/${year}/${month}/${uniqueId}.${ext}`;
}

function assertSafeStoragePath(objectPath) {
  if (
    typeof objectPath !== 'string' ||
    !objectPath.trim() ||
    objectPath.includes('..') ||
    objectPath.startsWith('/')
  ) {
    throw AppError.badRequest('Caminho de arquivo inválido.');
  }
}

export function createStorageRepository(getClient = getSupabaseAdminClient) {
  return {
    async uploadProofImage({ buffer, contentType }) {
      const client = getClient();
      const objectPath = buildObjectPath('proofs', contentType);

      const { error } = await client.storage
        .from(SUBMISSION_PROOFS_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: false,
        });

      if (error) {
        throw AppError.internal('Não foi possível armazenar o print de prova.');
      }

      return { path: objectPath };
    },

    async createProofSignedUrl(
      objectPath,
      expiresInSeconds = PROOF_SIGNED_URL_TTL_SECONDS,
    ) {
      assertSafeStoragePath(objectPath);
      const client = getClient();

      const { data, error } = await client.storage
        .from(SUBMISSION_PROOFS_BUCKET)
        .createSignedUrl(objectPath, expiresInSeconds);

      if (error || !data?.signedUrl) {
        throw AppError.internal('Não foi possível gerar o link temporário da prova.');
      }

      return {
        signedUrl: data.signedUrl,
        expiresIn: expiresInSeconds,
      };
    },

    async uploadEditorialMedia({ folder, buffer, contentType }) {
      if (!ALLOWED_FOLDER_SET.has(folder)) {
        throw AppError.badRequest('Pasta de mídia editorial inválida.');
      }

      const client = getClient();
      const objectPath = buildObjectPath(folder, contentType);

      const { error } = await client.storage
        .from(PUBLIC_MEDIA_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: false,
        });

      if (error) {
        throw AppError.internal('Não foi possível enviar a imagem editorial.');
      }

      const { data } = client.storage
        .from(PUBLIC_MEDIA_BUCKET)
        .getPublicUrl(objectPath);

      return {
        path: objectPath,
        publicUrl: data.publicUrl,
      };
    },

    async uploadMomentPreviewFile({ momentId, filename, buffer, contentType }) {
      const objectPath = `${momentId}/${filename}`;
      assertSafeStoragePath(objectPath);

      const client = getClient();
      const { error } = await client.storage
        .from(MOMENT_PREVIEWS_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: true,
          cacheControl: '3600',
        });

      if (error) {
        const internalError = AppError.internal(
          'Não foi possível armazenar a prévia animada do vídeo.',
        );
        internalError.cause = error;
        throw internalError;
      }

      const { data } = client.storage
        .from(MOMENT_PREVIEWS_BUCKET)
        .getPublicUrl(objectPath);

      return {
        path: objectPath,
        publicUrl: data.publicUrl,
      };
    },

    async removeProofImage(objectPath) {
      assertSafeStoragePath(objectPath);
      const client = getClient();
      const { error } = await client.storage
        .from(SUBMISSION_PROOFS_BUCKET)
        .remove([objectPath]);

      if (error) {
        throw AppError.internal('Não foi possível remover o print de prova.');
      }
      return true;
    },

    async uploadTournamentArchiveFile({ tournamentId, buffer, contentType }) {
      if (!ALLOWED_ARCHIVE_MIME_SET.has(contentType)) {
        throw AppError.unprocessable(
          'Formato inválido para acervo. Envie PNG, JPG, WEBP ou PDF.',
        );
      }
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw AppError.unprocessable('Arquivo do acervo vazio ou inválido.');
      }
      if (buffer.length > TOURNAMENT_ARCHIVE_MAX_BYTES) {
        throw AppError.payloadTooLarge(
          'O arquivo do acervo excede o limite de 10 MB.',
        );
      }

      const objectPath = buildObjectPath(`tournaments/${tournamentId}`, contentType);
      assertSafeStoragePath(objectPath);

      const client = getClient();
      const { error } = await client.storage
        .from(TOURNAMENT_ARCHIVES_BUCKET)
        .upload(objectPath, buffer, {
          contentType,
          upsert: false,
          cacheControl: '3600',
        });

      if (error) {
        throw AppError.internal('Não foi possível enviar o arquivo para o acervo histórico.');
      }

      const { data } = client.storage
        .from(TOURNAMENT_ARCHIVES_BUCKET)
        .getPublicUrl(objectPath);

      return {
        path: objectPath,
        publicUrl: data.publicUrl,
      };
    },
  };
}

export const storageRepository = createStorageRepository();
