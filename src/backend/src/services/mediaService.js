import { AppError } from '../constants/errors.js';
import { storageRepository as defaultStorageRepository } from '../repositories/storageRepository.js';

export function createMediaService({
  storageRepository = defaultStorageRepository,
} = {}) {
  return {
    async uploadEditorialImage({ folder, file }) {
      if (!file || !file.buffer) {
        throw AppError.unprocessable(
          'Selecione uma imagem PNG, JPG ou WEBP para enviar.',
          [{ field: 'file', message: 'Arquivo obrigatório.' }],
        );
      }

      const uploaded = await storageRepository.uploadEditorialMedia({
        folder,
        buffer: file.buffer,
        contentType: file.mimetype,
      });

      return {
        path: uploaded.path,
        public_url: uploaded.publicUrl,
      };
    },
  };
}

export const mediaService = createMediaService();
