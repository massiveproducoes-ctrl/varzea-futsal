export const PORTAL_NAME = 'Varzea Futsal';
export const PORTAL_SHORT_MARK = 'VF';

export const ADMIN_TOKEN_STORAGE_KEY = 'varzea_futsal_admin_token';

export const LOCAL_API_BASE_URL = 'http://localhost:3001/api/v1';
export const PRODUCTION_API_BASE_URL =
  'https://varzea-futsal-production.up.railway.app/api/v1';

export function getApiBaseUrl() {
  if (typeof window !== 'undefined') {
    if (window.__APP_CONFIG__?.API_BASE_URL) {
      return window.__APP_CONFIG__.API_BASE_URL.replace(/\/+$/, '');
    }
    const meta =
      typeof document !== 'undefined'
        ? document.querySelector('meta[name="api-base-url"]')
        : null;
    if (meta?.content) {
      return meta.content.replace(/\/+$/, '');
    }
    const host = window.location?.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return LOCAL_API_BASE_URL;
    }
  }
  return PRODUCTION_API_BASE_URL;
}

export const REGION_OPTIONS = Object.freeze([
  { value: 'ALL', label: 'Todos' },
  { value: 'PA', label: 'PA' },
  { value: 'AP', label: 'AP' },
  { value: 'AM', label: 'AM' },
  { value: 'NE', label: 'NE' },
  { value: 'OTHER', label: 'Outros (NO/BR)' },
]);

export const MOMENT_CATEGORY_OPTIONS = Object.freeze([
  { value: 'all', label: 'Todos' },
  { value: 'goals', label: 'Gols' },
  { value: 'edits', label: 'Edits' },
  { value: 'narrations', label: 'Narrações' },
  { value: 'highlights', label: 'Highlights' },
  { value: 'dribbles', label: 'Dribles' },
  { value: 'saves', label: 'Defesas' },
  { value: 'memes', label: 'Memes' },
]);

export const BRAZILIAN_STATE_CODES = Object.freeze([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);
