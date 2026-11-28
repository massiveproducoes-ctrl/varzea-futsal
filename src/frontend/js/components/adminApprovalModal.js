import {
  BRAZILIAN_STATE_CODES,
  MOMENT_CARD_SIZE_OPTIONS,
  MOMENT_CATEGORY_OPTIONS,
  MOMENT_CONTENT_TYPE_OPTIONS,
} from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  formatDateTime,
  getDataOriginLabel,
  getRejectionReasonLabel,
  getSubmissionTypeLabel,
} from '../utils/formatters.js';
import { showToast } from './toast.js';

const REJECTION_OPTIONS = Object.freeze([
  'unreadable_or_insufficient_proof',
  'broken_or_expired_link',
  'duplicate_submission',
  'conflicts_with_official_source',
  'out_of_scope',
]);

let activeModalCleanup = null;

export function closeAdminApprovalModal() {
  if (typeof activeModalCleanup === 'function') {
    activeModalCleanup();
    activeModalCleanup = null;
  }
  const root = document.getElementById('modal-root');
  if (root) clearNode(root);
}

export function getSubmissionOriginBadgeText(sub) {
  const radarHandle = sub?.payload?.radar_handle;
  if (radarHandle) {
    return `Radar: ${radarHandle}`;
  }
  if (sub?.data_origin === 'automated_scraper' && sub?.contributor_name) {
    return sub.contributor_name;
  }
  return getDataOriginLabel(sub?.data_origin);
}

export function getShortSubmissionTypeLabel(type) {
  if (type === 'moment') return 'Lance';
  return getSubmissionTypeLabel(type);
}

function makeStatusBadge(status) {
  if (status === 'approved') return el('span', { className: 'badge badge--success', text: 'Aprovada' });
  if (status === 'rejected') return el('span', { className: 'badge badge--danger', text: 'Rejeitada' });
  return el('span', { className: 'badge badge--warning', text: 'Pendente' });
}

function ufSelectOptions() {
  return [
    { value: '', label: 'Não informada' },
    ...BRAZILIAN_STATE_CODES.map((uf) => ({ value: uf, label: uf })),
  ];
}

function makeSelect(options, selectedValue, onChange, { mono = false } = {}) {
  return el(
    'select',
    {
      className: `select ${mono ? 'mono' : ''}`.trim(),
      onChange: (e) => onChange(e.target.value),
    },
    options.map((opt) =>
      el('option', {
        value: opt.value,
        selected: String(opt.value) === String(selectedValue ?? ''),
        text: opt.label,
      }),
    ),
  );
}

function makeField(label, control) {
  return el('label', { className: 'field' }, [
    el('span', { className: 'field__label', text: label }),
    control,
  ]);
}

function looksLikeVideoUrl(url) {
  return /(instagram\.com\/(reel|reels|p|tv)\/|youtube\.com\/(shorts|watch)|youtu\.be\/|tiktok\.com\/)/i.test(
    String(url || ''),
  );
}

function cleanOptional(val) {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed === '' ? null : trimmed;
}

export async function openAdminApprovalModal(
  submissionId,
  { onResolved = null, onSaved = null } = {},
) {
  const root = document.getElementById('modal-root');
  if (!root || !submissionId) return;

  closeAdminApprovalModal();

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      closeAdminApprovalModal();
    }
  };
  document.addEventListener('keydown', handleKeyDown);
  activeModalCleanup = () => {
    document.removeEventListener('keydown', handleKeyDown);
  };

  // Loading modal shell immediately so user gets instant visual feedback
  const loadingSheet = el('div', { className: 'admin-modal__sheet', role: 'dialog', 'aria-modal': 'true' }, [
    el('div', { className: 'admin-modal__header' }, [
      el('strong', { text: 'Carregando inspeção...' }),
      el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        'aria-label': 'Fechar modal',
        text: '✕',
        onClick: closeAdminApprovalModal,
      }),
    ]),
    el('div', { className: 'admin-modal__body' }, [
      el('div', { className: 'skeleton', style: 'min-height:240px;' }),
    ]),
  ]);

  const loadingBackdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      onClick: (e) => {
        if (e.target === loadingBackdrop) closeAdminApprovalModal();
      },
    },
    [loadingSheet],
  );
  clearNode(root);
  root.appendChild(loadingBackdrop);

  let sub;
  let tournamentsList = [];
  try {
    const [subRes, tourRes] = await Promise.all([
      api.get(`/admin/submissions/${submissionId}`, { auth: true }),
      api.get('/admin/tournaments', { auth: true, query: { limit: 100 } }).catch(() => ({ data: [] })),
    ]);
    sub = subRes.data;
    tournamentsList = tourRes.data || [];
  } catch (error) {
    closeAdminApprovalModal();
    showToast(error.message || 'Erro ao carregar detalhe da submissão.', 'error');
    return;
  }

  // Mutable working copy of payload synchronized with visual fields & optional advanced JSON
  const workingPayload = { ...(sub.payload || {}) };
  let jsonDirty = false;

  const jsonTextarea = el('textarea', {
    className: 'textarea mono',
    style: 'min-height:140px;font-size:0.75rem;',
  });
  jsonTextarea.value = JSON.stringify(workingPayload, null, 2);
  jsonTextarea.addEventListener('input', () => {
    jsonDirty = true;
  });

  function setPayloadField(key, value, { keepEmpty = false } = {}) {
    if (!keepEmpty && (value === '' || value === null || value === undefined)) {
      delete workingPayload[key];
    } else {
      workingPayload[key] = value;
    }
    jsonTextarea.value = JSON.stringify(workingPayload, null, 2);
    jsonDirty = false;
  }

  function getFinalPayload() {
    if (jsonDirty) {
      return JSON.parse(jsonTextarea.value);
    }
    return { ...workingPayload };
  }

  // Build visual form tailored to submission_type
  const visualFormGrid = el('div', { className: 'form-stack', style: 'gap:0.85rem;' });
  const type = sub.submission_type;

  if (type === 'moment') {
    const categories = MOMENT_CATEGORY_OPTIONS.filter((c) => c.value !== 'all');
    const isLiveCheckbox = el('input', {
      type: 'checkbox',
      onChange: (e) => setPayloadField('is_live', e.target.checked, { keepEmpty: true }),
    });
    isLiveCheckbox.checked = Boolean(workingPayload.is_live);

    visualFormGrid.appendChild(
      el('div', { className: 'form-grid-2' }, [
        makeField(
          'Título do lance *',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.title || '',
            onInput: (e) => setPayloadField('title', e.target.value.trim()),
          }),
        ),
        makeField(
          'Categoria',
          makeSelect(categories, workingPayload.category || 'goals', (val) =>
            setPayloadField('category', val),
          ),
        ),
        makeField(
          'Link original do vídeo *',
          el('input', {
            type: 'url',
            className: 'input mono',
            value: workingPayload.external_url || '',
            onInput: (e) => setPayloadField('external_url', e.target.value.trim()),
          }),
        ),
        makeField(
          'Autor / Canal (crédito)',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.creator_name || '',
            placeholder: 'Ex.: Pará Futsal TV',
            onInput: (e) => setPayloadField('creator_name', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Cidade',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.city || '',
            placeholder: 'Ex.: Belém',
            onInput: (e) => setPayloadField('city', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Estado (UF)',
          makeSelect(ufSelectOptions(), workingPayload.state_code || '', (val) =>
            setPayloadField('state_code', cleanOptional(val)),
            { mono: true },
          ),
        ),
      ]),
    );

    const tournamentOptionsList = [
      { value: '', label: 'Nenhum torneio vinculado' },
      ...tournamentsList.map((t) => ({
        value: t.id,
        label: `${t.name} (${t.season_year || t.edition || ''}) · ${t.city}/${t.state_code}`,
      })),
    ];

    visualFormGrid.appendChild(
      makeField(
        'Vincular ao Torneio (tournament_id)',
        makeSelect(tournamentOptionsList, workingPayload.tournament_id || '', (val) =>
          // Empty option = explicit null so it overrides any tournament_id from the original submission
          setPayloadField('tournament_id', cleanOptional(val), { keepEmpty: true }),
        ),
      ),
    );

    visualFormGrid.appendChild(
      makeField(
        'Detalhes / Legenda',
        el('textarea', {
          className: 'textarea',
          style: 'min-height:70px;',
          text: workingPayload.context || workingPayload.description || '',
          onInput: (e) => setPayloadField('context', cleanOptional(e.target.value)),
        }),
      ),
    );

    visualFormGrid.appendChild(
      el('div', { className: 'card form-stack', style: 'padding:0.85rem;background-color:#09090B;gap:0.65rem;' }, [
        el('span', { className: 'field__label', text: 'Configuração no Mosaico Bento' }),
        el('div', { className: 'form-grid-2' }, [
          makeField(
            'Tipo de conteúdo (content_type)',
            makeSelect(
              MOMENT_CONTENT_TYPE_OPTIONS,
              workingPayload.content_type || 'reel',
              (val) => setPayloadField('content_type', val),
            ),
          ),
          makeField(
            'Proporção do card (card_size)',
            makeSelect(
              MOMENT_CARD_SIZE_OPTIONS,
              workingPayload.card_size || '9:16',
              (val) => setPayloadField('card_size', val),
              { mono: true },
            ),
          ),
        ]),
        el(
          'label',
          { style: 'display:flex;align-items:center;gap:0.5rem;font-size:0.82rem;cursor:pointer;' },
          [
            isLiveCheckbox,
            el('span', { text: 'Ativar como transmissão LIVE condicional na Home (is_live)' }),
          ],
        ),
      ]),
    );
  } else if (type === 'tournament') {
    visualFormGrid.appendChild(
      el('div', { className: 'form-grid-2' }, [
        makeField(
          'Nome do torneio *',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.name || '',
            onInput: (e) => setPayloadField('name', e.target.value.trim()),
          }),
        ),
        makeField(
          'Edição / Ano',
          el('input', {
            type: 'text',
            className: 'input mono',
            value: workingPayload.edition || '',
            onInput: (e) => setPayloadField('edition', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Cidade',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.city || '',
            onInput: (e) => setPayloadField('city', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Estado (UF)',
          makeSelect(ufSelectOptions(), workingPayload.state_code || '', (val) =>
            setPayloadField('state_code', cleanOptional(val)),
            { mono: true },
          ),
        ),
        makeField(
          'Data de início',
          el('input', {
            type: 'date',
            className: 'input mono',
            value: workingPayload.start_date || '',
            onInput: (e) => setPayloadField('start_date', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Status',
          makeSelect(
            [
              { value: 'scheduled', label: 'Previsto' },
              { value: 'ongoing', label: 'Em andamento' },
              { value: 'finished', label: 'Encerrado' },
            ],
            workingPayload.status || 'scheduled',
            (val) => setPayloadField('status', val),
          ),
        ),
      ]),
    );
    visualFormGrid.appendChild(
      makeField(
        'Descrição / Detalhes',
        el('textarea', {
          className: 'textarea',
          style: 'min-height:70px;',
          text: workingPayload.description || '',
          onInput: (e) => setPayloadField('description', cleanOptional(e.target.value)),
        }),
      ),
    );
  } else if (type === 'match_result') {
    visualFormGrid.appendChild(
      el('div', { className: 'form-grid-2' }, [
        makeField(
          'Torneio / Competição',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.tournament_name || '',
            onInput: (e) => setPayloadField('tournament_name', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Estado (UF)',
          makeSelect(ufSelectOptions(), workingPayload.state_code || workingPayload.fallback_state_code || '', (val) =>
            setPayloadField('state_code', cleanOptional(val)),
            { mono: true },
          ),
        ),
        makeField(
          'Equipe mandante',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.home_team || '',
            onInput: (e) => setPayloadField('home_team', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Equipe visitante',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.away_team || '',
            onInput: (e) => setPayloadField('away_team', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Placar mandante',
          el('input', {
            type: 'number',
            min: '0',
            className: 'input mono',
            value: workingPayload.home_score ?? '',
            onInput: (e) =>
              setPayloadField('home_score', e.target.value === '' ? null : Number(e.target.value)),
          }),
        ),
        makeField(
          'Placar visitante',
          el('input', {
            type: 'number',
            min: '0',
            className: 'input mono',
            value: workingPayload.away_score ?? '',
            onInput: (e) =>
              setPayloadField('away_score', e.target.value === '' ? null : Number(e.target.value)),
          }),
        ),
      ]),
    );
    visualFormGrid.appendChild(
      makeField(
        'Resumo / Detalhes da partida',
        el('textarea', {
          className: 'textarea',
          style: 'min-height:70px;',
          text: workingPayload.summary_notes || workingPayload.notes || '',
          onInput: (e) => setPayloadField('summary_notes', cleanOptional(e.target.value)),
        }),
      ),
    );
  } else {
    // player, creator, venue generic visual form
    const nameKey = type === 'player' ? 'nickname' : 'name';
    visualFormGrid.appendChild(
      el('div', { className: 'form-grid-2' }, [
        makeField(
          type === 'player' ? 'Apelido' : 'Nome',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload[nameKey] || workingPayload.name || '',
            onInput: (e) => setPayloadField(nameKey, e.target.value.trim()),
          }),
        ),
        makeField(
          type === 'player' ? 'Nome completo' : type === 'creator' ? '@Handle' : 'Bairro',
          el('input', {
            type: 'text',
            className: 'input',
            value:
              workingPayload.full_name ||
              workingPayload.handle ||
              workingPayload.neighborhood ||
              '',
            onInput: (e) => {
              const targetKey =
                type === 'player'
                  ? 'full_name'
                  : type === 'creator'
                    ? 'handle'
                    : 'neighborhood';
              setPayloadField(targetKey, cleanOptional(e.target.value));
            },
          }),
        ),
        makeField(
          'Cidade',
          el('input', {
            type: 'text',
            className: 'input',
            value: workingPayload.city || '',
            onInput: (e) => setPayloadField('city', cleanOptional(e.target.value)),
          }),
        ),
        makeField(
          'Estado (UF)',
          makeSelect(ufSelectOptions(), workingPayload.state_code || '', (val) =>
            setPayloadField('state_code', cleanOptional(val)),
            { mono: true },
          ),
        ),
      ]),
    );
    visualFormGrid.appendChild(
      makeField(
        'Detalhes / Descrição',
        el('textarea', {
          className: 'textarea',
          style: 'min-height:70px;',
          text: workingPayload.bio || workingPayload.description || workingPayload.notes || '',
          onInput: (e) =>
            setPayloadField(type === 'venue' ? 'notes' : 'bio', cleanOptional(e.target.value)),
        }),
      ),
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

  const proofUrlSafe = safeUrl(sub.proof_url) || safeUrl(workingPayload.external_url);
  const signedProofSafe = safeUrl(sub.proof_image_signed_url);
  const previewThumbSafe = safeUrl(workingPayload.thumbnail_url);

  const header = el('div', { className: 'admin-modal__header' }, [
    el('div', { style: 'display:flex;flex-direction:column;gap:0.3rem;min-width:0;' }, [
      el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;' }, [
        el('span', { className: 'badge', text: getShortSubmissionTypeLabel(sub.submission_type) }),
        makeStatusBadge(sub.status),
        el('span', { className: 'badge', text: getSubmissionOriginBadgeText(sub) }),
      ]),
      el('span', {
        className: 'mono text-xs text-muted truncate',
        text: `ID: ${sub.id} · Enviado em ${formatDateTime(sub.created_at)}`,
      }),
    ]),
    el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      'aria-label': 'Fechar modal',
      text: '✕',
      onClick: closeAdminApprovalModal,
    }),
  ]);

  const body = el('div', { className: 'admin-modal__body form-stack' }, [
    sub.contributor_name || sub.contributor_contact
      ? el('div', { className: 'card', style: 'padding:0.75rem;background-color:#09090B;' }, [
          el('span', { className: 'text-xs text-subtle', text: 'Colaborador / Origem' }),
          el('p', {
            className: 'text-sm',
            style: 'margin-top:0.2rem;',
            text: [sub.contributor_name, sub.contributor_contact].filter(Boolean).join(' · '),
          }),
        ])
      : null,

    el('div', { className: 'card form-stack', style: 'padding:0.85rem;background-color:#09090B;gap:0.6rem;' }, [
      el('span', { className: 'field__label', text: 'Comprovante / Link original' }),
      proofUrlSafe
        ? el('a', {
            href: proofUrlSafe,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'btn btn--secondary btn--sm',
            style: 'align-self:flex-start;max-width:100%;overflow:hidden;text-overflow:ellipsis;',
            text: `Abrir comprovante / link original ↗`,
          })
        : el('span', { className: 'text-xs text-subtle', text: 'Sem link externo informado.' }),
      proofUrlSafe
        ? el('span', { className: 'mono text-xs text-subtle truncate', text: proofUrlSafe })
        : null,
      signedProofSafe
        ? el('img', {
            src: signedProofSafe,
            alt: 'Print de prova enviado pelo colaborador',
            className: 'proof-preview-img',
          })
        : previewThumbSafe
          ? el('img', {
              src: previewThumbSafe,
              alt: 'Miniatura do vídeo capturado',
              className: 'proof-preview-img',
              style: 'max-height:220px;',
            })
          : null,
    ]),

    visualFormGrid,

    el('div', { className: 'form-grid-2' }, [
      makeField('Observação do curador', notesInput),
      makeField('ID do registro alvo (opcional)', targetIdInput),
    ]),

    el('details', { className: 'admin-advanced-json' }, [
      el('summary', { className: 'text-xs text-muted', text: 'Avançado: ver payload JSON' }),
      el('div', { style: 'margin-top:0.5rem;' }, [jsonTextarea]),
    ]),
  ]);

  let footer;
  if (sub.status === 'pending') {
    const saveBtn = el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      text: 'Salvar ajustes',
      onClick: async () => {
        let parsedPayload;
        try {
          parsedPayload = getFinalPayload();
        } catch {
          showToast('JSON do payload inválido.', 'error');
          return;
        }
        saveBtn.disabled = true;
        saveBtn.textContent = 'Salvando...';
        try {
          await api.patch(
            `/admin/submissions/${sub.id}`,
            { payload: parsedPayload, reviewer_notes: notesInput.value.trim() || null },
            { auth: true },
          );
          showToast('Ajustes salvos na submissão.', 'success');
          if (typeof onSaved === 'function') await onSaved();
        } catch (err) {
          showToast(err.message || 'Erro ao salvar ajustes.', 'error');
        } finally {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Salvar ajustes';
        }
      },
    });

    const approveBtn = el('button', {
      type: 'button',
      className: 'btn btn--primary btn--sm',
      text: 'Aprovar e publicar',
      onClick: async () => {
        let parsedPayload;
        try {
          parsedPayload = getFinalPayload();
        } catch {
          showToast('JSON do payload inválido.', 'error');
          return;
        }
        if (type === 'moment' && parsedPayload && typeof parsedPayload === 'object') {
          // Optional links: "" (no option selected) must be sent as explicit null
          for (const key of ['tournament_id', 'match_id', 'player_id', 'creator_id']) {
            if (key in parsedPayload) parsedPayload[key] = cleanOptional(parsedPayload[key]);
          }
          if (!('tournament_id' in parsedPayload)) parsedPayload.tournament_id = null;
        }
        const reqBody = {
          normalized_payload: parsedPayload,
          reviewer_notes: notesInput.value.trim() || null,
        };
        if (targetIdInput.value.trim()) {
          reqBody.target_entity_id = targetIdInput.value.trim();
        }
        approveBtn.disabled = true;
        approveBtn.textContent = 'Publicando...';
        try {
          await api.post(`/admin/submissions/${sub.id}/approve`, reqBody, { auth: true });
          showToast('Submissão aprovada e publicada no portal!', 'success');
          closeAdminApprovalModal();
          if (typeof onResolved === 'function') await onResolved();
        } catch (err) {
          approveBtn.disabled = false;
          approveBtn.textContent = 'Aprovar e publicar';
          showToast(err.message || 'Erro ao aprovar submissão.', 'error');
        }
      },
    });

    const rejectBtn = el('button', {
      type: 'button',
      className: 'btn btn--danger btn--sm',
      text: 'Rejeitar com motivo',
      onClick: async () => {
        rejectBtn.disabled = true;
        rejectBtn.textContent = 'Rejeitando...';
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
          closeAdminApprovalModal();
          if (typeof onResolved === 'function') await onResolved();
        } catch (err) {
          rejectBtn.disabled = false;
          rejectBtn.textContent = 'Rejeitar com motivo';
          showToast(err.message || 'Erro ao rejeitar submissão.', 'error');
        }
      },
    });

    // A video link sent under another type (e.g. "Torneio") is almost always a
    // contributor mistake: offer to publish it straight into the Bento mosaic.
    const videoLinkCandidate = sub.proof_url || workingPayload.external_url || '';
    const showApproveAsVideo = type !== 'moment' && looksLikeVideoUrl(videoLinkCandidate);
    const approveAsVideoBtn = showApproveAsVideo
      ? el('button', {
          type: 'button',
          className: 'btn btn--primary btn--sm',
          text: 'Aprovar como vídeo (mosaico)',
          onClick: async () => {
            let parsedPayload;
            try {
              parsedPayload = getFinalPayload();
            } catch {
              showToast('JSON do payload inválido.', 'error');
              return;
            }
            approveAsVideoBtn.disabled = true;
            approveAsVideoBtn.textContent = 'Publicando vídeo...';
            try {
              await api.post(
                `/admin/submissions/${sub.id}/approve`,
                {
                  normalized_payload: parsedPayload,
                  publish_as: 'moment',
                  reviewer_notes: notesInput.value.trim() || null,
                },
                { auth: true },
              );
              showToast('Publicado como vídeo no mosaico!', 'success');
              closeAdminApprovalModal();
              if (typeof onResolved === 'function') await onResolved();
            } catch (err) {
              approveAsVideoBtn.disabled = false;
              approveAsVideoBtn.textContent = 'Aprovar como vídeo (mosaico)';
              showToast(err.message || 'Erro ao publicar como vídeo.', 'error');
            }
          },
        })
      : null;
    if (showApproveAsVideo) {
      approveBtn.className = 'btn btn--secondary btn--sm';
      approveBtn.textContent = `Aprovar como ${type === 'tournament' ? 'torneio' : 'cadastro'}`;
    }
    const wrongTypeBanner = showApproveAsVideo
      ? el('div', {
          className: 'alert-banner alert-banner--warning',
          role: 'alert',
          text:
            'Este envio tem link de vídeo, mas veio como "' +
            (type === 'tournament' ? 'Torneio' : type) +
            '". Para aparecer no mosaico, use "Aprovar como vídeo".',
        })
      : null;

    footer = el('div', { className: 'admin-modal__footer' }, [
      wrongTypeBanner,
      el('div', { className: 'admin-modal__footer-primary' }, [
        saveBtn,
        approveBtn,
        approveAsVideoBtn,
      ]),
      el('div', { className: 'admin-modal__footer-reject' }, [
        el('div', { style: 'flex:1;min-width:190px;' }, [rejectionSelect]),
        rejectBtn,
      ]),
    ]);
  } else {
    footer = el('div', { className: 'admin-modal__footer' }, [
      el('span', {
        className: 'text-xs text-muted',
        text: sub.rejection_reason
          ? `Motivo da rejeição: ${getRejectionReasonLabel(sub.rejection_reason)}`
          : `Publicado como ${sub.published_entity_type || 'registro'} (${sub.published_entity_id || '—'})`,
      }),
      el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        text: 'Fechar',
        onClick: closeAdminApprovalModal,
      }),
    ]);
  }

  const sheet = el(
    'div',
    {
      className: 'admin-modal__sheet',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Revisão de submissão',
    },
    [header, body, footer],
  );

  const backdrop = el(
    'div',
    {
      className: 'modal-backdrop',
      onClick: (event) => {
        if (event.target === backdrop) closeAdminApprovalModal();
      },
    },
    [sheet],
  );

  clearNode(root);
  root.appendChild(backdrop);
}
