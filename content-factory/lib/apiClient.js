const DEFAULT_API_BASE_URL =
  process.env.API_BASE_URL ||
  'https://varzea-futsal-production.up.railway.app/api/v1';

export function parseCliArgs(argv = process.argv.slice(2)) {
  const args = {};
  for (const token of argv) {
    if (!token.startsWith('--')) continue;
    const eqIndex = token.indexOf('=');
    if (eqIndex === -1) {
      args[token.slice(2)] = true;
    } else {
      args[token.slice(2, eqIndex)] = token.slice(eqIndex + 1);
    }
  }
  return args;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Falha ao consultar API (${res.status}) em ${url}: ${body.slice(0, 200)}`);
  }
  const payload = await res.json();
  return payload?.data ?? payload;
}

export async function fetchMatchById(matchId, apiBaseUrl = DEFAULT_API_BASE_URL) {
  const base = apiBaseUrl.replace(/\/+$/, '');
  return fetchJson(`${base}/matches/${encodeURIComponent(matchId)}`);
}

export async function fetchMomentById(momentId, apiBaseUrl = DEFAULT_API_BASE_URL) {
  const base = apiBaseUrl.replace(/\/+$/, '');
  return fetchJson(`${base}/moments/${encodeURIComponent(momentId)}`);
}

export async function fetchHomeFeed(apiBaseUrl = DEFAULT_API_BASE_URL) {
  const base = apiBaseUrl.replace(/\/+$/, '');
  return fetchJson(`${base}/home`);
}

export function getDemoFixtures() {
  return {
    match: {
      id: 'demo-match-01',
      stage: 'final',
      status: 'finished',
      home_score: 4,
      away_score: 3,
      kickoff_at: new Date().toISOString(),
      home_team: { name: 'Remo Várzea FC', short_name: 'REM' },
      away_team: { name: 'União Benevides', short_name: 'UNI' },
      tournament: { name: 'Copa Série A Benevides', edition: '2026', city: 'Benevides', state_code: 'PA' },
      venue: { name: 'Ginásio Municipal de Benevides', city: 'Benevides', state_code: 'PA' },
    },
    moment: {
      id: 'demo-moment-01',
      title: 'Cavadinha gelada no ângulo na decisão',
      category: 'goals',
      context: 'Final eletrizante com ginásio lotado em Benevides/PA.',
      external_url: 'https://www.instagram.com/reel/demo/',
      preview_url: null,
      thumbnail_url: null,
      state_code: 'PA',
      creator: { name: 'Pará Futsal TV', handle: 'parafutsaltv' },
      tournament: { name: 'Copa Série A Benevides', city: 'Benevides', state_code: 'PA' },
    },
  };
}
