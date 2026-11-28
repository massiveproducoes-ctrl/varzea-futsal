import {
  BENTO_PROMO_CARD,
  HOME_BREAK_BANNER,
  MOMENT_CATEGORY_OPTIONS,
} from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { getCreatorRoleLabel, getInitials } from '../utils/formatters.js';
import { createRegionFilter } from '../components/regionFilter.js';
import { createMatchCard } from '../components/matchCard.js';
import { createMomentCard, createPromoBentoCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

function createCreatorSpotlightCard(creator) {
  const avatarSrc = safeUrl(creator.avatar_url);
  const logoEl = avatarSrc
    ? el('img', {
        src: avatarSrc,
        alt: creator.name,
        className: 'creator-spotlight__logo',
        loading: 'lazy',
      })
    : el('span', {
        className: 'creator-spotlight__logo creator-spotlight__logo--fallback',
        text: getInitials(creator.name),
      });

  return el(
    'a',
    {
      href: `/creators/${creator.slug}`,
      className: 'card card--interactive creator-spotlight',
      dataset: { link: 'true' },
    },
    [
      logoEl,
      el('div', { className: 'creator-spotlight__info' }, [
        el('strong', { className: 'text-sm truncate', text: creator.name }),
        el('span', {
          className: 'text-xs text-muted truncate',
          text: [
            getCreatorRoleLabel(creator.role),
            creator.city && creator.state_code
              ? `${creator.city}/${creator.state_code}`
              : creator.state_code,
          ]
            .filter(Boolean)
            .join(' · '),
        }),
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

function createBreakBanner(bannerConfig) {
  if (!bannerConfig?.enabled) return null;

  const targetHref = bannerConfig.href || '/submit';
  const isExternal = targetHref.startsWith('http://') || targetHref.startsWith('https://');
  const bannerImgSrc = safeUrl(bannerConfig.imageUrl);

  const linkAttrs = {
    href: targetHref,
    className: 'btn btn--primary btn--sm',
    text: bannerConfig.ctaLabel || 'Saiba mais',
  };
  if (isExternal) {
    linkAttrs.target = '_blank';
    linkAttrs.rel = 'noopener noreferrer';
  } else {
    linkAttrs.dataset = { link: 'true' };
  }

  return el('section', { className: 'home-break-banner', 'aria-label': 'Destaque parceiro' }, [
    bannerImgSrc
      ? el(
          'a',
          {
            href: targetHref,
            target: isExternal ? '_blank' : undefined,
            rel: isExternal ? 'noopener noreferrer' : undefined,
            dataset: isExternal ? undefined : { link: 'true' },
            className: 'card card--interactive home-break-banner__img-wrap',
          },
          [
            el('img', {
              src: bannerImgSrc,
              alt: bannerConfig.title || 'Banner parceiro',
              className: 'home-break-banner__img',
              loading: 'lazy',
            }),
          ],
        )
      : el('div', { className: 'card home-break-banner__card' }, [
          el('div', { className: 'home-break-banner__copy' }, [
            bannerConfig.eyebrow
              ? el('span', { className: 'mono text-xs text-subtle', text: bannerConfig.eyebrow })
              : null,
            el('strong', { className: 'home-break-banner__title', text: bannerConfig.title }),
            bannerConfig.subtitle
              ? el('p', { className: 'text-sm text-muted', text: bannerConfig.subtitle })
              : null,
          ]),
          el('a', linkAttrs),
        ]),
  ]);
}

function observeBentoVideoLoops(rootEl) {
  if (typeof IntersectionObserver === 'undefined') {
    for (const video of rootEl.querySelectorAll('video[data-bento-loop="true"]')) {
      video.play().catch(() => {});
    }
    return null;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target;
        if (entry.isIntersecting) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    },
    { threshold: 0.35 },
  );

  for (const video of rootEl.querySelectorAll('video[data-bento-loop="true"]')) {
    observer.observe(video);
  }

  return observer;
}

function renderSkeletons(wrapper) {
  clearNode(wrapper);
  wrapper.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:110px;' }),
      el('div', { className: 'bento-grid' }, [
        el('div', { className: 'skeleton bento-card--9x16' }),
        el('div', { className: 'skeleton bento-card--16x9' }),
        el('div', { className: 'skeleton bento-card--1x1' }),
        el('div', { className: 'skeleton bento-card--3x4' }),
      ]),
    ]),
  );
}

export async function renderHomePage({ container, searchParams }) {
  const state = {
    region: (searchParams?.get('region') || 'ALL').toUpperCase(),
    momentCategory: (searchParams?.get('momentCategory') || 'all').toLowerCase(),
    deepLinkMomentId: searchParams?.get('moment') || null,
  };

  let activeVideoObserver = null;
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
    if (activeVideoObserver) {
      activeVideoObserver.disconnect();
      activeVideoObserver = null;
    }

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

      // Only show LIVE cards if marked active (is_live === true) in the database
      const visibleMoments = moments.filter((m) => {
        if (m.content_type === 'live') {
          return Boolean(m.is_live);
        }
        return true;
      });

      const modalPlaylist = visibleMoments.filter(
        (m) => !m.is_live && m.content_type !== 'live' && m.content_type !== 'promo',
      );

      // 1. Scoreboard Strip ("Jogos e Finais") — top bar right below navbar
      const matchesSection = el('section', { className: 'section home-scoreboard-bar' }, [
        el('div', { className: 'section-header' }, [
          el('h2', { className: 'section-title', text: 'Jogos e Finais' }),
          el('a', {
            href: '/tournaments',
            className: 'section-link',
            dataset: { link: 'true' },
            text: 'Ver torneios',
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

      // 2. Bento Mosaic (Main Fold)
      const bentoNodes = [];
      const hasDbPromo = visibleMoments.some((m) => m.content_type === 'promo');

      visibleMoments.forEach((moment, index) => {
        bentoNodes.push(
          createMomentCard(moment, {
            bento: true,
            deferVideoPlay: true,
            onSelect: (selected) => openMomentModal(selected, { moments: modalPlaylist }),
          }),
        );

        // Insert configurable promo block after the 3rd card when enabled and no DB promo exists
        if (!hasDbPromo && BENTO_PROMO_CARD.enabled && index === 2) {
          const promoEl = createPromoBentoCard(BENTO_PROMO_CARD);
          if (promoEl) bentoNodes.push(promoEl);
        }
      });

      // If there are 1–2 published moments and promo is enabled, place promo nicely at the end
      if (
        !hasDbPromo &&
        BENTO_PROMO_CARD.enabled &&
        visibleMoments.length > 0 &&
        visibleMoments.length < 3
      ) {
        const promoEl = createPromoBentoCard(BENTO_PROMO_CARD);
        if (promoEl) bentoNodes.push(promoEl);
      }

      const bentoSection = el('section', { className: 'section home-bento-section' }, [
        el('div', { className: 'section-header' }, [
          el('h1', { className: 'section-title', text: 'Mosaico da Várzea' }),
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
        visibleMoments.length > 0
          ? el('div', { className: 'bento-grid' }, bentoNodes)
          : createEmptyState({
              title:
                state.region === 'ALL' && state.momentCategory === 'all'
                  ? 'Nenhum lance publicado ainda'
                  : 'Nenhum vídeo encontrado para este filtro',
              description:
                state.region === 'ALL' && state.momentCategory === 'all'
                  ? 'Envie o link de um lance da várzea com prova para estrear o mosaico!'
                  : 'Ainda não temos lances nessa combinação de região e categoria. Envie o seu!',
              ctaLabel: 'Enviar vídeo com prova',
              ctaHref: '/submit',
            }),
      ]);

      // 3. Visual Break Banner (Horizontal Partner / Ad Slot)
      const breakBanner = createBreakBanner(HOME_BREAK_BANNER);

      // 4. Creators & Channels Section (Last, at the footer of Home with large clickable logos)
      const creatorsSection = el('section', { className: 'section home-creators-footer' }, [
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
              { className: 'creators-spotlight-grid' },
              creators.map((creator) => createCreatorSpotlightCard(creator)),
            )
          : createEmptyState({
              title: 'Nenhum canal cadastrado ainda',
              description: 'Indique canais de transmissão, narradores e páginas independentes da sua região.',
              ctaLabel: 'Enviar canal com prova',
              ctaHref: '/submit',
            }),
      ]);

      pageWrap.appendChild(matchesSection);
      pageWrap.appendChild(bentoSection);
      if (breakBanner) pageWrap.appendChild(breakBanner);
      pageWrap.appendChild(creatorsSection);

      // Play Bento video loops strictly when visible in the viewport
      activeVideoObserver = observeBentoVideoLoops(bentoSection);

      // Deep-link support for shared moment links (/?moment=<id>)
      if (state.deepLinkMomentId) {
        const target = modalPlaylist.find(
          (item) => String(item.id) === String(state.deepLinkMomentId),
        );
        state.deepLinkMomentId = null;
        if (target) {
          openMomentModal(target, { moments: modalPlaylist });
        }
      }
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
