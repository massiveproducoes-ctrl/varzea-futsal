import { api } from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import {
  formatTournamentPeriod,
  getTournamentStatusLabel,
} from '../utils/formatters.js';
import { createRegionFilter } from '../components/regionFilter.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

const STATUS_OPTIONS = Object.freeze([
  { value: '', label: 'Todos os status' },
  { value: 'ongoing', label: 'Em andamento' },
  { value: 'finished', label: 'Encerrado' },
  { value: 'scheduled', label: 'Previsto' },
]);

function createTournamentCard(tournament) {
  return el(
    'a',
    {
      href: `/tournaments/${tournament.slug}`,
      className: 'card card--interactive',
      dataset: { link: 'true' },
      style: 'padding:1rem;display:flex;flex-direction:column;gap:0.65rem;',
    },
    [
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;' }, [
        el('span', { className: 'badge', text: getTournamentStatusLabel(tournament.status) }),
        el('span', { className: 'mono text-xs text-muted', text: `${tournament.city}/${tournament.state_code}` }),
      ]),
      el('div', {}, [
        el('h3', { style: 'font-size:1rem;font-weight:600;', text: tournament.name }),
        el('span', { className: 'mono text-xs text-subtle', text: `Edição ${tournament.edition}` }),
      ]),
      el('span', {
        className: 'mono text-xs text-muted',
        text: formatTournamentPeriod(tournament.start_date, tournament.end_date),
      }),
      tournament.status === 'finished' && tournament.champion_team
        ? el('div', { style: 'padding-top:0.4rem;border-top:1px solid #242429;' }, [
            el('span', {
              className: 'badge badge--champion',
              text: `Campeão: ${tournament.champion_team.name}`,
            }),
          ])
        : null,
    ],
  );
}

export async function renderTournamentsPage({ container, searchParams }) {
  const state = {
    region: (searchParams?.get('region') || 'ALL').toUpperCase(),
    status: searchParams?.get('status') || '',
    search: searchParams?.get('search') || '',
  };

  const pageWrap = el('div', { className: 'container' });
  const listArea = el('div');

  let searchDebounce = null;

  function syncUrl() {
    const params = new URLSearchParams();
    if (state.region && state.region !== 'ALL') params.set('region', state.region);
    if (state.status) params.set('status', state.status);
    if (state.search.trim()) params.set('search', state.search.trim());
    const qs = params.toString();
    window.history.replaceState({}, '', qs ? `/tournaments?${qs}` : '/tournaments');
  }

  async function loadList() {
    clearNode(listArea);
    listArea.appendChild(
      el('div', { className: 'cards-grid' }, [
        el('div', { className: 'skeleton', style: 'min-height:140px;' }),
        el('div', { className: 'skeleton', style: 'min-height:140px;' }),
      ]),
    );

    try {
      const { data } = await api.get('/tournaments', {
        query: {
          region: state.region,
          status: state.status || undefined,
          search: state.search.trim() || undefined,
        },
      });

      clearNode(listArea);
      const items = data || [];

      if (items.length === 0) {
        listArea.appendChild(
          createEmptyState({
            title: 'Nenhum torneio encontrado',
            description:
              'Não encontramos competições para este filtro. Cadastre um torneio da sua cidade enviando o link ou print de prova.',
            ctaLabel: 'Enviar torneio com prova',
            ctaHref: '/submit',
          }),
        );
        return;
      }

      listArea.appendChild(
        el(
          'div',
          { className: 'cards-grid cards-grid--3' },
          items.map((item) => createTournamentCard(item)),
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

  function renderControls() {
    const header = el('div', { className: 'section-header' }, [
      el('h1', { className: 'section-title', text: 'Diretório de Torneios' }),
      el('a', {
        href: '/submit',
        className: 'btn btn--primary btn--sm',
        dataset: { link: 'true' },
        text: 'Enviar torneio',
      }),
    ]);

    const searchInput = el('input', {
      type: 'search',
      className: 'input',
      value: state.search,
      placeholder: 'Buscar por nome ou cidade do torneio...',
      'aria-label': 'Buscar torneios por nome ou cidade',
      onInput: (event) => {
        state.search = event.target.value;
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(() => {
          syncUrl();
          loadList();
        }, 280);
      },
    });

    const statusRow = el('div', { className: 'chip-row', role: 'group', 'aria-label': 'Status do torneio' });
    for (const opt of STATUS_OPTIONS) {
      const active = state.status === opt.value;
      statusRow.appendChild(
        el('button', {
          type: 'button',
          className: `chip ${active ? 'chip--active' : ''}`.trim(),
          text: opt.label,
          onClick: () => {
            if (state.status === opt.value) return;
            state.status = opt.value;
            syncUrl();
            rebuild();
            loadList();
          },
        }),
      );
    }

    return el('div', { className: 'filter-toolbar' }, [
      header,
      searchInput,
      createRegionFilter({
        activeRegion: state.region,
        onChange: (nextRegion) => {
          if (state.region === nextRegion) return;
          state.region = nextRegion;
          syncUrl();
          rebuild();
          loadList();
        },
      }),
      statusRow,
    ]);
  }

  const controlsSlot = el('div');

  function rebuild() {
    clearNode(controlsSlot);
    controlsSlot.appendChild(renderControls());
  }

  pageWrap.appendChild(controlsSlot);
  pageWrap.appendChild(listArea);
  container.appendChild(pageWrap);

  rebuild();
  await loadList();
}
