import multer from 'multer';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  EDITORIAL_MEDIA_MAX_BYTES,
  PROOF_IMAGE_MAX_BYTES,
} from '../constants/domain.js';
import { AppError } from '../constants/errors.js';

const ALLOWED_MIME_SET = new Set(ALLOWED_IMAGE_MIME_TYPES);

export function createImageUploadMiddleware({
  fieldName,
  maxSizeBytes = PROOF_IMAGE_MAX_BYTES,
}) {
  const uploader = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxSizeBytes,
      files: 1,
    },
    fileFilter(_req, file, callback) {
      if (!ALLOWED_MIME_SET.has(file.mimetype)) {
        callback(
          AppError.unprocessable(
            'Formato de imagem inválido. Envie apenas arquivos PNG, JPG ou WEBP.',
          ),
        );
        return;
      }
      callback(null, true);
    },
  });

  return uploader.single(fieldName);
}

export const proofImageUpload = createImageUploadMiddleware({
  fieldName: 'proof_image',
  maxSizeBytes: PROOF_IMAGE_MAX_BYTES,
});

export const editorialMediaUpload = createImageUploadMiddleware({
  fieldName: 'file',
  maxSizeBytes: EDITORIAL_MEDIA_MAX_BYTES,
});
