export class AppError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Requisição inválida.', details = null) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }

  static unauthorized(message = 'Autenticação obrigatória.') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Acesso restrito ao curador administrador.') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Recurso não encontrado.') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message = 'Conflito com registro existente.') {
    return new AppError(409, 'CONFLICT', message);
  }

  static payloadTooLarge(message = 'Arquivo excede o tamanho máximo permitido.') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', message);
  }

  static unprocessable(message = 'Dados inválidos.', details = null) {
    return new AppError(422, 'VALIDATION_ERROR', message, details);
  }

  static tooManyRequests(message = 'Muitos envios em pouco tempo. Aguarde alguns minutos e tente novamente.') {
    return new AppError(429, 'RATE_LIMIT_EXCEEDED', message);
  }

  static internal(message = 'Erro interno do servidor. Tente novamente em instantes.') {
    return new AppError(500, 'INTERNAL_ERROR', message);
  }

  static serviceUnavailable(message = 'Serviço temporariamente indisponível.') {
    return new AppError(503, 'SERVICE_UNAVAILABLE', message);
  }
}
