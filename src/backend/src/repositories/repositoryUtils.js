import { AppError } from '../constants/errors.js';

export function slugify(value) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  return normalized || 'item';
}

export async function ensureUniqueSlug(client, table, baseText, excludeId = null) {
  const baseSlug = slugify(baseText);
  let query = client.from(table).select('id, slug').like('slug', `${baseSlug}%`);

  if (excludeId) {
    query = query.neq('id', excludeId);
  }

  const { data, error } = await query;
  if (error) {
    throw mapSupabaseError(error);
  }

  const existingSlugs = new Set((data || []).map((row) => row.slug));
  if (!existingSlugs.has(baseSlug)) {
    return baseSlug;
  }

  let suffix = 2;
  while (existingSlugs.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

export function getPaginationRange(page = 1, limit = 20) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const from = (safePage - 1) * safeLimit;
  const to = from + safeLimit - 1;
  return { page: safePage, limit: safeLimit, from, to };
}

export function sanitizeSearchTerm(search) {
  if (typeof search !== 'string') return '';
  return search.trim().replace(/[%_,()]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function mapSupabaseError(error, fallbackMessage = 'Erro ao acessar os dados.') {
  if (!error) return AppError.internal(fallbackMessage);
  if (error instanceof AppError) return error;

  const code = error.code;
  if (code === '23505') {
    return AppError.conflict('Já existe um registro com este identificador único.');
  }
  if (code === '23503') {
    return AppError.conflict(
      'Operação bloqueada por vínculo com outros registros ou referência inexistente.',
    );
  }
  if (code === '23514') {
    return AppError.unprocessable(
      'Os dados informados violam uma regra de integridade do cadastro.',
    );
  }
  if (code === '22P02') {
    return AppError.badRequest('Identificador ou formato de parâmetro inválido.');
  }
  if (code === '23502') {
    const column = /column "([^"]+)"/.exec(error.message || '')?.[1];
    const err = AppError.unprocessable(
      column
        ? `Campo obrigatório ausente: "${column}". Preencha-o antes de publicar.`
        : 'Um campo obrigatório não foi preenchido.',
    );
    err.cause = error;
    return err;
  }
  if (code === 'PGRST204') {
    const column = /'([^']+)' column/.exec(error.message || '')?.[1];
    const err = AppError.badRequest(
      column
        ? `O campo "${column}" não existe neste cadastro. Remova-o do payload e tente novamente.`
        : 'O payload contém um campo que não existe neste cadastro.',
    );
    err.cause = error;
    return err;
  }
  if (code === 'PGRST116') {
    return AppError.notFound('Registro não encontrado.');
  }

  const internalError = AppError.internal(fallbackMessage);
  internalError.cause = error;
  return internalError;
}
