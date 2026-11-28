import {
  MOMENT_CARD_SIZE_OPTIONS,
  MOMENT_CONTENT_TYPE_OPTIONS,
} from '../config.js';
import {
  api,
  clearAdminToken,
  getAdminToken,
} from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatDateTime,
  getDataOriginLabel,
  getRejectionReasonLabel,
  getSubmissionTypeLabel,
} from '../utils/formatters.js';
import { showToast } from '../components/toast.js';
import { mountAdminEditorialPanel } from '../components/adminEditorialPanel.js';
import { mountAdminPublishedMomentsPanel } from '../components/adminPublishedMomentsPanel.js';

const STATUS_FILTER_OPTIONS = Object.freeze([
  { value: 'pending', label: 'Pendentes' },
  { value: 'approved', label: 'Aprovadas' },
  { value: 'rejected', label: 'Rejeitadas' },
  { value: '', label: 'Todos os status' },
]);

const TYPE_FILTER_OPTIONS = Object.freeze([
  { value: '', label: 'Todos os tipos' },
  { value: 'match_result', label: 'Resultado de Partida' },
  { value: 'moment', label: 'Vídeo / Lance 9:16' },
  { value: 'tournament', label: 'Torneio' },
  { value: 'player', label: 'Jogador' },
  { value: 'creator', label: 'Canal / Influenciador' },
  { value: 'venue', label: 'Ginásio' },
]);

const ORIGIN_FILTER_OPTIONS = Object.freeze([
  { value: '', label: 'Todas as origens' },
  { value: 'community_submission', label: 'Submissão Comunitária' },
  { value: 'manual_curation', label: 'Curadoria Manual' },
  { value: 'automated_scraper', label: 'Coleta Automatizada' },
  { value: 'ai_extraction', label: 'Extração IA' },
]);

const REJECTION_OPTIONS = Object.freeze([
  'unreadable_or_insufficient_proof',
  'broken_or_expired_link',
  'duplicate_submission',
  'conflicts_with_official_source',
  'out_of_scope',
]);

function createStatusBadge(status) {
  if (status === 'approved') return el('span', { className: 'badge badge--success', text: 'Aprovada' });
  if (status === 'rejected') return el('span', { className: 'badge badge--danger', text: 'Rejeitada' });
  return el('span', { className: 'badge badge--warning', text: 'Pendente' });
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
    selectedId: null,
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

    const filterRow = el('div', { className: 'form-grid-2', style: 'margin-bottom:1rem;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));' }, [
      el(
        'select',
        {
          className: 'select',
          'aria-label': 'Filtrar por status',
          onChange: (e) => {
            queueState.status = e.target.value;
            queueState.selectedId = null;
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
            queueState.selectedId = null;
            loadSubmissions();
          },
        },
        TYPE_FILTER_OPTIONS.map((o) =>
          el('option', { value: o.value, selected: o.value === queueState.submissionType, text: o.label }),
        ),
      ),
      el(
        'select',
        {
          className: 'select',
          'aria-label': 'Filtrar por origem do dado',
          onChange: (e) => {
            queueState.dataOrigin = e.target.value;
            queueState.selectedId = null;
            loadSubmissions();
          },
        },
        ORIGIN_FILTER_OPTIONS.map((o) =>
          el('option', { value: o.value, selected: o.value === queueState.dataOrigin, text: o.label }),
        ),
      ),
    ]);

    const listSlot = el('div', { className: 'form-stack' });
    const inspectorSlot = el('div', { style: 'margin-top:1rem;' });

    tabContentSlot.appendChild(filterRow);
    tabContentSlot.appendChild(listSlot);
    tabContentSlot.appendChild(inspectorSlot);

    async function loadInspector(id) {
      clearNode(inspectorSlot);
      inspectorSlot.appendChild(el('div', { className: 'skeleton', style: 'min-height:180px;' }));

      try {
        const { data: sub } = await api.get(`/admin/submissions/${id}`, { auth: true });
        clearNode(inspectorSlot);

        const payloadTextarea = el('textarea', {
          className: 'textarea mono',
          style: 'min-height:150px;',
          text: JSON.stringify(sub.payload || {}, null, 2),
        });
        payloadTextarea.value = JSON.stringify(sub.payload || {}, null, 2);

        // Quick Bento format controls when reviewing a 'moment' submission
        let momentFormatPanel = null;
        if (sub.submission_type === 'moment') {
          const initialPayload = sub.payload || {};
          const syncMomentFieldToJson = (fieldKey, fieldValue) => {
            try {
              const current = JSON.parse(payloadTextarea.value || '{}');
              current[fieldKey] = fieldValue;
              payloadTextarea.value = JSON.stringify(current, null, 2);
            } catch {
              // Keep textarea as-is if user is mid-edit with invalid JSON
            }
          };

          const contentTypeSelect = el(
            'select',
            {
              className: 'select',
              onChange: (e) => syncMomentFieldToJson('content_type', e.target.value),
            },
            MOMENT_CONTENT_TYPE_OPTIONS.map((opt) =>
              el('option', {
                value: opt.value,
                selected: opt.value === (initialPayload.content_type || 'reel'),
                text: opt.label,
              }),
            ),
          );

          const cardSizeSelect = el(
            'select',
            {
              className: 'select mono',
              onChange: (e) => syncMomentFieldToJson('card_size', e.target.value),
            },
            MOMENT_CARD_SIZE_OPTIONS.map((opt) =>
              el('option', {
                value: opt.value,
                selected: opt.value === (initialPayload.card_size || '9:16'),
                text: opt.label,
              }),
            ),
          );

          const isLiveCheckbox = el('input', {
            type: 'checkbox',
            onChange: (e) => syncMomentFieldToJson('is_live', e.target.checked),
          });
          isLiveCheckbox.checked = Boolean(initialPayload.is_live);

          momentFormatPanel = el(
            'div',
            { className: 'card form-stack', style: 'padding:0.85rem;background-color:#09090B;gap:0.65rem;' },
            [
              el('span', {
                className: 'field__label',
                text: 'Formato no Mosaico Bento (detectado automaticamente — editável antes de aprovar)',
              }),
              el('div', { className: 'form-grid-2' }, [
                el('label', { className: 'field' }, [
                  el('span', { className: 'field__label', text: 'Tipo de conteúdo (content_type)' }),
                  contentTypeSelect,
                ]),
                el('label', { className: 'field' }, [
                  el('span', { className: 'field__label', text: 'Proporção do card (card_size)' }),
                  cardSizeSelect,
                ]),
              ]),
              el(
                'label',
                { style: 'display:flex;align-items:center;gap:0.45rem;font-size:0.82rem;cursor:pointer;' },
                [
                  isLiveCheckbox,
                  el('span', {
                    text: 'Ativar como transmissão LIVE condicional no mosaico (is_live)',
                  }),
                ],
              ),
            ],
          );
        }

        const notesInput = el('input', {
          type: 'text',
          className: 'input',
          value: sub.reviewer_notes || '',
          placeholder: 'Observação interna da curadoria (opcional)',
        });

        const targetIdInput = el('input', {
          type: 'text',
          className: 'input mono',
          placeholder: 'UUID existente para atualizar em vez de criar novo (opcional)',
        });

        const rejectionSelect = el(
          'select',
          { className: 'select', 'aria-label': 'Motivo padronizado de rejeição' },
          REJECTION_OPTIONS.map((code) =>
            el('option', { value: code, text: getRejectionReasonLabel(code) }),
          ),
        );

        const proofUrlSafe = safeUrl(sub.proof_url);
        const signedProofSafe = safeUrl(sub.proof_image_signed_url);

        const detailCard = el('div', { className: 'card submission-item' }, [
          el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
            el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;' }, [
              el('span', { className: 'badge', text: getSubmissionTypeLabel(sub.submission_type) }),
              createStatusBadge(sub.status),
              el('span', { className: 'badge', text: `Origem: ${getDataOriginLabel(sub.data_origin)}` }),
            ]),
            el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Fechar revisão',
              onClick: () => clearNode(inspectorSlot),
            }),
          ]),

          el('div', { className: 'text-xs text-muted' }, [
            el('span', { className: 'mono', text: `ID: ${sub.id} · Enviado em ${formatDateTime(sub.created_at)}` }),
          ]),

          sub.contributor_name || sub.contributor_contact
            ? el('div', { className: 'card', style: 'padding:0.75rem;background-color:#09090B;' }, [
                el('span', { className: 'text-xs text-subtle', text: 'Dados privados do colaborador (RN02)' }),
                el('p', {
                  className: 'text-sm',
                  style: 'margin-top:0.2rem;',
                  text: [sub.contributor_name, sub.contributor_contact].filter(Boolean).join(' · '),
                }),
              ])
            : null,

          el('div', { className: 'form-stack', style: 'gap:0.5rem;' }, [
            el('span', { className: 'field__label', text: 'Comprovante / Prova enviada' }),
            proofUrlSafe
              ? el('a', {
                  href: proofUrlSafe,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  className: 'btn btn--secondary btn--sm',
                  style: 'align-self:flex-start;',
                  text: `Abrir link de prova: ${proofUrlSafe}`,
                })
              : null,
            signedProofSafe
              ? el('div', { className: 'form-stack', style: 'gap:0.4rem;' }, [
                  el('span', {
                    className: 'text-xs text-subtle',
                    text: 'Print privado carregado via Signed URL temporária (expira em 5 min):',
                  }),
                  el('img', {
                    src: signedProofSafe,
                    alt: 'Print de prova enviado pelo colaborador',
                    className: 'proof-preview-img',
                  }),
                ])
              : null,
          ]),

          momentFormatPanel,

          el('label', { className: 'field' }, [
            el('span', { className: 'field__label', text: 'Payload JSON (editável para normalização antes de aprovar)' }),
            payloadTextarea,
          ]),

          el('div', { className: 'form-grid-2' }, [
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: 'Observação do curador' }),
              notesInput,
            ]),
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: 'ID do registro alvo (opcional)' }),
              targetIdInput,
            ]),
          ]),

          sub.status === 'pending'
            ? el('div', { className: 'form-stack', style: 'gap:0.75rem;padding-top:0.5rem;border-top:1px solid #242429;' }, [
                el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.5rem;' }, [
                  el('button', {
                    type: 'button',
                    className: 'btn btn--secondary btn--sm',
                    text: 'Salvar ajustes',
                    onClick: async () => {
                      let parsedPayload;
                      try {
                        parsedPayload = JSON.parse(payloadTextarea.value);
                      } catch {
                        showToast('JSON do payload inválido.', 'error');
                        return;
                      }
                      try {
                        await api.patch(
                          `/admin/submissions/${sub.id}`,
                          { payload: parsedPayload, reviewer_notes: notesInput.value.trim() || null },
                          { auth: true },
                        );
                        showToast('Ajustes salvos na submissão.', 'success');
                        loadSubmissions();
                      } catch (err) {
                        showToast(err.message, 'error');
                      }
                    },
                  }),
                  el('button', {
                    type: 'button',
                    className: 'btn btn--primary btn--sm',
                    text: 'Aprovar e publicar',
                    onClick: async () => {
                      let parsedPayload;
                      try {
                        parsedPayload = JSON.parse(payloadTextarea.value);
                      } catch {
                        showToast('JSON do payload inválido.', 'error');
                        return;
                      }
                      const body = {
                        normalized_payload: parsedPayload,
                        reviewer_notes: notesInput.value.trim() || null,
                      };
                      if (targetIdInput.value.trim()) {
                        body.target_entity_id = targetIdInput.value.trim();
                      }
                      try {
                        await api.post(`/admin/submissions/${sub.id}/approve`, body, { auth: true });
                        showToast('Submissão aprovada e publicada no portal!', 'success');
                        clearNode(inspectorSlot);
                        await Promise.all([loadSubmissions(), refreshDashboardSummary()]);
                      } catch (err) {
                        showToast(err.message, 'error');
                      }
                    },
                  }),
                ]),
                el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;' }, [
                  el('div', { style: 'flex:1;min-width:220px;' }, [rejectionSelect]),
                  el('button', {
                    type: 'button',
                    className: 'btn btn--danger btn--sm',
                    text: 'Rejeitar com motivo',
                    onClick: async () => {
                      try {
                        await api.post(
                          `/admin/submissions/${sub.id}/reject`,
                          {
                            rejection_reason: rejectionSelect.value,
                            reviewer_notes: notesInput.value.trim() || null,
                          },
                          { auth: true },
                        );
                        showToast('Submissão rejeitada.', 'info');
                        clearNode(inspectorSlot);
                        await Promise.all([loadSubmissions(), refreshDashboardSummary()]);
                      } catch (err) {
                        showToast(err.message, 'error');
                      }
                    },
                  }),
                ]),
              ])
            : el('div', { className: 'text-xs text-muted' }, [
                sub.rejection_reason
                  ? el('span', { text: `Motivo da rejeição: ${getRejectionReasonLabel(sub.rejection_reason)}` })
                  : el('span', { text: `Publicado como ${sub.published_entity_type || 'registro'} (${sub.published_entity_id || '—'})` }),
              ]),
        ]);

        inspectorSlot.appendChild(detailCard);
      } catch (error) {
        clearNode(inspectorSlot);
        showToast(error.message || 'Erro ao carregar detalhe da submissão.', 'error');
      }
    }

    async function loadSubmissions() {
      clearNode(listSlot);
      listSlot.appendChild(el('div', { className: 'skeleton', style: 'min-height:90px;' }));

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
              el('p', {
                className: 'text-sm text-muted',
                text: 'Nenhuma submissão encontrada para os filtros selecionados.',
              }),
            ]),
          );
          return;
        }

        for (const item of items) {
          listSlot.appendChild(
            el('div', { className: 'card submission-item' }, [
              el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
                el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;' }, [
                  el('span', { className: 'badge', text: getSubmissionTypeLabel(item.submission_type) }),
                  createStatusBadge(item.status),
                  el('span', { className: 'badge', text: getDataOriginLabel(item.data_origin) }),
                  item.has_proof_image
                    ? el('span', { className: 'badge', text: 'Print privado' })
                    : null,
                  item.proof_url
                    ? el('span', { className: 'badge', text: 'Link de prova' })
                    : null,
                ]),
                el('span', { className: 'mono text-xs text-subtle', text: formatDateTime(item.created_at) }),
              ]),
              el('pre', {
                className: 'submission-payload-pre',
                text: JSON.stringify(item.payload || {}, null, 2),
              }),
              el('div', { style: 'display:flex;justify-content:flex-end;' }, [
                el('button', {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  text: 'Inspecionar prova e revisar',
                  onClick: () => {
                    queueState.selectedId = item.id;
                    loadInspector(item.id);
                  },
                }),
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
