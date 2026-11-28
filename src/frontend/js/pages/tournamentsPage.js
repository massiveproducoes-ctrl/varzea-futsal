import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

const STATUS_TABS = Object.freeze([
  { value: 'ongoing', label: 'Em Andamento' },
  { value: 'archived', label: 'Arquivo Histórico' },
  { value: '', label: 'Todos' },
]);

function renderTournamentStatusBadge(status) {
  if (status === 'ongoing') {
    return el('span', { className: 'badge badge--live', text: 'EM ANDAMENTO' });
  }
  if (status === 'archived' || status === 'finished') {
    return el('span', { className: 'badge', text: 'ARQUIVO HISTÓRICO' });
  }
  return el('span', { className: 'badge', text: 'EM BREVE' });
}

function createTournamentEditorialCard(tournament) {
  const coverSrc = safeUrl(tournament.cover_url);
  const yearLabel = tournament.season_year || tournament.edition || '';
  const championName = tournament.champion_team_name || tournament.champion_team?.name || null;
  const isHistorical = tournament.status === 'archived' || tournament.status === 'finished';
  const momentsCount = Number(tournament.moments_count) || 0;
  const archivesCount = Number(tournament.archives_count) || 0;

  return el(
    'a',
    {
      href: `/tournaments/${tournament.slug}`,
      className: 'card card--interactive tournament-editorial-card',
      dataset: { link: 'true' },
    },
    [
      coverSrc
        ? el('div', { className: 'tournament-editorial-card__cover' }, [
            el('img', {
              src: coverSrc,
              alt: tournament.name,
              className: 'tournament-editorial-card__img',
              loading: 'lazy',
            }),
          ])
        : null,
      el('div', { className: 'tournament-editorial-card__body' }, [
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
          renderTournamentStatusBadge(tournament.status),
          el('span', {
            className: 'mono text-xs text-muted',
            text: [tournament.city, tournament.state_code].filter(Boolean).join('/'),
          }),
        ]),
        el('div', {}, [
          el('h3', { className: 'tournament-editorial-card__title', text: tournament.name }),
          yearLabel
            ? el('span', { className: 'mono text-xs text-subtle', text: `Temporada / Edição ${yearLabel}` })
            : null,
        ]),
        tournament.description
          ? el('p', {
              className: 'text-xs text-muted tournament-editorial-card__desc',
              text: tournament.description,
            })
          : null,
        isHistorical && championName
          ? el('div', {}, [
              el('span', {
                className: 'badge badge--champion',
                text: `Campeão: ${championName}`,
              }),
            ])
          : null,
        el('div', { className: 'tournament-editorial-card__counts mono text-xs text-subtle' }, [
          el('span', {
            text: `${momentsCount} ${momentsCount === 1 ? 'lance registrado' : 'lances registrados'} • ${archivesCount} ${archivesCount === 1 ? 'documento' : 'documentos'}`,
          }),
        ]),
      ]),
    ],
  );
}

export async function renderTournamentsPage({ container, searchParams }) {
  const state = {
    status: searchParams?.has('status') ? searchParams.get('status') || '' : '',
    city: searchParams?.get('city') || '',
    search: searchParams?.get('search') || '',
  };

  const pageWrap = el('div', { className: 'container' });
  const listArea = el('div');

  let filterDebounce = null;

  function syncUrl() {
    const params = new URLSearchParams();
    if (state.status) params.set('status', state.status);
    if (state.city.trim()) params.set('city', state.city.trim());
    if (state.search.trim()) params.set('search', state.search.trim());
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `/tournaments?${qs}` : '/tournaments');
  }

  async function loadList() {
    clearNode(listArea);
    listArea.appendChild(
      el('div', { className: 'cards-grid cards-grid--3' }, [
        el('div', { className: 'skeleton', style: 'min-height:190px;' }),
        el('div', { className: 'skeleton', style: 'min-height:190px;' }),
        el('div', { className: 'skeleton', style: 'min-height:190px;' }),
      ]),
    );

    try {
      const { data } = await api.get('/tournaments', {
        query: {
          status: state.status || undefined,
          city: state.city.trim() || undefined,
          search: state.search.trim() || undefined,
          limit: 50,
        },
      });

      clearNode(listArea);
      const items = data || [];

      if (items.length === 0) {
        listArea.appendChild(
          createEmptyState({
            title: 'Nenhum torneio encontrado',
            description:
              'Não encontramos competições para este filtro. Cadastre um torneio atual ou envie documentos de um campeonato histórico!',
            ctaLabel: 'Enviar torneio ou documento',
            ctaHref: '/submit',
          }),
        );
        return;
      }

      listArea.appendChild(
        el(
          'div',
          { className: 'cards-grid cards-grid--3' },
          items.map((item) => createTournamentEditorialCard(item)),
        ),
      );
    } catch (error) {
      clearNode(listArea);
      showToast(error.message || 'Erro ao listar torneios.', 'error');
      listArea.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('h3', { text: 'Erro ao carregar torneios' }),
          el('p', { className: 'text-sm text-muted', text: error.message }),
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Tentar novamente',
            onClick: loadList,
          }),
        ]),
      );
    }
  }

  const controlsSlot = el('div');

  function renderControls() {
    clearNode(controlsSlot);

    const header = el('div', { className: 'section-header', style: 'flex-wrap:wrap;' }, [
      el('div', {}, [
        el('h1', { className: 'section-title', text: 'Torneios & Arquivo Histórico' }),
        el('p', {
          className: 'text-xs text-muted',
          text: 'Cobertura ao vivo da temporada e acervo documental do futsal de várzea.',
        }),
      ]),
      el('a', {
        href: '/submit',
        className: 'btn btn--primary btn--sm',
        dataset: { link: 'true' },
        text: 'Enviar torneio',
      }),
    ]);

    const statusRow = el('div', { className: 'chip-row', role: 'group', 'aria-label': 'Filtro de competições' });
    for (const tab of STATUS_TABS) {
      const isActive = state.status === tab.value;
      statusRow.appendChild(
        el('button', {
          type: 'button',
          className: `chip ${isActive ? 'chip--active' : ''}`.trim(),
          'aria-pressed': String(isActive),
          text: tab.label,
          onClick: () => {
            if (state.status === tab.value) return;
            state.status = tab.value;
            syncUrl();
            renderControls();
            loadList();
          },
        }),
      );
    }

    const filterInputs = el('div', { className: 'form-grid-2', style: 'margin-bottom:1rem;' }, [
      el('input', {
        type: 'search',
        className: 'input',
        value: state.city,
        placeholder: 'Filtrar por cidade (ex.: Benevides, Belém, Itaituba)...',
        'aria-label': 'Filtrar torneios por cidade',
        onInput: (e) => {
          state.city = e.target.value;
          window.clearTimeout(filterDebounce);
          filterDebounce = window.setTimeout(() => {
            syncUrl();
            loadList();
          }, 260);
        },
      }),
      el('input', {
        type: 'search',
        className: 'input',
        value: state.search,
        placeholder: 'Buscar por nome ou edição...',
        'aria-label': 'Buscar torneios por nome ou edição',
        onInput: (e) => {
          state.search = e.target.value;
          window.clearTimeout(filterDebounce);
          filterDebounce = window.setTimeout(() => {
            syncUrl();
            loadList();
          }, 260);
        },
      }),
    ]);

    controlsSlot.appendChild(el('div', { className: 'filter-toolbar' }, [header, statusRow, filterInputs]));
  }

  pageWrap.appendChild(controlsSlot);
  pageWrap.appendChild(listArea);
  container.appendChild(pageWrap);

  renderControls();
  await loadList();
}
