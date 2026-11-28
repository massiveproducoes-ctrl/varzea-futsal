import { ADMIN_TOKEN_STORAGE_KEY, getApiBaseUrl } from '../config.js';

export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAdminToken() {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
}

export function setAdminToken(token) {
  if (typeof localStorage === 'undefined') return;
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
  }
}

export function clearAdminToken() {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
}

function buildUrl(path, query) {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const full = `${base}${normalizedPath}`;

  if (!query || typeof query !== 'object') return full;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }

  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

export async function apiRequest(
  path,
  { method = 'GET', query = null, body = null, formData = null, auth = false } = {},
) {
  const headers = {
    Accept: 'application/json',
  };

  if (auth) {
    const token = getAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let fetchBody;
  if (formData) {
    fetchBody = formData;
  } else if (body !== null && body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: fetchBody,
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    );
  }

  if (response.status === 204) {
    return { data: null, meta: null };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const err = payload?.error || {};
    throw new ApiError(
      response.status,
      err.code || 'API_ERROR',
      err.message || 'Ocorreu um erro ao processar a solicitação.',
      err.details || null,
    );
  }

  return {
    data: payload?.data ?? null,
    meta: payload?.meta ?? null,
  };
}

export const api = {
  get: (path, opts = {}) => apiRequest(path, { ...opts, method: 'GET' }),
  post: (path, body, opts = {}) => apiRequest(path, { ...opts, method: 'POST', body }),
  patch: (path, body, opts = {}) => apiRequest(path, { ...opts, method: 'PATCH', body }),
  put: (path, body, opts = {}) => apiRequest(path, { ...opts, method: 'PUT', body }),
  delete: (path, opts = {}) => apiRequest(path, { ...opts, method: 'DELETE' }),
  postForm: (path, formData, opts = {}) =>
    apiRequest(path, { ...opts, method: 'POST', formData }),
};

export function getMoment(id) {
  return api.get(`/moments/${encodeURIComponent(id)}`);
}

export function getMatchMoments(id) {
  return api.get(`/matches/${encodeURIComponent(id)}/moments`);
}

export function reactToMoment(id, kind) {
  return api.post(`/moments/${encodeURIComponent(id)}/react`, { kind });
}

export function getTournamentStandings(slug) {
  return api.get(`/tournaments/${encodeURIComponent(slug)}/standings`);
}

export function getTournamentArchives(slug, docType = null) {
  return api.get(`/tournaments/${encodeURIComponent(slug)}/archives`, {
    query: docType ? { doc_type: docType } : null,
  });
}

export function getHistoricalArchive() {
  return api.get('/tournaments/archive');
}

export function parseStandingsImage(tournamentId, formData) {
  return api.postForm(
    `/admin/tournaments/${encodeURIComponent(tournamentId)}/standings/parse-image`,
    formData,
    { auth: true },
  );
}
