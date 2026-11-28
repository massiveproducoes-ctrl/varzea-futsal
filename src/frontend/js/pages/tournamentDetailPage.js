import { PORTAL_NAME } from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { formatTournamentPeriod } from '../utils/formatters.js';
import { createBracketView } from '../components/bracketView.js';
import { createMatchCard } from '../components/matchCard.js';
import { createMomentCard } from '../components/momentCard.js';
import { openMomentModal } from '../components/momentModal.js';
import { createEmptyState } from '../components/emptyState.js';
import { showToast } from '../components/toast.js';

const ARCHIVE_TYPE_LABELS = Object.freeze({
  scoresheet: 'Súmula',
  photo: 'Registro Histórico',
  document: 'Regulamento / Tabela',
  story: 'Relato / Memória',
});

function getDocTypeLabel(docType) {
  return ARCHIVE_TYPE_LABELS[docType] || 'Documento';
}

function renderStatusPill(status) {
  if (status === 'ongoing') {
    return el('span', { className: 'badge badge--live', text: 'EM ANDAMENTO' });
  }
  if (status === 'archived' || status === 'finished') {
    return el('span', { className: 'badge', text: 'ARQUIVO HISTÓRICO' });
  }
  return el('span', { className: 'badge', text: 'EM BREVE' });
}

function openArchiveZoomModal(doc) {
  const root = document.getElementById('modal-root');
  if (!root || !doc) return;

  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    clearNode(root);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKeyDown);

  const mediaHref = safeUrl(doc.media_url);
  const isPdf = mediaHref && /\.pdf(\?|$)/i.test(mediaHref);

  const sheet = el('div', { className: 'admin-modal__sheet archive-zoom-sheet', role: 'dialog', 'aria-modal': 'true' }, [
    el('div', { className: 'admin-modal__header' }, [
      el('div', { style: 'display:flex;flex-direction:column;gap:0.25rem;min-width:0;' }, [
        el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
          el('span', { className: 'badge badge--live', text: getDocTypeLabel(doc.doc_type) }),
          doc.recorded_year
            ? el('span', { className: 'badge mono', text: String(doc.recorded_year) })
            : null,
        ]),
        el('h3', { style: 'font-size:1.05rem;', text: doc.title }),
      ]),
      el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        text: '✕',
        'aria-label': 'Fechar leitor',
        onClick: close,
      }),
    ]),
    el('div', { className: 'admin-modal__body form-stack' }, [
      mediaHref && !isPdf
        ? el('div', { className: 'archive-zoom-media' }, [
            el('img', {
              src: mediaHref,
              alt: doc.title,
              className: 'archive-zoom-media__img',
            }),
          ])
        : null,
      doc.source_credit
        ? el('div', { className: 'card', style: 'padding:0.75rem;background-color:#09090B;' }, [
            el('span', { className: 'text-xs text-subtle', text: 'Fonte / Crédito documental' }),
            el('p', { className: 'text-sm', style: 'margin-top:0.2rem;', text: doc.source_credit }),
          ])
        : null,
      doc.notes
        ? el('div', { className: 'card', style: 'padding:0.9rem;background-color:#09090B;' }, [
            el('span', { className: 'text-xs text-subtle', text: 'Transcrição & Contexto Histórico' }),
            el('p', {
              className: 'text-sm',
              style: 'margin-top:0.35rem;white-space:pre-line;line-height:1.55;',
              text: doc.notes,
            }),
          ])
        : null,
    ]),
    el('div', { className: 'admin-modal__footer' }, [
      el('div', { className: 'admin-modal__footer-primary' }, [
        mediaHref
          ? el('a', {
              href: mediaHref,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'btn btn--primary btn--sm',
              text: isPdf ? 'Abrir PDF em alta resolução ↗' : 'Abrir imagem original ↗',
            })
          : null,
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Fechar',
          onClick: close,
        }),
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
}

function renderStandingsTables(standings) {
  if (!Array.isArray(standings) || standings.length === 0) {
    return null;
  }

  const byGroup = new Map();
  for (const row of standings) {
    const group = row.group_name || 'Classificação Geral';
    if (!byGroup.has(group)) byGroup.set(group, []);
    byGroup.get(group).push(row);
  }

  const wrapper = el('div', { className: 'form-stack', style: 'gap:1rem;margin-bottom:1.5rem;' });

  for (const [groupName, rows] of byGroup.entries()) {
    const sorted = [...rows].sort(
      (a, b) => (a.position ?? 999) - (b.position ?? 999) || (b.points ?? 0) - (a.points ?? 0),
    );

    wrapper.appendChild(
      el('div', { className: 'card standings-card' }, [
        el('div', { className: 'standings-card__header' }, [
          el('strong', { text: groupName }),
          el('span', { className: 'mono text-xs text-subtle', text: `${sorted.length} equipes` }),
        ]),
        el('div', { className: 'standings-table-wrap' }, [
          el('table', { className: 'standings-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: '#' }),
                el('th', { className: 'standings-col-team', text: 'Equipe' }),
                el('th', { text: 'PTS' }),
                el('th', { text: 'J' }),
                el('th', { text: 'V' }),
                el('th', { text: 'E' }),
                el('th', { text: 'D' }),
                el('th', { text: 'GP' }),
                el('th', { text: 'GC' }),
                el('th', { text: 'SG' }),
              ]),
            ]),
            el(
              'tbody',
              {},
              sorted.map((r, idx) => {
                const pos = r.position || idx + 1;
                const gd = r.goal_diff ?? (Number(r.goals_for) || 0) - (Number(r.goals_against) || 0);
                return el('tr', { className: pos === 1 ? 'standings-row--leader' : '' }, [
                  el('td', { className: 'mono', text: String(pos) }),
                  el('td', { className: 'standings-col-team', text: r.team_name }),
                  el('td', { className: 'mono standings-col-pts', text: String(r.points ?? 0) }),
                  el('td', { className: 'mono', text: String(r.played ?? 0) }),
                  el('td', { className: 'mono', text: String(r.wins ?? 0) }),
                  el('td', { className: 'mono', text: String(r.draws ?? 0) }),
                  el('td', { className: 'mono', text: String(r.losses ?? 0) }),
                  el('td', { className: 'mono', text: String(r.goals_for ?? 0) }),
                  el('td', { className: 'mono', text: String(r.goals_against ?? 0) }),
                  el('td', { className: 'mono', text: gd > 0 ? `+${gd}` : String(gd) }),
                ]);
              }),
            ),
          ]),
        ]),
      ]),
    );
  }

  return wrapper;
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
        const tablesNode = renderStandingsTables(standings);
        if (tablesNode) {
          subTabSlot.appendChild(tablesNode);
        } else {
          subTabSlot.appendChild(
            el('div', { className: 'card empty-state', style: 'margin-bottom:1.25rem;' }, [
              el('strong', { text: 'Tabela de classificação ainda não publicada' }),
              el('p', {
                className: 'text-xs text-muted',
                text: 'Envie um print da classificação oficial para nossa curadoria atualizar a tabela.',
              }),
            ]),
          );
        }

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
      if (archives.length === 0) {
        subTabSlot.appendChild(
          createEmptyState({
            title: 'Acervo documental em construção',
            description:
              'Possui súmulas digitalizadas, fotos antigas ou relatos históricos deste torneio? Contribua com a memória da várzea.',
            ctaLabel: 'Enviar documento histórico',
            ctaHref: submitLinkedHref,
          }),
        );
        return;
      }

      subTabSlot.appendChild(
        el(
          'div',
          { className: 'cards-grid cards-grid--3' },
          archives.map((doc) => {
            const mediaSrc = safeUrl(doc.media_url);
            const isPdf = mediaSrc && /\.pdf(\?|$)/i.test(mediaSrc);
            return el(
              'article',
              {
                className: 'card card--interactive archive-doc-card',
                role: 'button',
                tabindex: '0',
                onClick: () => openArchiveZoomModal(doc),
                onKeydown: (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openArchiveZoomModal(doc);
                  }
                },
              },
              [
                mediaSrc && !isPdf
                  ? el('div', { className: 'archive-doc-card__media' }, [
                      el('img', {
                        src: mediaSrc,
                        alt: doc.title,
                        className: 'archive-doc-card__img',
                        loading: 'lazy',
                      }),
                    ])
                  : el('div', { className: 'archive-doc-card__media archive-doc-card__media--placeholder' }, [
                      el('span', { className: 'mono text-xs text-muted', text: isPdf ? 'DOCUMENTO PDF' : getDocTypeLabel(doc.doc_type).toUpperCase() }),
                    ]),
                el('div', { className: 'archive-doc-card__body' }, [
                  el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
                    el('span', { className: 'badge', text: getDocTypeLabel(doc.doc_type) }),
                    doc.recorded_year
                      ? el('span', { className: 'badge mono', text: String(doc.recorded_year) })
                      : null,
                  ]),
                  el('strong', { style: 'font-size:0.95rem;line-height:1.3;', text: doc.title }),
                  doc.source_credit
                    ? el('span', {
                        className: 'text-xs text-muted',
                        text: `Fonte: ${doc.source_credit}`,
                      })
                    : null,
                  doc.notes
                    ? el('p', {
                        className: 'text-xs text-subtle tournament-editorial-card__desc',
                        text: doc.notes,
                      })
                    : null,
                ]),
              ],
            );
          }),
        ),
      );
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
