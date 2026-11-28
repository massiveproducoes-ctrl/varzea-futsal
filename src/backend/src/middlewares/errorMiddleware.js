import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../constants/errors.js';

export function errorMiddleware(err, req, res, _next) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      console.error('[API ERROR]', req.method, req.originalUrl, err);
    }
    const payload = {
      code: err.code,
      message: err.message,
    };
    if (err.details) {
      payload.details = err.details;
    }
    return res.status(err.statusCode).json({ error: payload });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    return res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos. Verifique os campos informados.',
        details,
      },
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'A imagem enviada excede o tamanho máximo permitido.',
        },
      });
    }
    return res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: 'Não foi possível processar o arquivo enviado.',
      },
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Formato JSON inválido no corpo da requisição.',
      },
    });
  }

  console.error('[API ERROR]', req.method, req.originalUrl, err);

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Erro interno do servidor. Tente novamente em instantes.',
    },
  });
}
