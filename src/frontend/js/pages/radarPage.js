import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatPlayerIdentity,
  getCreatorRoleLabel,
  getInitials,
  getPositionLabel,
} from '../utils/formatters.js';
import { createRegionFilter } from '../components/regionFilter.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

const RADAR_TABS = Object.freeze([
  { id: 'players', label: 'Jogadores', endpoint: '/players', placeholder: 'Buscar por apelido, nome ou cidade...' },
  { id: 'creators', label: 'Mídias/Influenciadores', endpoint: '/creators', placeholder: 'Buscar canal, @handle ou cidade...' },
  { id: 'venues', label: 'Ginásios', endpoint: '/venues', placeholder: 'Buscar ginásio, bairro ou cidade...' },
]);

function normalizeTab(rawTab) {
  const valid = RADAR_TABS.find((t) => t.id === rawTab);
  return valid ? valid.id : 'players';
}

function createPlayerCard(player) {
  const avatarSrc = safeUrl(player.avatar_url);
  const summary = player.trophy_summary || { champion: 0, total: 0 };

  return el(
    'a',
    {
      href: `/players/${player.slug}`,
      className: 'card card--interactive',
      dataset: { link: 'true' },
      style: 'padding:1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;',
    },
    [
      el('div', { style: 'display:flex;align-items:center;gap:0.75rem;min-width:0;' }, [
        avatarSrc
          ? el('img', { src: avatarSrc, alt: player.nickname, className: 'avatar', loading: 'lazy' })
          : el('span', { className: 'avatar', text: getInitials(player.nickname) }),
        el('div', { style: 'display:flex;flex-direction:column;gap:0.2rem;min-width:0;' }, [
          // CB04: nickname + full_name + city/UF clearly shown to distinguish homonyms
          el('span', {
            className: 'truncate',
            style: 'font-weight:600;font-size:0.95rem;',
            text: formatPlayerIdentity(player),
          }),
          el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;' }, [
            el('span', { className: 'badge', text: getPositionLabel(player.position) }),
            player.current_team?.name
              ? el('span', { className: 'text-xs text-muted truncate', text: player.current_team.name })
              : null,
          ]),
        ]),
      ]),
      summary.champion > 0
        ? el('span', {
            className: 'badge badge--champion mono',
            text: `${summary.champion}x`,
          })
        : summary.total > 0
          ? el('span', {
              className: 'badge mono',
              text: `${summary.total} prêm.`,
            })
          : null,
    ],
  );
}

function createCreatorCard(creator) {
  const avatarSrc = safeUrl(creator.avatar_url);
  return el(
    'a',
    {
      href: `/creators/${creator.slug}`,
      className: 'card card--interactive',
      dataset: { link: 'true' },
      style: 'padding:1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;',
    },
    [
      el('div', { style: 'display:flex;align-items:center;gap:0.75rem;min-width:0;' }, [
        avatarSrc
          ? el('img', { src: avatarSrc, alt: creator.name, className: 'avatar', loading: 'lazy' })
          : el('span', { className: 'avatar', text: getInitials(creator.name) }),
        el('div', { style: 'display:flex;flex-direction:column;gap:0.2rem;min-width:0;' }, [
          el('span', { className: 'truncate', style: 'font-weight:600;font-size:0.95rem;', text: creator.name }),
          el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;' }, [
            el('span', { className: 'badge', text: getCreatorRoleLabel(creator.role) }),
            creator.handle
              ? el('span', { className: 'text-xs text-muted truncate', text: creator.handle })
              : null,
          ]),
        ]),
      ]),
      el('span', { className: 'mono text-xs text-muted', text: creator.state_code || '' }),
    ],
  );
}

function createVenueCard(venue) {
  return el(
    'a',
    {
      href: `/venues/${venue.slug}`,
      className: 'card card--interactive',
      dataset: { link: 'true' },
      style: 'padding:1rem;display:flex;flex-direction:column;gap:0.4rem;',
    },
    [
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;' }, [
        el('h3', { className: 'truncate', style: 'font-size:0.95rem;font-weight:600;', text: venue.name }),
        el('span', { className: 'mono badge', text: venue.state_code }),
      ]),
      el('span', {
        className: 'text-xs text-muted',
        text: [venue.neighborhood, venue.city].filter(Boolean).join(' · '),
      }),
      venue.address_reference
        ? el('span', { className: 'text-xs text-subtle truncate', text: venue.address_reference })
        : null,
    ],
  );
}

export async function renderRadarPage({ container, searchParams }) {
  const state = {
    tab: normalizeTab(searchParams?.get('tab')),
    region: (searchParams?.get('region') || 'ALL').toUpperCase(),
    search: searchParams?.get('search') || '',
  };

  const pageWrap = el('div', { className: 'container' });
  const controlsSlot = el('div');
  const resultsSlot = el('div');
  let searchDebounce = null;

  function syncUrl() {
    const params = new URLSearchParams();
    params.set('tab', state.tab);
    if (state.region && state.region !== 'ALL') params.set('region', state.region);
    if (state.search.trim()) params.set('search', state.search.trim());
    window.history.replaceState({}, '', `/radar?${params.toString()}`);
  }

  async function loadResults() {
    const currentTabDef = RADAR_TABS.find((t) => t.id === state.tab) || RADAR_TABS[0];

    clearNode(resultsSlot);
    resultsSlot.appendChild(
      el('div', { className: 'cards-grid' }, [
        el('div', { className: 'skeleton', style: 'min-height:92px;' }),
        el('div', { className: 'skeleton', style: 'min-height:92px;' }),
      ]),
    );

    try {
      const { data } = await api.get(currentTabDef.endpoint, {
        query: {
          region: state.region,
          search: state.search.trim() || undefined,
        },
      });

      clearNode(resultsSlot);
      const items = data || [];

      if (items.length === 0) {
        resultsSlot.appendChild(
          createEmptyState({
            title: `Nenhum registro em ${currentTabDef.label}`,
            description:
              'Não encontramos resultados para essa busca e região. Ajude a mapear a cena enviando com link ou print de prova.',
            ctaLabel: 'Enviar para o Radar',
            ctaHref: '/submit',
          }),
        );
        return;
      }

      const cardBuilder =
        state.tab === 'players'
          ? createPlayerCard
          : state.tab === 'creators'
            ? createCreatorCard
            : createVenueCard;

      resultsSlot.appendChild(
        el(
          'div',
          { className: 'cards-grid' },
          items.map((item) => cardBuilder(item)),
        ),
      );
    } catch (error) {
      clearNode(resultsSlot);
      showToast(error.message || 'Erro ao carregar o Radar da Cena.', 'error');
      resultsSlot.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('h3', { text: 'Erro ao carregar dados' }),
          el('p', { className: 'text-sm text-muted', text: error.message }),
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Tentar novamente',
            onClick: loadResults,
          }),
        ]),
      );
    }
  }

  function renderControls() {
    const currentTabDef = RADAR_TABS.find((t) => t.id === state.tab) || RADAR_TABS[0];

    const tabsBar = el(
      'div',
      { className: 'tabs', role: 'tablist', 'aria-label': 'Abas do Radar da Cena' },
      RADAR_TABS.map((tab) => {
        const active = tab.id === state.tab;
        return el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(active),
          className: `tab ${active ? 'tab--active' : ''}`.trim(),
          text: tab.label,
          onClick: () => {
            if (state.tab === tab.id) return;
            state.tab = tab.id;
            syncUrl();
            rebuildControls();
            loadResults();
          },
        });
      }),
    );

    const searchInput = el('input', {
      type: 'search',
      className: 'input',
      value: state.search,
      placeholder: currentTabDef.placeholder,
      'aria-label': currentTabDef.placeholder,
      onInput: (event) => {
        state.search = event.target.value;
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(() => {
          syncUrl();
          loadResults();
        }, 280);
      },
    });

    return el('div', { className: 'filter-toolbar' }, [
      el('div', { className: 'section-header' }, [
        el('h1', { className: 'section-title', text: 'Radar da Cena' }),
        el('a', {
          href: '/submit',
          className: 'btn btn--primary btn--sm',
          dataset: { link: 'true' },
          text: 'Cadastrar na cena',
        }),
      ]),
      tabsBar,
      searchInput,
      createRegionFilter({
        activeRegion: state.region,
        onChange: (nextRegion) => {
          if (state.region === nextRegion) return;
          state.region = nextRegion;
          syncUrl();
          rebuildControls();
          loadResults();
        },
      }),
    ]);
  }

  function rebuildControls() {
    clearNode(controlsSlot);
    controlsSlot.appendChild(renderControls());
  }

  pageWrap.appendChild(controlsSlot);
  pageWrap.appendChild(resultsSlot);
  container.appendChild(pageWrap);

  rebuildControls();
  await loadResults();
}
