import { BASE_DOCUMENT_STYLES, VF_MONOGRAM_SVG, escapeHtml } from './styles.js';

function wrapSlide({ slideNum, totalSlides = 4, badgeText, bodyHtml, extraCss = '', portalUrl = 'varzeafutsal.com.br' }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <style>
    ${BASE_DOCUMENT_STYLES}
    body {
      width: 1080px;
      height: 1350px;
      padding: 64px 72px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: var(--bg);
      position: relative;
    }

    .slide-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 32px;
      position: relative;
      z-index: 2;
    }

    .slide-counter {
      font-family: var(--font-mono);
      font-size: 22px;
      color: var(--muted);
      padding: 8px 18px;
      border-radius: 9999px;
      border: 1px solid var(--border-strong);
      background: var(--surface);
    }

    ${extraCss}
  </style>
</head>
<body>
  <header class="brand-header" style="position:relative;z-index:2;">
    <div class="brand-lockup">
      ${VF_MONOGRAM_SVG}
      <span>Varzea Futsal</span>
    </div>
    <div style="display:flex;align-items:center;gap:14px;">
      ${badgeText ? `<span class="pill pill--accent">${escapeHtml(badgeText)}</span>` : ''}
      <span class="slide-counter">0${slideNum}/0${totalSlides}</span>
    </div>
  </header>

  <main class="slide-content">
    ${bodyHtml}
  </main>

  <footer class="footer-bar" style="position:relative;z-index:2;">
    <span>Arraste para o lado →</span>
    <span class="footer-url">${escapeHtml(portalUrl)}</span>
  </footer>
</body>
</html>`;
}

export function renderCarrosselRodadaSlides({
  tournamentTitle = 'Resumo da Rodada',
  subtitle = 'Pará · Norte · Nordeste',
  matches = [],
  highlightMoment = null,
  bgImageDataUri = null,
  portalUrl = 'varzeafutsal.com.br',
} = {}) {
  // Slide 1: High-impact cover
  const slide1 = wrapSlide({
    slideNum: 1,
    badgeText: 'RODADA DA VÁRZEA',
    portalUrl,
    extraCss: `
      .cover-bg {
        position: absolute;
        inset: 0;
        z-index: 0;
        opacity: 0.22;
        object-fit: cover;
        width: 100%;
        height: 100%;
      }
      .cover-kicker {
        font-family: var(--font-mono);
        font-size: 26px;
        color: var(--accent);
        letter-spacing: 0.1em;
        text-transform: uppercase;
      }
      .cover-headline {
        font-size: 92px;
        font-weight: 800;
        line-height: 1.02;
        letter-spacing: -0.04em;
      }
      .cover-sub {
        font-size: 32px;
        color: var(--muted);
        line-height: 1.35;
        max-width: 820px;
      }
      .cover-rule {
        width: 120px;
        height: 6px;
        background: var(--accent);
      }
    `,
    bodyHtml: `
      ${bgImageDataUri ? `<img class="cover-bg" src="${bgImageDataUri}" alt="" />` : ''}
      <div class="cover-rule"></div>
      <div class="cover-kicker">RESUMO OFICIAL</div>
      <h1 class="cover-headline">${escapeHtml(tournamentTitle)}</h1>
      <p class="cover-sub">${escapeHtml(subtitle)}</p>
    `,
  });

  // Slide 2: Scoreboard results list
  const topMatches = (matches || []).slice(0, 5);
  const matchRowsHtml =
    topMatches.length > 0
      ? topMatches
          .map((m) => {
            const hName = m.home_team?.name || 'Mandante';
            const aName = m.away_team?.name || 'Visitante';
            const hScore = m.home_score ?? '–';
            const aScore = m.away_score ?? '–';
            const isLive = m.status === 'live';
            return `
              <div class="result-row">
                <div class="result-team">${escapeHtml(hName)}</div>
                <div class="result-score mono ${isLive ? 'result-score--live' : ''}">
                  ${escapeHtml(hScore)} × ${escapeHtml(aScore)}
                </div>
                <div class="result-team result-team--right">${escapeHtml(aName)}</div>
              </div>
            `;
          })
          .join('')
      : `<div class="result-empty">Placares atualizados em tempo real no portal.</div>`;

  const slide2 = wrapSlide({
    slideNum: 2,
    badgeText: 'PLACARES',
    portalUrl,
    extraCss: `
      .slide-heading {
        font-size: 56px;
        font-weight: 800;
        letter-spacing: -0.03em;
      }
      .results-stack {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .result-row {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 24px;
        padding: 28px 32px;
        background: var(--surface);
        border: 1px solid var(--border-strong);
        border-radius: 18px;
      }
      .result-team {
        font-size: 28px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .result-team--right {
        text-align: right;
      }
      .result-score {
        font-size: 38px;
        font-weight: 700;
        padding: 10px 22px;
        border-radius: 12px;
        background: var(--bg);
        border: 1px solid var(--border-strong);
      }
      .result-score--live {
        background: var(--accent);
        color: var(--accent-ink);
        border-color: var(--accent);
      }
      .result-empty {
        padding: 48px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 18px;
        font-size: 28px;
        color: var(--muted);
        text-align: center;
      }
    `,
    bodyHtml: `
      <h2 class="slide-heading">Resultados da Rodada</h2>
      <div class="results-stack">${matchRowsHtml}</div>
    `,
  });

  // Slide 3: Highlight moment + @author credit
  const momentTitle = highlightMoment?.title || 'Lance destaque da rodada na várzea';
  const momentContext =
    highlightMoment?.context ||
    highlightMoment?.tournament?.name ||
    'Assista ao vídeo completo no portal Varzea Futsal.';
  const authorHandle = highlightMoment?.creator?.handle
    ? `@${String(highlightMoment.creator.handle).replace(/^@+/, '')}`
    : highlightMoment?.creator?.name || highlightMoment?.creator_name || '@varzeafutsal';
  const thumbUrl = highlightMoment?.thumbnail_url || null;

  const slide3 = wrapSlide({
    slideNum: 3,
    badgeText: 'LANCE DESTAQUE',
    portalUrl,
    extraCss: `
      .moment-frame {
        width: 100%;
        height: 520px;
        border-radius: 22px;
        border: 1px solid var(--border-strong);
        background: var(--surface);
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .moment-frame img {
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .moment-placeholder {
        font-family: var(--font-mono);
        font-size: 28px;
        color: var(--muted);
      }
      .moment-headline {
        font-size: 52px;
        font-weight: 800;
        line-height: 1.1;
        letter-spacing: -0.03em;
      }
      .moment-sub {
        font-size: 26px;
        color: var(--muted);
        line-height: 1.35;
      }
      .author-credit {
        display: inline-flex;
        align-items: center;
        gap: 12px;
        align-self: flex-start;
        padding: 14px 24px;
        border-radius: 14px;
        background: var(--surface);
        border: 1px solid var(--accent);
        color: var(--accent);
        font-family: var(--font-mono);
        font-size: 26px;
        font-weight: 700;
      }
    `,
    bodyHtml: `
      <div class="moment-frame">
        ${
          thumbUrl
            ? `<img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(momentTitle)}" />`
            : `<span class="moment-placeholder">VÍDEO 9:16 NO PORTAL</span>`
        }
      </div>
      <h2 class="moment-headline">${escapeHtml(momentTitle)}</h2>
      <p class="moment-sub">${escapeHtml(momentContext)}</p>
      <div class="author-credit">🎥 Crédito: ${escapeHtml(authorHandle)}</div>
    `,
  });

  // Slide 4: Final CTA slide
  const slide4 = wrapSlide({
    slideNum: 4,
    badgeText: 'PARTICIPE',
    portalUrl,
    extraCss: `
      .cta-card {
        padding: 64px 56px;
        border-radius: 28px;
        background: var(--surface);
        border: 1px solid var(--border-strong);
        display: flex;
        flex-direction: column;
        gap: 32px;
      }
      .cta-title {
        font-size: 68px;
        font-weight: 800;
        line-height: 1.05;
        letter-spacing: -0.035em;
      }
      .cta-copy {
        font-size: 30px;
        color: var(--muted);
        line-height: 1.4;
      }
      .cta-button {
        display: inline-flex;
        align-self: flex-start;
        padding: 24px 40px;
        border-radius: 16px;
        background: var(--accent);
        color: var(--accent-ink);
        font-family: var(--font-mono);
        font-size: 30px;
        font-weight: 700;
      }
    `,
    bodyHtml: `
      <div class="cta-card">
        <h2 class="cta-title">Tem um lance ou placar da várzea?</h2>
        <p class="cta-copy">
          Mande seu vídeo, resultado ou campeonato para nossa curadoria e confira a tabela completa da rodada no site.
        </p>
        <div class="cta-button">${escapeHtml(portalUrl)}/submit</div>
      </div>
    `,
  });

  return [
    { filename: 'slide-01-capa.png', html: slide1 },
    { filename: 'slide-02-placares.png', html: slide2 },
    { filename: 'slide-03-destaque.png', html: slide3 },
    { filename: 'slide-04-cta.png', html: slide4 },
  ];
}
