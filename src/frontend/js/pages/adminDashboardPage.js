import {
  api,
  clearAdminToken,
  getAdminToken,
} from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatDateTime,
  getCategoryLabel,
} from '../utils/formatters.js';
import { showToast } from '../components/toast.js';
import { mountAdminEditorialPanel } from '../components/adminEditorialPanel.js';
import { mountAdminPublishedMomentsPanel } from '../components/adminPublishedMomentsPanel.js';
import { mountAdminRadarPanel } from '../components/adminRadarPanel.js';
import { mountAdminSocialFactoryPanel } from '../components/adminSocialFactoryPanel.js';
import { mountAdminTournamentsArchivePanel } from '../components/adminTournamentsArchivePanel.js';
import {
  getShortSubmissionTypeLabel,
  getSubmissionOriginBadgeText,
  openAdminApprovalModal,
} from '../components/adminApprovalModal.js';

const STATUS_FILTER_OPTIONS = Object.freeze([
  { value: 'pending', label: 'Pendentes' },
  { value: 'approved', label: 'Aprovadas' },
  { value: 'rejected', label: 'Rejeitadas' },
  { value: '', label: 'Todos os status' },
]);

const TYPE_FILTER_OPTIONS = Object.freeze([
  { value: '', label: 'Todos os tipos' },
  { value: 'moment', label: 'Lance / Vídeo' },
  { value: 'match_result', label: 'Resultado de Partida' },
  { value: 'tournament', label: 'Torneio' },
  { value: 'player', label: 'Jogador' },
  { value: 'creator', label: 'Canal / Influenciador' },
  { value: 'venue', label: 'Ginásio' },
]);

const ORIGIN_FILTER_OPTIONS = Object.freeze([
  { value: '', label: 'Todas as origens' },
  { value: 'community_submission', label: 'Submissão Comunitária' },
  { value: 'automated_scraper', label: 'Radar de Perfis' },
  { value: 'manual_curation', label: 'Curadoria Manual' },
  { value: 'ai_extraction', label: 'Extração IA' },
]);

function createStatusBadge(status) {
  if (status === 'approved') return el('span', { className: 'badge badge--success', text: 'Aprovada' });
  if (status === 'rejected') return el('span', { className: 'badge badge--danger', text: 'Rejeitada' });
  return el('span', { className: 'badge badge--warning', text: 'Pendente' });
}

function buildVisualSubmissionSummary(item) {
  const p = item.payload || {};

  let headline = p.title || p.name || p.nickname || '';
  if (!headline && (p.home_team || p.away_team)) {
    const score =
      p.home_score !== undefined && p.away_score !== undefined
        ? ` ${p.home_score} x ${p.away_score} `
        : ' x ';
    headline = `${p.home_team || 'Mandante'}${score}${p.away_team || 'Visitante'}`;
  }
  if (!headline) {
    headline = `${getShortSubmissionTypeLabel(item.submission_type)} enviado para curadoria`;
  }

  const metaParts = [];
  if (p.city && p.state_code) metaParts.push(`${p.city}/${p.state_code}`);
  else if (p.city) metaParts.push(p.city);
  else if (p.state_code) metaParts.push(p.state_code);

  if (p.edition) metaParts.push(`Edição ${p.edition}`);
  if (p.tournament_name) metaParts.push(p.tournament_name);
  if (p.category) metaParts.push(getCategoryLabel(p.category));
  if (p.creator_name) metaParts.push(`Canal: ${p.creator_name}`);
  if (p.full_name) metaParts.push(p.full_name);
  if (p.handle) metaParts.push(p.handle);
  if (p.content_type && p.card_size) metaParts.push(`${p.content_type} · ${p.card_size}`);

  const rawDetails =
    p.context || p.description || p.summary_notes || p.bio || p.notes || '';
  const excerpt =
    rawDetails.length > 160 ? `${rawDetails.slice(0, 157)}...` : rawDetails;

  return {
    headline,
    metaLine: metaParts.join(' · '),
    excerpt,
    thumbUrl: safeUrl(p.thumbnail_url),
  };
}

function renderStaleLiveAlert(staleMatches) {
  if (!Array.isArray(staleMatches) || staleMatches.length === 0) return null;

  return el('div', { className: 'alert-banner alert-banner--warning section', role: 'alert' }, [
    el('strong', {
      text: `Alerta de Curadoria: ${staleMatches.length} partida(s) em AO VIVO há mais de 3 horas`,
    }),
    el('span', {
      className: 'text-xs',
      text: 'Atualize o placar e altere o status para Encerrada, Adiada ou Cancelada.',
    }),
    ...staleMatches.map((match) =>
      el(
        'div',
        {
          style:
            'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding-top:0.4rem;border-top:1px solid #4D3B14;flex-wrap:wrap;',
        },
        [
          el('span', {
            className: 'text-sm',
            text: `${match.home_team?.name || 'Mandante'} x ${match.away_team?.name || 'Visitante'}`,
          }),
          el('div', { style: 'display:flex;align-items:center;gap:0.5rem;' }, [
            el('span', {
              className: 'mono text-xs',
              text: `Início AO VIVO: ${formatDateTime(match.live_started_at)}`,
            }),
            el('a', {
              href: `/matches/${match.id}`,
              className: 'btn btn--secondary btn--sm',
              dataset: { link: 'true' },
              text: 'Ver partida',
            }),
          ]),
        ],
      ),
    ),
  ]);
}

function renderStatsGrid(dashboard) {
  const totals = dashboard?.totals || {};
  const cards = [
    { label: 'Pendentes na fila', value: dashboard?.pending_submissions_count ?? 0 },
    { label: 'Torneios', value: totals.tournaments ?? 0 },
    { label: 'Partidas', value: totals.matches ?? 0 },
    { label: 'Vídeos 9:16', value: totals.moments ?? 0 },
  ];

  return el(
    'div',
    { className: 'admin-stats-grid' },
    cards.map((c) =>
      el('div', { className: 'card stat-box' }, [
        el('span', { className: 'text-xs text-muted', text: c.label }),
        el('span', { className: 'stat-box__value', text: String(c.value) }),
      ]),
    ),
  );
}

export async function renderAdminDashboardPage({ container, navigate }) {
  const pageWrap = el('div', { className: 'container' });
  container.appendChild(pageWrap);

  if (!getAdminToken()) {
    navigate('/admin/login', { replace: true });
    return;
  }

  pageWrap.appendChild(el('div', { className: 'skeleton', style: 'min-height:180px;' }));

  let adminUser;
  let dashboardData;

  try {
    const [meRes, dashRes] = await Promise.all([
      api.get('/admin/auth/me', { auth: true }),
      api.get('/admin/dashboard', { auth: true }),
    ]);
    adminUser = meRes.data;
    dashboardData = dashRes.data;
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      clearAdminToken();
      showToast('Sessão expirada. Faça login novamente.', 'error');
      navigate('/admin/login', { replace: true });
      return;
    }
    clearNode(pageWrap);
    showToast(error.message || 'Erro ao carregar painel administrativo.', 'error');
    return;
  }

  let activeTab = 'queue';
  const queueState = {
    status: 'pending',
    submissionType: '',
    dataOrigin: '',
  };

  const tabContentSlot = el('div');
  const dashboardHeaderSlot = el('div');

  async function refreshDashboardSummary() {
    try {
      const { data } = await api.get('/admin/dashboard', { auth: true });
      dashboardData = data;
      renderTopSection();
    } catch {
      // Non-fatal refresh error
    }
  }

  function renderTopSection() {
    clearNode(dashboardHeaderSlot);
    dashboardHeaderSlot.appendChild(
      el('div', { className: 'section-header', style: 'flex-wrap:wrap;' }, [
        el('div', {}, [
          el('h1', { className: 'section-title', text: 'Painel de Curadoria' }),
          el('span', { className: 'mono text-xs text-muted', text: adminUser.email }),
        ]),
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Sair',
          onClick: async () => {
            await api.post('/admin/auth/logout', {}, { auth: true }).catch(() => {});
            clearAdminToken();
            showToast('Sessão encerrada.', 'info');
            navigate('/admin/login', { replace: true });
          },
        }),
      ]),
    );

    const staleAlert = renderStaleLiveAlert(dashboardData?.stale_live_matches || []);
    if (staleAlert) dashboardHeaderSlot.appendChild(staleAlert);
    dashboardHeaderSlot.appendChild(renderStatsGrid(dashboardData));
  }

  async function renderQueueTab() {
    clearNode(tabContentSlot);

    const filterRow = el(
      'div',
      {
        className: 'form-grid-2',
        style: 'margin-bottom:1rem;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));',
      },
      [
        el(
          'select',
          {
            className: 'select',
            'aria-label': 'Filtrar por status',
            onChange: (e) => {
              queueState.status = e.target.value;
              loadSubmissions();
            },
          },
          STATUS_FILTER_OPTIONS.map((o) =>
            el('option', { value: o.value, selected: o.value === queueState.status, text: o.label }),
          ),
        ),
        el(
          'select',
          {
            className: 'select',
            'aria-label': 'Filtrar por tipo',
            onChange: (e) => {
              queueState.submissionType = e.target.value;
              loadSubmissions();
            },
          },
          TYPE_FILTER_OPTIONS.map((o) =>
            el('option', {
              value: o.value,
              selected: o.value === queueState.submissionType,
              text: o.label,
            }),
          ),
        ),
        el(
          'select',
          {
            className: 'select',
            'aria-label': 'Filtrar por origem do dado',
            onChange: (e) => {
              queueState.dataOrigin = e.target.value;
              loadSubmissions();
            },
          },
          ORIGIN_FILTER_OPTIONS.map((o) =>
            el('option', {
              value: o.value,
              selected: o.value === queueState.dataOrigin,
              text: o.label,
            }),
          ),
        ),
      ],
    );

    const listSlot = el('div', { className: 'form-stack', style: 'gap:0.75rem;' });
    tabContentSlot.appendChild(filterRow);
    tabContentSlot.appendChild(listSlot);

    async function loadSubmissions() {
      clearNode(listSlot);
      listSlot.appendChild(el('div', { className: 'skeleton', style: 'min-height:100px;' }));

      try {
        const { data } = await api.get('/admin/submissions', {
          auth: true,
          query: {
            status: queueState.status || undefined,
            submissionType: queueState.submissionType || undefined,
            dataOrigin: queueState.dataOrigin || undefined,
          },
        });

        clearNode(listSlot);
        const items = data || [];
        if (items.length === 0) {
          listSlot.appendChild(
            el('div', { className: 'card empty-state' }, [
              el('strong', { text: 'Nenhuma submissão encontrada para este filtro' }),
              el('p', {
                className: 'text-sm text-muted',
                text: 'Novos envios da comunidade e capturas do Radar de Perfis aparecerão aqui como Pendentes.',
              }),
            ]),
          );
          return;
        }

        for (const item of items) {
          const summary = buildVisualSubmissionSummary(item);

          listSlot.appendChild(
            el('article', { className: 'card queue-card' }, [
              el('div', { className: 'queue-card__top' }, [
                el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;' }, [
                  el('span', { className: 'badge', text: getShortSubmissionTypeLabel(item.submission_type) }),
                  createStatusBadge(item.status),
                  el('span', { className: 'badge', text: getSubmissionOriginBadgeText(item) }),
                  item.has_proof_image
                    ? el('span', { className: 'badge', text: 'Print anexado' })
                    : null,
                ]),
                el('span', {
                  className: 'mono text-xs text-subtle',
                  text: formatDateTime(item.created_at),
                }),
              ]),

              el('div', { className: 'queue-card__body' }, [
                summary.thumbUrl
                  ? el('img', {
                      src: summary.thumbUrl,
                      alt: summary.headline,
                      className: 'queue-card__thumb',
                      loading: 'lazy',
                    })
                  : null,
                el('div', { className: 'queue-card__text' }, [
                  el('strong', { className: 'queue-card__title', text: summary.headline }),
                  summary.metaLine
                    ? el('span', { className: 'text-xs text-muted', text: summary.metaLine })
                    : null,
                  summary.excerpt
                    ? el('p', { className: 'text-xs text-subtle queue-card__excerpt', text: summary.excerpt })
                    : null,
                ]),
                el('div', { className: 'queue-card__action' }, [
                  el('button', {
                    type: 'button',
                    className:
                      item.status === 'pending'
                        ? 'btn btn--primary btn--sm'
                        : 'btn btn--secondary btn--sm',
                    text: item.status === 'pending' ? 'Revisar e aprovar' : 'Ver detalhes',
                    onClick: () =>
                      openAdminApprovalModal(item.id, {
                        onSaved: loadSubmissions,
                        onResolved: async () => {
                          await Promise.all([loadSubmissions(), refreshDashboardSummary()]);
                        },
                      }),
                  }),
                ]),
              ]),
            ]),
          );
        }
      } catch (error) {
        clearNode(listSlot);
        showToast(error.message || 'Erro ao carregar fila de submissões.', 'error');
      }
    }

    await loadSubmissions();
  }

  async function renderPublishedMomentsTab() {
    await mountAdminPublishedMomentsPanel(tabContentSlot, {
      onMutated: refreshDashboardSummary,
    });
  }

  async function renderRadarTab() {
    await mountAdminRadarPanel(tabContentSlot, {
      onQueueUpdated: refreshDashboardSummary,
    });
  }

  async function renderSocialFactoryTab() {
    await mountAdminSocialFactoryPanel(tabContentSlot);
  }

  async function renderTournamentsArchiveTab() {
    await mountAdminTournamentsArchivePanel(tabContentSlot, {
      onMutated: refreshDashboardSummary,
    });
  }

  async function renderEditorialTab(initialSection = 'tournaments') {
    await mountAdminEditorialPanel(tabContentSlot, {
      initialSection,
      onMutated: refreshDashboardSummary,
    });
  }

  const tabsBar = el('div', { className: 'tabs', role: 'tablist' });

  function renderTabs() {
    clearNode(tabsBar);
    const defs = [
      { id: 'queue', label: 'Fila de Curadoria' },
      { id: 'moments', label: 'Vídeos publicados' },
      { id: 'tournaments_archive', label: 'Torneios & Acervo' },
      { id: 'radar', label: 'Radar de Perfis' },
      { id: 'social', label: 'Fábrica Social' },
      { id: 'editorial', label: 'Gestão Editorial' },
    ];
    for (const def of defs) {
      const isCurrent = def.id === activeTab;
      tabsBar.appendChild(
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(isCurrent),
          className: `tab ${isCurrent ? 'tab--active' : ''}`.trim(),
          text: def.label,
          onClick: () => {
            if (activeTab === def.id) return;
            activeTab = def.id;
            renderTabs();
            if (activeTab === 'queue') renderQueueTab();
            else if (activeTab === 'moments') renderPublishedMomentsTab();
            else if (activeTab === 'tournaments_archive') renderTournamentsArchiveTab();
            else if (activeTab === 'radar') renderRadarTab();
            else if (activeTab === 'social') renderSocialFactoryTab();
            else renderEditorialTab();
          },
        }),
      );
    }
  }

  clearNode(pageWrap);
  pageWrap.appendChild(dashboardHeaderSlot);
  pageWrap.appendChild(tabsBar);
  pageWrap.appendChild(tabContentSlot);

  renderTopSection();
  renderTabs();
  await renderQueueTab();
}
