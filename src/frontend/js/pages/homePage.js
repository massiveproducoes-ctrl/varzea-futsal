import { MOMENT_CATEGORY_OPTIONS } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { getCreatorRoleLabel, getInitials } from '../utils/formatters.js';
import { createRegionFilter } from '../components/regionFilter.js';
import { createMatchCard } from '../components/matchCard.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

function createCreatorPill(creator) {
  const avatarSrc = safeUrl(creator.avatar_url);
  const avatarEl = avatarSrc
    ? el('img', {
        src: avatarSrc,
        alt: creator.name,
        className: 'avatar',
        loading: 'lazy',
      })
    : el('span', { className: 'avatar', text: getInitials(creator.name) });

  return el(
    'a',
    {
      href: `/creators/${creator.slug}`,
      className: 'card card--interactive creator-pill',
      dataset: { link: 'true' },
    },
    [
      avatarEl,
      el('span', { className: 'text-xs truncate', style: 'width:100%;font-weight:600;', text: creator.name }),
      el('div', { style: 'display:flex;align-items:center;gap:0.3rem;' }, [
        el('span', { className: 'text-xs text-subtle', text: getCreatorRoleLabel(creator.role) }),
        creator.state_code
          ? el('span', { className: 'mono text-xs text-muted', text: creator.state_code })
          : null,
      ]),
    ],
  );
}

function createCategoryChips({ activeCategory, onChange }) {
  const row = el('div', {
    className: 'chip-row',
    role: 'group',
    'aria-label': 'Filtro de categoria de vídeos',
  });

  for (const opt of MOMENT_CATEGORY_OPTIONS) {
    const isActive = opt.value === activeCategory;
    row.appendChild(
      el('button', {
        type: 'button',
        className: `chip ${isActive ? 'chip--active' : ''}`.trim(),
        'aria-pressed': String(isActive),
        text: opt.label,
        onClick: () => onChange(opt.value),
      }),
    );
  }
  return row;
}

function renderSkeletons(wrapper) {
  clearNode(wrapper);
  wrapper.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:110px;' }),
      el('div', { className: 'skeleton', style: 'min-height:150px;' }),
      el('div', { className: 'moments-grid' }, [
        el('div', { className: 'skeleton', style: 'aspect-ratio:9/16;' }),
        el('div', { className: 'skeleton', style: 'aspect-ratio:9/16;' }),
      ]),
    ]),
  );
}

export async function renderHomePage({ container, searchParams }) {
  const state = {
    region: (searchParams?.get('region') || 'ALL').toUpperCase(),
    momentCategory: (searchParams?.get('momentCategory') || 'all').toLowerCase(),
  };

  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  function syncQueryString() {
    const nextParams = new URLSearchParams();
    if (state.region && state.region !== 'ALL') nextParams.set('region', state.region);
    if (state.momentCategory && state.momentCategory !== 'all') {
      nextParams.set('momentCategory', state.momentCategory);
    }
    const qs = nextParams.toString();
    window.history.replaceState({}, '', qs ? `/?${qs}` : '/');
  }

  async function loadAndRender() {
    renderSkeletons(pageWrap);

    try {
      const { data } = await api.get('/home', {
        query: {
          region: state.region,
          momentCategory: state.momentCategory,
        },
      });

      clearNode(pageWrap);

      const creators = data?.creators || [];
      const matches = data?.matches || [];
      const moments = data?.moments || [];

      // 1. Creators & Independent Channels Strip (RF01)
      const creatorsSection = el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Criadores e Canais' }),
          el('a', {
            href: '/radar?tab=creators',
            className: 'section-link',
            dataset: { link: 'true' },
            text: 'Ver todos',
          }),
        ]),
        creators.length > 0
          ? el(
              'div',
              { className: 'h-scroll' },
              creators.map((creator) => createCreatorPill(creator)),
            )
          : createEmptyState({
              title: 'Nenhum canal cadastrado ainda',
              description: 'Indique canais de transmissão, narradores e páginas independentes da sua região.',
              ctaLabel: 'Enviar canal com prova',
              ctaHref: '/submit',
            }),
      ]);

      // 2. Matches & Finals Strip with Territorial Filter (RF02, RN05)
      const matchesSection = el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Jogos e Finais' }),
          el('a', {
            href: '/tournaments',
            className: 'section-link',
            dataset: { link: 'true' },
            text: 'Torneios',
          }),
        ]),
        createRegionFilter({
          activeRegion: state.region,
          onChange: (nextRegion) => {
            if (nextRegion === state.region) return;
            state.region = nextRegion;
            syncQueryString();
            loadAndRender();
          },
        }),
        matches.length > 0
          ? el(
              'div',
              { className: 'h-scroll' },
              matches.map((match) => createMatchCard(match)),
            )
          : createEmptyState({
              title: 'Nenhum jogo encontrado nesta região',
              description: 'Envie resultados de torneios ou desafios avulsos com link ou print de prova.',
              ctaLabel: 'Enviar resultado',
              ctaHref: '/submit',
            }),
      ]);

      // 3. Priority Vertical 9:16 Videos Showcase (RF03, RF09)
      const momentsSection = el('section', { className: 'section' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Vídeos 9:16' }),
          el('a', {
            href: '/submit',
            className: 'btn btn--primary btn--sm',
            dataset: { link: 'true' },
            text: 'Enviar lance',
          }),
        ]),
        createCategoryChips({
          activeCategory: state.momentCategory,
          onChange: (nextCategory) => {
            if (nextCategory === state.momentCategory) return;
            state.momentCategory = nextCategory;
            syncQueryString();
            loadAndRender();
          },
        }),
        moments.length > 0
          ? el(
              'div',
              { className: 'moments-grid' },
              moments.map((moment) =>
                createMomentCard(moment, {
                  onSelect: (selected) => openMomentModal(selected),
                }),
              ),
            )
          : createEmptyState({
              title:
                state.region === 'ALL' && state.momentCategory === 'all'
                  ? 'Nenhum lance publicado ainda'
                  : 'Nenhum vídeo encontrado para este filtro',
              description:
                state.region === 'ALL' && state.momentCategory === 'all'
                  ? 'Envie o link de um lance da várzea com prova para estrear a vitrine!'
                  : 'Ainda não temos vídeos 9:16 nessa combinação de região e categoria. Envie o link de um lance!',
              ctaLabel: 'Enviar vídeo com prova',
              ctaHref: '/submit',
            }),
      ]);

      pageWrap.appendChild(creatorsSection);
      pageWrap.appendChild(matchesSection);
      pageWrap.appendChild(momentsSection);
    } catch (error) {
      clearNode(pageWrap);
      showToast(error.message || 'Erro ao carregar a página inicial.', 'error');
      pageWrap.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('h3', { text: 'Não foi possível carregar o feed' }),
          el('p', {
            className: 'text-sm text-muted',
            text: error.message || 'Tente novamente em instantes.',
          }),
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Tentar novamente',
            onClick: loadAndRender,
          }),
        ]),
      );
    }
  }

  await loadAndRender();
}
