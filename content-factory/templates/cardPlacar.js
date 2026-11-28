import { BASE_DOCUMENT_STYLES, VF_MONOGRAM_SVG, escapeHtml } from './styles.js';

const STAGE_LABELS = Object.freeze({
  group: 'FASE DE GRUPOS',
  round_of_16: 'OITAVAS DE FINAL',
  quarterfinal: 'QUARTAS DE FINAL',
  semifinal: 'SEMIFINAL',
  third_place: '3º LUGAR',
  final: 'FINAL',
  friendly: 'DESAFIO DA VÁRZEA',
});

function formatStatusPill(match) {
  if (match.status === 'live') return { text: 'AO VIVO', accent: true };
  if (match.status === 'finished') return { text: 'FIM DE JOGO', accent: true };
  if (match.status === 'postponed') return { text: 'ADIADO', accent: false };
  if (match.status === 'cancelled') return { text: 'CANCELADO', accent: false };

  if (match.kickoff_at) {
    const d = new Date(match.kickoff_at);
    if (!Number.isNaN(d.getTime())) {
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      return {
        text: `${day}/${month} • ${hh}H${mm === '00' ? '' : mm}`,
        accent: true,
      };
    }
  }
  return { text: 'HOJE • 20H', accent: true };
}

function getInitials(name) {
  return String(name || 'VF')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function renderCardPlacarHtml(match, { format = 'feed', portalUrl = 'varzeafutsal.com.br' } = {}) {
  const isStory = format === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;

  const tournamentName = match.tournament?.name || 'Desafio da Várzea';
  const stageLabel = STAGE_LABELS[match.stage] || 'RODADA';
  const statusPill = formatStatusPill(match);

  const homeName = match.home_team?.name || 'Mandante';
  const awayName = match.away_team?.name || 'Visitante';
  const homeShort = match.home_team?.short_name || getInitials(homeName);
  const awayShort = match.away_team?.short_name || getInitials(awayName);

  const homeScore = match.home_score ?? '–';
  const awayScore = match.away_score ?? '–';

  const hasPenalties =
    match.home_penalty_score !== null &&
    match.home_penalty_score !== undefined &&
    match.away_penalty_score !== null &&
    match.away_penalty_score !== undefined;

  const locationLine = [
    match.venue?.name,
    match.venue?.city || match.tournament?.city,
    match.venue?.state_code || match.tournament?.state_code || match.fallback_state_code,
  ]
    .filter(Boolean)
    .join(' · ');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <style>
    ${BASE_DOCUMENT_STYLES}
    body {
      width: ${width}px;
      height: ${height}px;
      padding: ${isStory ? '110px 72px 120px' : '64px 72px'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: var(--bg);
    }

    .main-stage {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: ${isStory ? '52px' : '34px'};
    }

    .meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
    }

    .competition-title {
      font-size: ${isStory ? '44px' : '38px'};
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.1;
    }

    .competition-stage {
      margin-top: 8px;
      font-size: 22px;
      font-weight: 600;
      color: var(--muted);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .scoreboard-card {
      background: var(--surface);
      border: 1px solid var(--border-strong);
      border-radius: 24px;
      padding: ${isStory ? '64px 48px' : '48px 44px'};
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 28px;
    }

    .team-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 20px;
    }

    .team-crest {
      width: ${isStory ? '156px' : '128px'};
      height: ${isStory ? '156px' : '128px'};
      border-radius: 24px;
      border: 1px solid var(--border-strong);
      background: var(--bg);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: ${isStory ? '44px' : '36px'};
      font-weight: 700;
      color: var(--text);
      overflow: hidden;
    }

    .team-crest img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .team-name {
      font-size: ${isStory ? '34px' : '28px'};
      font-weight: 700;
      line-height: 1.2;
      letter-spacing: -0.02em;
    }

    .score-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
    }

    .score-numbers {
      display: flex;
      align-items: center;
      gap: 18px;
      font-family: var(--font-mono);
      font-size: ${isStory ? '118px' : '96px'};
      font-weight: 700;
      line-height: 1;
      letter-spacing: -0.04em;
    }

    .score-x {
      color: var(--subtle);
      font-size: ${isStory ? '64px' : '52px'};
    }

    .penalties-note {
      font-family: var(--font-mono);
      font-size: 22px;
      color: var(--accent);
      padding: 6px 16px;
      border-radius: 9999px;
      border: 1px solid var(--accent);
    }

    .location-bar {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px 28px;
      border-radius: 16px;
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--muted);
      font-size: 24px;
      text-align: center;
    }
  </style>
</head>
<body>
  <header class="brand-header">
    <div class="brand-lockup">
      ${VF_MONOGRAM_SVG}
      <span>Varzea Futsal</span>
    </div>
    <span class="pill ${statusPill.accent ? 'pill--accent' : ''}">${escapeHtml(statusPill.text)}</span>
  </header>

  <main class="main-stage">
    <div>
      <div class="competition-title">${escapeHtml(tournamentName)}</div>
      <div class="competition-stage mono">${escapeHtml(stageLabel)}</div>
    </div>

    <section class="scoreboard-card">
      <div class="team-col">
        <div class="team-crest">
          ${
            match.home_team?.badge_url
              ? `<img src="${escapeHtml(match.home_team.badge_url)}" alt="${escapeHtml(homeName)}" />`
              : escapeHtml(homeShort.slice(0, 3))
          }
        </div>
        <div class="team-name">${escapeHtml(homeName)}</div>
      </div>

      <div class="score-center">
        <div class="score-numbers">
          <span>${escapeHtml(homeScore)}</span>
          <span class="score-x">×</span>
          <span>${escapeHtml(awayScore)}</span>
        </div>
        ${
          hasPenalties
            ? `<div class="penalties-note">PÊNALTIS ${escapeHtml(match.home_penalty_score)}–${escapeHtml(match.away_penalty_score)}</div>`
            : ''
        }
      </div>

      <div class="team-col">
        <div class="team-crest">
          ${
            match.away_team?.badge_url
              ? `<img src="${escapeHtml(match.away_team.badge_url)}" alt="${escapeHtml(awayName)}" />`
              : escapeHtml(awayShort.slice(0, 3))
          }
        </div>
        <div class="team-name">${escapeHtml(awayName)}</div>
      </div>
    </section>

    ${locationLine ? `<div class="location-bar mono">${escapeHtml(locationLine)}</div>` : ''}
  </main>

  <footer class="footer-bar">
    <span>Placares, torneios e lances da várzea</span>
    <span class="footer-url">${escapeHtml(portalUrl)}</span>
  </footer>
</body>
</html>`;
}
