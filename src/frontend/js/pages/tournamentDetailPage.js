import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { formatTournamentPeriod } from '../utils/formatters.js';
import { createArchiveGallery } from '../components/archiveGallery.js';
import { createBracketView } from '../components/bracketView.js';
import { createMatchCard } from '../components/matchCard.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createStandingsTable } from '../components/standingsTable.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

function renderStatusPill(status) {
  if (status === 'ongoing') {
    return el('span', { className: 'badge badge--live', text: 'EM ANDAMENTO' });
  }
  if (status === 'archived' || status === 'finished') {
    return el('span', { className: 'badge', text: 'ARQUIVO HISTÓRICO' });
  }
  return el('span', { className: 'badge', text: 'EM BREVE' });
}

export async function renderTournamentDetailPage({ container, params }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  pageWrap.appendChild(
    el('div', { className: 'form-stack' }, [
      el('div', { className: 'skeleton', style: 'min-height:160px;' }),
      el('div', { className: 'skeleton', style: 'min-height:220px;' }),
    ]),
  );

  try {
    const { data: tournament } = await api.get(
      `/tournaments/${encodeURIComponent(params.slug)}`,
    );

    clearNode(pageWrap);
    const yearLabel = tournament.season_year || tournament.edition || '';
    document.title = `${tournament.name} ${yearLabel} · ${PORTAL_NAME}`;

    const submitLinkedHref = `/submit?type=moment&tournamentId=${encodeURIComponent(
      tournament.id,
    )}&tournamentName=${encodeURIComponent(tournament.name)}`;

    const coverSrc = safeUrl(tournament.cover_url);
    const championName = tournament.champion_team_name || tournament.podium?.champion?.team?.name || null;
    const runnerUpName = tournament.runner_up_team_name || tournament.podium?.runner_up?.team?.name || null;

    // 1. Editorial Hero Header
    const heroCard = el('div', { className: 'card hero-card' }, [
      coverSrc
        ? el('div', { className: 'tournament-hero-cover' }, [
            el('img', { src: coverSrc, alt: tournament.name, className: 'tournament-hero-cover__img' }),
          ])
        : null,
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
        el('a', {
          href: '/tournaments',
          className: 'section-link',
          dataset: { link: 'true' },
          text: '← Torneios',
        }),
        renderStatusPill(tournament.status),
      ]),
      el('div', { style: 'display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap;' }, [
        el('div', { style: 'min-width:0;flex:1;' }, [
          el('h1', { style: 'font-size:1.55rem;font-weight:700;letter-spacing:-0.02em;', text: tournament.name }),
          el('p', {
            className: 'mono text-xs text-muted',
            style: 'margin-top:0.25rem;',
            text: [
              yearLabel ? `Ano/Edição ${yearLabel}` : null,
              `${tournament.city}/${tournament.state_code}`,
              tournament.start_date
                ? formatTournamentPeriod(tournament.start_date, tournament.end_date)
                : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }),
        ]),
        el('a', {
          href: submitLinkedHref,
          className: 'btn btn--primary btn--sm',
          dataset: { link: 'true' },
          text: 'Enviar lance ou documento deste torneio',
        }),
      ]),
      tournament.description
        ? el('p', { className: 'text-sm text-muted', style: 'line-height:1.55;', text: tournament.description })
        : null,
      championName || runnerUpName
        ? el('div', { className: 'tournament-honors-strip' }, [
            championName
              ? el('div', { className: 'card tournament-honor-box' }, [
                  el('span', { className: 'badge badge--champion', text: 'Campeão' }),
                  el('strong', { text: championName }),
                ])
              : null,
            runnerUpName
              ? el('div', { className: 'card tournament-honor-box' }, [
                  el('span', { className: 'badge', text: 'Vice-campeão' }),
                  el('strong', { text: runnerUpName }),
                ])
              : null,
          ])
        : null,
    ]);

    pageWrap.appendChild(heroCard);

    // 2. Three clean sub-tabs: Tabela & Jogos | Lances do Torneio | Acervo & Súmulas
    const standings = tournament.standings || [];
    const allMatches = tournament.matches || tournament.group_matches || [];
    const moments = tournament.moments || [];
    const archives = tournament.archives || [];

    const tabsDefs = [
      { id: 'standings', label: `Tabela & Jogos (${allMatches.length})` },
      { id: 'moments', label: `Lances do Torneio (${moments.length})` },
      { id: 'archives', label: `Acervo & Súmulas (${archives.length})` },
    ];

    let activeSubTab = 'standings';
    const subTabsBar = el('div', { className: 'tabs', role: 'tablist' });
    const subTabSlot = el('div');

    function renderSubTabs() {
      clearNode(subTabsBar);
      for (const tab of tabsDefs) {
        const isCurrent = tab.id === activeSubTab;
        subTabsBar.appendChild(
          el('button', {
            type: 'button',
            role: 'tab',
            'aria-selected': String(isCurrent),
            className: `tab ${isCurrent ? 'tab--active' : ''}`.trim(),
            text: tab.label,
            onClick: () => {
              if (activeSubTab === tab.id) return;
              activeSubTab = tab.id;
              renderSubTabs();
              renderSubTabContent();
            },
          }),
        );
      }
    }

    function renderSubTabContent() {
      clearNode(subTabSlot);

      if (activeSubTab === 'standings') {
        subTabSlot.appendChild(
          createStandingsTable(tournament.standings_by_group?.length ? tournament.standings_by_group : standings),
        );

        if ((tournament.knockout_bracket || []).length > 0) {
          subTabSlot.appendChild(
            el('section', { className: 'section' }, [
              el('div', { className: 'section-header' }, [
                el('h2', { className: 'section-title', text: 'Chaveamento Mata-Mata' }),
              ]),
              createBracketView(tournament.knockout_bracket),
            ]),
          );
        }

        subTabSlot.appendChild(
          el('section', { className: 'section' }, [
            el('div', { className: 'section-header' }, [
              el('h2', { className: 'section-title', text: 'Jogos da Competição' }),
            ]),
            allMatches.length > 0
              ? el(
                  'div',
                  { className: 'cards-grid' },
                  allMatches.map((m) => createMatchCard(m, { fullWidth: true })),
                )
              : createEmptyState({
                  title: 'Nenhum jogo vinculado ainda',
                  description: 'Envie resultados desta competição com link ou print comprobatório.',
                  ctaLabel: 'Enviar resultado deste torneio',
                  ctaHref: submitLinkedHref,
                }),
          ]),
        );
        return;
      }

      if (activeSubTab === 'moments') {
        const playlist = moments.filter(
          (m) => !m.is_live && m.content_type !== 'live' && m.content_type !== 'promo',
        );
        subTabSlot.appendChild(
          moments.length > 0
            ? el(
                'div',
                { className: 'bento-grid' },
                moments.map((mom) =>
                  createMomentCard(mom, {
                    bento: true,
                    onSelect: (selected) => openMomentModal(selected, { moments: playlist }),
                  }),
                ),
              )
            : createEmptyState({
                title: 'Nenhum lance vinculado a este torneio ainda',
                description:
                  'Tem gols, defesas, dribles ou registros históricos deste campeonato? Envie agora!',
                ctaLabel: 'Enviar lance deste torneio',
                ctaHref: submitLinkedHref,
              }),
        );
        return;
      }

      // Tab 3: Acervo & Súmulas (Memória Documental)
      subTabSlot.appendChild(createArchiveGallery(archives, { submitHref: submitLinkedHref }));
    }

    pageWrap.appendChild(subTabsBar);
    pageWrap.appendChild(subTabSlot);
    renderSubTabs();
    renderSubTabContent();
  } catch (error) {
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar torneio.', 'error');
    pageWrap.appendChild(
      createEmptyState({
        title: error.status === 404 ? 'Torneio não encontrado' : 'Erro ao carregar torneio',
        description: error.message || 'Verifique o endereço ou volte para o diretório de torneios.',
        ctaLabel: 'Voltar para Torneios',
        ctaHref: '/tournaments',
      }),
    );
  }
}
