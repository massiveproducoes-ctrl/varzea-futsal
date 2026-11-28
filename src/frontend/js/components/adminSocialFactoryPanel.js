import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatDateTime,
  getCategoryLabel,
  getInitials,
  getMatchStageLabel,
} from '../utils/formatters.js';
import { showToast } from './toast.js';

async function copyTextWithToast(text, successMsg = 'Copiado!') {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(successMsg, 'success', 2500);
      return;
    }
  } catch {
    // Fallback below
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg, 'success', 2500);
  } catch {
    showToast('Não foi possível copiar automaticamente.', 'error');
  } finally {
    ta.remove();
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawVfMonogramOnCanvas(ctx, x, y, targetHeight) {
  const scale = targetHeight / 619.32;
  const polys = [
    {
      fill: '#FFFFFF',
      pts: [280.01, 503.14, 0, 61.46, 93.85, 61.16, 116.36, 96.86, 277.13, 350.14, 476.12, 0, 780.44, 0.25, 690.82, 25.24, 551.71, 25.22, 433.7, 232.86],
    },
    {
      fill: '#FFFFFF',
      pts: [694.1, 247.5, 646.14, 331.7, 515.79, 331.65, 353.41, 619.32, 303.16, 539.55, 573.14, 61.32, 808.91, 61.34, 760.72, 145.37, 621.13, 145.36, 563.13, 247.38],
    },
    {
      fill: '#BFFC01',
      pts: [437.24, 574.52, 550, 374.9, 667.53, 374.84, 706.99, 306.75, 707.45, 393.52],
    },
    {
      fill: '#BFFC01',
      pts: [274.83, 271.69, 184.48, 129.07, 389.34, 71.53],
    },
    {
      fill: '#BFFC01',
      pts: [230.05, 493.38, 80.53, 393.49, 80.67, 258.4],
    },
  ];

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  for (const poly of polys) {
    ctx.beginPath();
    ctx.moveTo(poly.pts[0], poly.pts[1]);
    for (let i = 2; i < poly.pts.length; i += 2) {
      ctx.lineTo(poly.pts[i], poly.pts[i + 1]);
    }
    ctx.closePath();
    ctx.fillStyle = poly.fill;
    ctx.fill();
  }
  ctx.restore();
}

function drawWrappedCenterText(ctx, text, cx, y, maxWidth, lineHeight, maxLines = 2) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);

  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, y + idx * lineHeight);
  });
}

function formatCanvasMatchStatus(match) {
  if (match.status === 'live') return 'AO VIVO';
  if (match.status === 'finished') return 'FIM DE JOGO';
  if (match.status === 'postponed') return 'ADIADO';
  if (match.status === 'cancelled') return 'CANCELADO';
  if (match.kickoff_at) {
    const d = new Date(match.kickoff_at);
    if (!Number.isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      return `${dd}/${mm} • ${hh}H${min === '00' ? '' : min}`;
    }
  }
  return 'AGENDA';
}

export function downloadScoreboardCardPng(match, { format = 'feed' } = {}) {
  const isStory = format === 'story';
  const W = 1080;
  const H = isStory ? 1920 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    showToast('Navegador sem suporte a Canvas 2D.', 'error');
    return;
  }

  // Flat dark background (#09090B)
  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, W, H);

  const padX = 72;
  const topY = isStory ? 120 : 68;
  const bottomY = isStory ? H - 120 : H - 68;

  // Brand Header
  drawVfMonogramOnCanvas(ctx, padX, topY, 44);
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 32px Geist, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Varzea Futsal', padX + 74, topY + 22);

  // Status Pill (#BDFF06)
  const statusText = formatCanvasMatchStatus(match);
  ctx.font = '700 22px "Geist Mono", monospace';
  const pillW = Math.max(180, ctx.measureText(statusText).width + 48);
  const pillH = 48;
  const pillX = W - padX - pillW;
  const pillY = topY - 2;
  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 24);
  ctx.fillStyle = '#BDFF06';
  ctx.fill();
  ctx.fillStyle = '#09090B';
  ctx.textAlign = 'center';
  ctx.fillText(statusText, pillX + pillW / 2, pillY + pillH / 2 + 1);

  // Header divider
  ctx.strokeStyle = '#242429';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, topY + 72);
  ctx.lineTo(W - padX, topY + 72);
  ctx.stroke();

  // Competition Title & Stage
  const centerBlockTop = isStory ? 520 : 210;
  const tournamentName = match.tournament?.name || 'Desafio da Várzea';
  const stageLabel = getMatchStageLabel(match.stage).toUpperCase();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '800 42px Geist, system-ui, sans-serif';
  ctx.fillText(tournamentName.slice(0, 38), padX, centerBlockTop);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 22px "Geist Mono", monospace';
  ctx.fillText(stageLabel, padX, centerBlockTop + 44);

  // Main Scoreboard Card (#121215 + 1px #34343C)
  const cardY = centerBlockTop + 88;
  const cardH = isStory ? 460 : 370;
  drawRoundedRect(ctx, padX, cardY, W - padX * 2, cardH, 24);
  ctx.fillStyle = '#121215';
  ctx.fill();
  ctx.strokeStyle = '#34343C';
  ctx.lineWidth = 2;
  ctx.stroke();

  const homeName = match.home_team?.name || 'Mandante';
  const awayName = match.away_team?.name || 'Visitante';
  const homeShort = (match.home_team?.short_name || getInitials(homeName)).slice(0, 3);
  const awayShort = (match.away_team?.short_name || getInitials(awayName)).slice(0, 3);
  const homeScore = match.home_score ?? '–';
  const awayScore = match.away_score ?? '–';

  const leftCx = padX + 190;
  const rightCx = W - padX - 190;
  const badgeSize = 128;
  const badgeY = cardY + (isStory ? 96 : 64);

  // Team crest boxes
  for (const [cx, shortText, fullName] of [
    [leftCx, homeShort, homeName],
    [rightCx, awayShort, awayName],
  ]) {
    drawRoundedRect(ctx, cx - badgeSize / 2, badgeY, badgeSize, badgeSize, 22);
    ctx.fillStyle = '#09090B';
    ctx.fill();
    ctx.strokeStyle = '#34343C';
    ctx.stroke();

    ctx.fillStyle = '#F4F4F5';
    ctx.font = '700 38px "Geist Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(shortText, cx, badgeY + badgeSize / 2 + 2);

    ctx.font = '700 28px Geist, system-ui, sans-serif';
    drawWrappedCenterText(ctx, fullName, cx, badgeY + badgeSize + 44, 280, 36, 2);
  }

  // Score in center
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F4F4F5';
  ctx.font = '700 104px "Geist Mono", monospace';
  ctx.fillText(`${homeScore} × ${awayScore}`, W / 2, badgeY + badgeSize / 2 + 10);

  const hasPenalties =
    match.home_penalty_score !== null &&
    match.home_penalty_score !== undefined &&
    match.away_penalty_score !== null &&
    match.away_penalty_score !== undefined;

  if (hasPenalties) {
    ctx.fillStyle = '#BDFF06';
    ctx.font = '700 22px "Geist Mono", monospace';
    ctx.fillText(
      `PÊNALTIS ${match.home_penalty_score}–${match.away_penalty_score}`,
      W / 2,
      badgeY + badgeSize + 44,
    );
  }

  // Location / Kickoff Bar
  const infoLine = [
    match.venue?.name,
    match.venue?.city || match.tournament?.city,
    match.venue?.state_code || match.tournament?.state_code || match.fallback_state_code,
  ]
    .filter(Boolean)
    .join(' · ');

  if (infoLine) {
    const locY = cardY + cardH + 28;
    drawRoundedRect(ctx, padX, locY, W - padX * 2, 68, 16);
    ctx.fillStyle = '#121215';
    ctx.fill();
    ctx.strokeStyle = '#242429';
    ctx.stroke();
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '500 24px "Geist Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(infoLine.slice(0, 62), W / 2, locY + 36);
  }

  // Footer
  ctx.strokeStyle = '#242429';
  ctx.beginPath();
  ctx.moveTo(padX, bottomY - 56);
  ctx.lineTo(W - padX, bottomY - 56);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '500 24px Geist, system-ui, sans-serif';
  ctx.fillText('Placares, torneios e lances da várzea', padX, bottomY - 12);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#BDFF06';
  ctx.font = '700 26px "Geist Mono", monospace';
  ctx.fillText('varzeafutsal.com.br', W - padX, bottomY - 12);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeSlug = `${homeShort}-x-${awayShort}-${format}`.toLowerCase().replace(/[^a-z0-9-]/g, '');
  link.download = `varzea-placar-${safeSlug}.png`;
  link.href = dataUrl;
  link.click();
  showToast(`Card ${isStory ? 'Story (1080×1920)' : 'Feed (1080×1080)'} baixado!`, 'success');
}

export async function openMomentRepostKitModal(moment) {
  const root = document.getElementById('modal-root');
  if (!root || !moment?.id) return;

  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    clearNode(root);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKeyDown);

  const renderKit = (kitData, loading = false) => {
    const captionValue = kitData?.social_caption || moment.social_caption || '';
    const reelCmd =
      kitData?.cli_commands?.render_reel ||
      `node content-factory/render-reel.js --moment-id=${moment.id}`;
    const carouselCmd =
      kitData?.cli_commands?.render_carousel ||
      `node content-factory/render-cards.js --moment-id=${moment.id}`;
    const originalUrl = safeUrl(kitData?.external_url || moment.external_url);

    const captionTextarea = el('textarea', {
      className: 'textarea',
      style: 'min-height:190px;line-height:1.45;',
      text: captionValue,
    });
    captionTextarea.value = captionValue;

    const sheet = el('div', { className: 'admin-modal__sheet', role: 'dialog', 'aria-modal': 'true' }, [
      el('div', { className: 'admin-modal__header' }, [
        el('div', {}, [
          el('span', { className: 'badge badge--live', text: 'KIT DE REPOST · INSTAGRAM' }),
          el('h3', { style: 'margin-top:0.35rem;', text: moment.title }),
        ]),
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: '✕',
          'aria-label': 'Fechar',
          onClick: close,
        }),
      ]),
      el('div', { className: 'admin-modal__body form-stack' }, [
        loading
          ? el('div', { className: 'skeleton', style: 'min-height:180px;' })
          : el('div', { className: 'form-stack', style: 'gap:0.85rem;' }, [
              el('label', { className: 'field' }, [
                el('span', { className: 'field__label', text: 'Legenda pronta para Instagram (tom várzea paraense)' }),
                captionTextarea,
              ]),
              el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, [
                el('button', {
                  type: 'button',
                  className: 'btn btn--primary btn--sm',
                  text: 'Copiar legenda',
                  onClick: () => copyTextWithToast(captionTextarea.value, 'Legenda copiada!'),
                }),
                el('button', {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  text: 'Regerar legenda',
                  onClick: async () => {
                    renderKit(kitData, true);
                    try {
                      const res = await api.post(
                        `/admin/moments/${moment.id}/repost-kit`,
                        { forceRegenerate: true },
                        { auth: true },
                      );
                      moment.social_caption = res.data?.social_caption;
                      showToast('Legenda regerada e salva!', 'success');
                      renderKit(res.data, false);
                    } catch (err) {
                      showToast(err.message || 'Erro ao regerar legenda.', 'error');
                      renderKit(kitData, false);
                    }
                  },
                }),
                originalUrl
                  ? el('a', {
                      href: originalUrl,
                      target: '_blank',
                      rel: 'noopener noreferrer',
                      className: 'btn btn--secondary btn--sm',
                      text: 'Abrir vídeo original ↗',
                    })
                  : null,
              ]),
              el('div', { className: 'card form-stack', style: 'padding:0.85rem;background-color:#09090B;gap:0.6rem;' }, [
                el('span', { className: 'field__label', text: 'Comandos locais (content-factory/)' }),
                el('div', { className: 'social-kit-cmd' }, [
                  el('code', { className: 'mono text-xs truncate', text: reelCmd }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    text: 'Copiar Reel',
                    onClick: () => copyTextWithToast(reelCmd, 'Comando de Reel copiado!'),
                  }),
                ]),
                el('div', { className: 'social-kit-cmd' }, [
                  el('code', { className: 'mono text-xs truncate', text: carouselCmd }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    text: 'Copiar Carrossel',
                    onClick: () => copyTextWithToast(carouselCmd, 'Comando de Carrossel copiado!'),
                  }),
                ]),
              ]),
            ]),
      ]),
    ]);

    const backdrop = el(
      'div',
      {
        className: 'modal-backdrop',
        onClick: (e) => {
          if (e.target === backdrop) close();
        },
      },
      [sheet],
    );
    clearNode(root);
    root.appendChild(backdrop);
  };

  renderKit(null, true);
  try {
    const res = await api.post(
      `/admin/moments/${moment.id}/repost-kit`,
      { forceRegenerate: !moment.social_caption },
      { auth: true },
    );
    moment.social_caption = res.data?.social_caption;
    renderKit(res.data, false);
  } catch (err) {
    showToast(err.message || 'Erro ao carregar Kit Social.', 'error');
    renderKit(null, false);
  }
}

export async function mountAdminSocialFactoryPanel(container) {
  clearNode(container);
  container.appendChild(el('div', { className: 'skeleton', style: 'min-height:200px;' }));

  try {
    const [momentsRes, matchesRes] = await Promise.all([
      api.get('/admin/moments', { auth: true, query: { limit: 50 } }),
      api.get('/admin/matches', { auth: true, query: { limit: 30 } }),
    ]);

    const moments = momentsRes.data || [];
    const matches = matchesRes.data || [];

    clearNode(container);

    const introCard = el('div', { className: 'card', style: 'padding:1rem 1.25rem;margin-bottom:1.25rem;' }, [
      el('strong', { text: 'Fábrica Social · Kit de Repost & Cards Instantâneos' }),
      el('p', {
        className: 'text-xs text-muted',
        style: 'margin-top:0.25rem;',
        text: 'Copie legendas prontas, comandos locais do Remotion/Playwright ou baixe cards de placar PNG direto no celular sem sair do navegador.',
      }),
    ]);

    // Section 1: Published Moments -> Repost Kit
    const momentsSection = el('section', { className: 'section' }, [
      el('div', { className: 'section-header' }, [
        el('h2', { className: 'section-title', text: 'Lances & Reels (Legenda + Comando Remotion)' }),
        el('span', { className: 'mono text-xs text-muted', text: `${moments.length} lance(s)` }),
      ]),
      moments.length > 0
        ? el(
            'div',
            { className: 'form-stack', style: 'gap:0.75rem;' },
            moments.map((mom) =>
              el('div', { className: 'card social-factory-card' }, [
                el('div', { style: 'min-width:0;flex:1;' }, [
                  el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;' }, [
                    el('span', { className: 'badge', text: getCategoryLabel(mom.category) }),
                    mom.social_caption
                      ? el('span', { className: 'badge badge--success', text: 'Legenda pronta' })
                      : el('span', { className: 'badge badge--warning', text: 'Gerar legenda' }),
                  ]),
                  el('strong', { text: mom.title }),
                  el('div', {
                    className: 'mono text-xs text-subtle truncate',
                    style: 'margin-top:0.2rem;',
                    text: `node content-factory/render-reel.js --moment-id=${mom.id}`,
                  }),
                ]),
                el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' }, [
                  el('button', {
                    type: 'button',
                    className: 'btn btn--primary btn--sm',
                    text: 'Gerar Kit Social',
                    onClick: () => openMomentRepostKitModal(mom),
                  }),
                  mom.social_caption
                    ? el('button', {
                        type: 'button',
                        className: 'btn btn--secondary btn--sm',
                        text: 'Copiar legenda',
                        onClick: () => copyTextWithToast(mom.social_caption, 'Legenda copiada!'),
                      })
                    : null,
                  el('button', {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    text: 'Copiar CLI Reel',
                    onClick: () =>
                      copyTextWithToast(
                        `node content-factory/render-reel.js --moment-id=${mom.id}`,
                        'Comando copiado!',
                      ),
                  }),
                ]),
              ]),
            ),
          )
        : el('div', { className: 'card empty-state' }, [
            el('strong', { text: 'Nenhum lance publicado ainda' }),
          ]),
    ]);

    // Section 2: Matches -> Instant Browser Canvas PNG Export + Playwright CLI
    const matchesSection = el('section', { className: 'section' }, [
      el('div', { className: 'section-header' }, [
        el('h2', { className: 'section-title', text: 'Cards de Placar (PNG direto no navegador)' }),
        el('span', { className: 'mono text-xs text-muted', text: `${matches.length} jogo(s)` }),
      ]),
      matches.length > 0
        ? el(
            'div',
            { className: 'form-stack', style: 'gap:0.75rem;' },
            matches.map((m) => {
              const cliCmd = `node content-factory/render-cards.js --match-id=${m.id}`;
              return el('div', { className: 'card social-factory-card' }, [
                el('div', { style: 'min-width:0;flex:1;' }, [
                  el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.25rem;' }, [
                    m.status === 'live'
                      ? el('span', { className: 'badge badge--live', text: 'AO VIVO' })
                      : el('span', { className: 'badge', text: formatCanvasMatchStatus(m) }),
                    el('span', { className: 'badge', text: getMatchStageLabel(m.stage) }),
                  ]),
                  el('strong', {
                    text: `${m.home_team?.name || 'Mandante'} ${m.home_score ?? '–'} × ${m.away_score ?? '–'} ${m.away_team?.name || 'Visitante'}`,
                  }),
                  el('div', {
                    className: 'mono text-xs text-muted',
                    style: 'margin-top:0.2rem;',
                    text: `${m.tournament?.name || 'Desafio da Várzea'} · ${formatDateTime(m.kickoff_at)}`,
                  }),
                ]),
                el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' }, [
                  el('button', {
                    type: 'button',
                    className: 'btn btn--primary btn--sm',
                    text: 'Baixar Feed (1:1)',
                    onClick: () => downloadScoreboardCardPng(m, { format: 'feed' }),
                  }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    text: 'Baixar Story (9:16)',
                    onClick: () => downloadScoreboardCardPng(m, { format: 'story' }),
                  }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    text: 'Copiar CLI',
                    onClick: () => copyTextWithToast(cliCmd, 'Comando CLI copiado!'),
                  }),
                ]),
              ]);
            }),
          )
        : el('div', { className: 'card empty-state' }, [
            el('strong', { text: 'Nenhum jogo cadastrado ainda' }),
          ]),
    ]);

    container.appendChild(introCard);
    container.appendChild(momentsSection);
    container.appendChild(matchesSection);
  } catch (error) {
    clearNode(container);
    showToast(error.message || 'Erro ao carregar Fábrica Social.', 'error');
  }
}
