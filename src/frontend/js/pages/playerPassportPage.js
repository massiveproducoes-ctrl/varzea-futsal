import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatDateShort,
  getInitials,
  getPositionLabel,
  getTrophyLabel,
} from '../utils/formatters.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

function createTrophyStat(label, count, highlightChampion = false) {
  return el('div', { className: 'card stat-box' }, [
    el('div', {}, [
      el('span', {
        className: `badge ${highlightChampion && count > 0 ? 'badge--champion' : ''}`.trim(),
        text: label,
      }),
    ]),
    el('span', { className: 'stat-box__value', text: String(count || 0) }),
  ]);
}

function createTrophyRow(item) {
  const isChampion = item.trophy_type === 'champion';
  return el(
    'a',
    {
      href: `/tournaments/${item.tournament_slug}`,
      className: 'card card--interactive',
      dataset: { link: 'true' },
      style:
        'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;',
    },
    [
      el('div', { style: 'display:flex;flex-direction:column;gap:0.3rem;min-width:0;' }, [
        el('div', { style: 'display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;' }, [
          el('span', {
            className: `badge ${isChampion ? 'badge--champion' : ''}`.trim(),
            text: getTrophyLabel(item.trophy_type),
          }),
          item.team_name
            ? el('span', { className: 'text-xs text-muted', text: `por ${item.team_name}` })
            : null,
        ]),
        el('span', {
          className: 'truncate',
          style: 'font-weight:600;font-size:0.95rem;',
          text: `${item.tournament_name} (${item.tournament_edition})`,
        }),
      ]),
      el('span', {
        className: 'mono text-xs text-subtle',
        text: item.end_date ? formatDateShort(item.end_date) : 'Encerrado',
      }),
    ],
  );
}

export async function renderPlayerPassportPage({ container, params }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  pageWrap.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:140px;' }),
      el('div', { className: 'skeleton', style: 'min-height:180px;' }),
    ]),
  );

  try {
    const { data: player } = await api.get(
      `/players/${encodeURIComponent(params.slug)}`,
    );
    clearNode(pageWrap);

    document.title = `${player.nickname} · Passaporte da Várzea · ${PORTAL_NAME}`;

    const avatarSrc = safeUrl(player.avatar_url);
    const socialHref = safeUrl(player.social_url);

    // 1. Passport Header
    pageWrap.appendChild(
      el('div', { style: 'margin-bottom:0.75rem;' }, [
        el('a', {
          href: '/radar?tab=players',
          className: 'section-link',
          dataset: { link: 'true' },
          text: '← Radar · Jogadores',
        }),
      ]),
    );

    pageWrap.appendChild(
      el('section', { className: 'card passport-header' }, [
        el('div', { style: 'display:flex;align-items:center;gap:1rem;' }, [
          avatarSrc
            ? el('img', {
                src: avatarSrc,
                alt: player.nickname,
                className: 'avatar avatar--lg',
                loading: 'lazy',
              })
            : el('span', {
                className: 'avatar avatar--lg',
                text: getInitials(player.nickname),
              }),
          el('div', { style: 'display:flex;flex-direction:column;gap:0.25rem;' }, [
            el('span', { className: 'text-xs text-subtle', text: 'PASSAPORTE DA VÁRZEA' }),
            el('h1', { style: 'font-size:1.5rem;font-weight:700;', text: player.nickname }),
            player.full_name
              ? el('span', { className: 'text-sm text-muted', text: player.full_name })
              : null,
            el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.25rem;' }, [
              el('span', { className: 'badge', text: getPositionLabel(player.position) }),
              el('span', {
                className: 'badge mono',
                text: `${player.city}/${player.state_code}`,
              }),
              player.current_team?.name
                ? el('span', { className: 'badge', text: player.current_team.name })
                : null,
            ]),
          ]),
        ]),
        socialHref
          ? el('a', {
              href: socialHref,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn--secondary btn--sm',
              text: 'Perfil social',
            })
          : null,
      ]),
    );

    // 2. Automatic Trophy Cabinet (RN03, CA06)
    const summary = player.trophy_cabinet?.summary || {
      champion: 0,
      runner_up: 0,
      top_scorer: 0,
      mvp: 0,
      total: 0,
    };
    const trophies = player.trophy_cabinet?.items || [];

    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Estante de Troféus' }),
          el('span', {
            className: 'mono text-xs text-muted',
            text: `${summary.total} conquistas oficiais`,
          }),
        ]),
        el('div', { className: 'trophy-counters' }, [
          createTrophyStat('Campeão', summary.champion, true),
          createTrophyStat('Vice-campeão', summary.runner_up, false),
          createTrophyStat('Artilheiro', summary.top_scorer, false),
          createTrophyStat('MVP', summary.mvp, false),
        ]),
        trophies.length > 0
          ? el(
              'div',
              { className: 'form-stack', style: 'gap:0.65rem;' },
              trophies.map((item) => createTrophyRow(item)),
            )
          : el('div', { className: 'card empty-state' }, [
              el('p', {
                className: 'text-sm text-muted',
                text: 'A Estante de Troféus é calculada automaticamente a partir de torneios oficiais encerrados.',
              }),
            ]),
      ]),
    );

    // 3. Player 9:16 Clips Gallery (RF07, RF09)
    const moments = player.moments || [];
    pageWrap.appendChild(
      el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Clipes 9:16' }),
          el('a', {
            href: '/submit',
            className: 'section-link',
            dataset: { link: 'true' },
            text: '+ Enviar clipe',
          }),
        ]),
        moments.length > 0
          ? el(
              'div',
              { className: 'moments-grid' },
              moments.map((mom) =>
                createMomentCard(mom, { onSelect: (selected) => openMomentModal(selected) }),
              ),
            )
          : createEmptyState({
              title: 'Nenhum clipe vinculado ainda',
              description: `Tem um gol, drible ou defesa do ${player.nickname}? Envie o link 9:16 com prova!`,
              ctaLabel: 'Enviar clipe com prova',
              ctaHref: '/submit',
            }),
      ]),
    );
  } catch (error) {
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar perfil do jogador.', 'error');
    pageWrap.appendChild(
      createEmptyState({
        title: error.status === 404 ? 'Jogador não encontrado' : 'Erro ao carregar Passaporte',
        description: error.message || 'Não foi possível localizar este jogador.',
        ctaLabel: 'Ir para o Radar da Cena',
        ctaHref: '/radar?tab=players',
      }),
    );
  }
}
