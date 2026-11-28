export const BRAZILIAN_STATES = Object.freeze([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);

export const NORTHEAST_STATES = Object.freeze([
  'AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE',
]);

export const DIRECT_NORTH_FILTER_STATES = Object.freeze(['PA', 'AP', 'AM']);

const BRAZILIAN_STATE_SET = new Set(BRAZILIAN_STATES);
const NORTHEAST_STATE_SET = new Set(NORTHEAST_STATES);
const DIRECT_NORTH_SET = new Set(DIRECT_NORTH_FILTER_STATES);

export const OTHER_STATES = Object.freeze(
  BRAZILIAN_STATES.filter(
    (code) => !DIRECT_NORTH_SET.has(code) && !NORTHEAST_STATE_SET.has(code),
  ),
);

export const REGION_FILTERS = Object.freeze(['ALL', 'PA', 'AP', 'AM', 'NE', 'OTHER']);

export const REGION_LABELS_PT_BR = Object.freeze({
  ALL: 'Todos',
  PA: 'PA',
  AP: 'AP',
  AM: 'AM',
  NE: 'NE',
  OTHER: 'Outros (NO/BR)',
});

export function normalizeStateCode(code) {
  if (typeof code !== 'string') return '';
  return code.trim().toUpperCase();
}

export function isValidBrazilianState(code) {
  return BRAZILIAN_STATE_SET.has(normalizeStateCode(code));
}

export function stateToRegionFilter(code) {
  const normalized = normalizeStateCode(code);
  if (!BRAZILIAN_STATE_SET.has(normalized)) return null;
  if (DIRECT_NORTH_SET.has(normalized)) return normalized;
  if (NORTHEAST_STATE_SET.has(normalized)) return 'NE';
  return 'OTHER';
}

export function getStatesForRegionFilter(region) {
  if (typeof region !== 'string') return null;
  const normalized = region.trim().toUpperCase();
  if (normalized === 'ALL') return null;
  if (DIRECT_NORTH_SET.has(normalized)) return [normalized];
  if (normalized === 'NE') return [...NORTHEAST_STATES];
  if (normalized === 'OTHER') return [...OTHER_STATES];
  return null;
}
