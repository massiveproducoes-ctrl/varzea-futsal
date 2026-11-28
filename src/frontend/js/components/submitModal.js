import {
  BRAZILIAN_STATE_CODES,
  MOMENT_CATEGORY_OPTIONS,
} from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import { recordAction } from '../utils/fanProgress.js';
import { closeModal, openModal } from './modalHost.js';
import { showToast } from './toast.js';

export const SUBMISSION_TYPE_OPTIONS = Object.freeze([
  { value: 'match_result', label: 'Resultado de Partida' },
  { value: 'moment', label: 'Vídeo / Lance (gol, jogada, reel)' },
  { value: 'tournament', label: 'Cadastrar Torneio (sem vídeo)' },
  { value: 'player', label: 'Jogador' },
  { value: 'creator', label: 'Canal / Influenciador' },
  { value: 'venue', label: 'Ginásio' },
]);

const POSITION_OPTIONS = Object.freeze([
  { value: '', label: 'Selecione (opcional)' },
  { value: 'goalkeeper', label: 'Goleiro' },
  { value: 'defender', label: 'Fixo' },
  { value: 'winger', label: 'Ala' },
  { value: 'pivot', label: 'Pivô' },
  { value: 'universal', label: 'Universal' },
]);

const CREATOR_ROLE_OPTIONS = Object.freeze([
  { value: 'broadcaster', label: 'Transmissão' },
  { value: 'media', label: 'Mídia Independente' },
  { value: 'narrator', label: 'Narrador' },
  { value: 'influencer', label: 'Influenciador' },
  { value: 'editor', label: 'Editor' },
]);

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_PROOF_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function createField(labelText, inputEl, hintText = null) {
  return el('label', { className: 'field' }, [
    el('span', { className: 'field__label', text: labelText }),
    inputEl,
    hintText ? el('span', { className: 'field__hint', text: hintText }) : null,
  ]);
}

function createStateSelect(name, required = true, defaultValue = '') {
  return el(
    'select',
    { name, className: 'select mono', required },
    [
      el('option', { value: '', text: 'UF' }),
      ...BRAZILIAN_STATE_CODES.map((uf) =>
        el('option', { value: uf, selected: uf === defaultValue, text: uf }),
      ),
    ],
  );
}

function renderDynamicFields(type, defaultState = '') {
  if (type === 'match_result') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Torneio (deixe vazio se for desafio avulso)',
          el('input', {
            type: 'text',
            name: 'p_tournament_name',
            className: 'input',
            placeholder: 'Ex.: Copa Belém 2026',
          }),
        ),
        createField(
          'Fase',
          el('select', { name: 'p_stage', className: 'select' }, [
            el('option', { value: 'final', text: 'Final' }),
            el('option', { value: 'semifinal', text: 'Semifinal' }),
            el('option', { value: 'quarterfinal', text: 'Quartas de Final' }),
            el('option', { value: 'round_of_16', text: 'Oitavas de Final' }),
            el('option', { value: 'third_place', text: 'Disputa de 3º Lugar' }),
            el('option', { value: 'group', text: 'Fase de Grupos' }),
            el('option', { value: 'friendly', text: 'Desafio Avulso' }),
          ]),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Equipe mandante *',
          el('input', {
            type: 'text',
            name: 'p_home_team',
            className: 'input',
            required: true,
            placeholder: 'Nome da equipe A',
          }),
        ),
        createField(
          'Placar mandante *',
          el('input', {
            type: 'number',
            min: '0',
            name: 'p_home_score',
            className: 'input mono',
            required: true,
          }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Equipe visitante *',
          el('input', {
            type: 'text',
            name: 'p_away_team',
            className: 'input',
            required: true,
            placeholder: 'Nome da equipe B',
          }),
        ),
        createField(
          'Placar visitante *',
          el('input', {
            type: 'number',
            min: '0',
            name: 'p_away_score',
            className: 'input mono',
            required: true,
          }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Pênaltis / Desempate (se empatado no mata-mata)',
          el('input', {
            type: 'text',
            name: 'p_tiebreaker',
            className: 'input',
            placeholder: 'Ex.: 5x4 pênaltis ou melhor campanha',
          }),
        ),
        createField('UF *', createStateSelect('p_state_code', true, defaultState)),
      ]),
      createField(
        'Ginásio, autores dos gols ou observações',
        el('textarea', {
          name: 'p_notes',
          className: 'textarea',
          placeholder: 'Ginásio, gols, transmissão...',
        }),
      ),
    ]);
  }

  if (type === 'moment') {
    const categories = MOMENT_CATEGORY_OPTIONS.filter((c) => c.value !== 'all');
    return el('div', { className: 'form-stack' }, [
      createField(
        'Título curto do lance *',
        el('input', {
          type: 'text',
          name: 'p_title',
          className: 'input',
          required: true,
          placeholder: 'Ex.: Golaço de cavadinha na final',
        }),
      ),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Categoria *',
          el(
            'select',
            { name: 'p_category', className: 'select', required: true },
            categories.map((c) => el('option', { value: c.value, text: c.label })),
          ),
        ),
        createField(
          'Duração aproximada (segundos)',
          el('input', {
            type: 'number',
            min: '1',
            name: 'p_duration_seconds',
            className: 'input mono',
            placeholder: 'Ex.: 30',
          }),
        ),
      ]),
      createField(
        'Link público do vídeo 9:16 *',
        el('input', {
          type: 'url',
          name: 'p_external_url',
          className: 'input',
          required: true,
          placeholder: 'https://www.youtube.com/shorts/... ou Instagram/TikTok',
        }),
      ),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Canal / Criador autor (crédito obrigatório) *',
          el('input', {
            type: 'text',
            name: 'p_creator_name',
            className: 'input',
            required: true,
            placeholder: 'Ex.: @parafutsaltv',
          }),
        ),
        createField('UF', createStateSelect('p_state_code', false, defaultState)),
      ]),
      createField(
        'Torneio, partida ou jogador relacionado',
        el('input', {
          type: 'text',
          name: 'p_context',
          className: 'input',
          placeholder: 'Ex.: Bielzinho · Final Copa Belém',
        }),
      ),
    ]);
  }

  if (type === 'tournament') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Nome do torneio *',
          el('input', {
            type: 'text',
            name: 'p_name',
            className: 'input',
            required: true,
            placeholder: 'Ex.: Copa Belém de Várzea',
          }),
        ),
        createField(
          'Edição / Ano *',
          el('input', {
            type: 'text',
            name: 'p_edition',
            className: 'input mono',
            required: true,
            placeholder: '2026',
          }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Cidade *',
          el('input', {
            type: 'text',
            name: 'p_city',
            className: 'input',
            required: true,
            placeholder: 'Belém',
          }),
        ),
        createField('UF *', createStateSelect('p_state_code', true, defaultState)),
      ]),
      createField(
        'Detalhes (pódio, artilheiro, MVP, ginásio, transmissão)',
        el('textarea', {
          name: 'p_details',
          className: 'textarea',
          placeholder: 'Informe datas, campeões e canais de transmissão...',
        }),
      ),
    ]);
  }

  if (type === 'player') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Apelido de quadra *',
          el('input', {
            type: 'text',
            name: 'p_nickname',
            className: 'input',
            required: true,
            placeholder: 'Ex.: Bielzinho',
          }),
        ),
        createField(
          'Nome completo (ajuda a diferenciar homônimos)',
          el('input', {
            type: 'text',
            name: 'p_full_name',
            className: 'input',
            placeholder: 'Ex.: Gabriel Souza',
          }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Posição',
          el(
            'select',
            { name: 'p_position', className: 'select' },
            POSITION_OPTIONS.map((o) => el('option', { value: o.value, text: o.label })),
          ),
        ),
        createField('UF *', createStateSelect('p_state_code', true, defaultState)),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Cidade *',
          el('input', { type: 'text', name: 'p_city', className: 'input', required: true }),
        ),
        createField(
          'Equipe atual ou recente',
          el('input', {
            type: 'text',
            name: 'p_team_name',
            className: 'input',
            placeholder: 'Ex.: Real Pedreira Futsal',
          }),
        ),
      ]),
    ]);
  }

  if (type === 'creator') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Nome do canal / criador *',
          el('input', { type: 'text', name: 'p_name', className: 'input', required: true }),
        ),
        createField(
          '@handle',
          el('input', {
            type: 'text',
            name: 'p_handle',
            className: 'input mono',
            placeholder: '@canal',
          }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Atuação *',
          el(
            'select',
            { name: 'p_role', className: 'select', required: true },
            CREATOR_ROLE_OPTIONS.map((r) => el('option', { value: r.value, text: r.label })),
          ),
        ),
        createField('UF *', createStateSelect('p_state_code', true, defaultState)),
      ]),
      createField(
        'Link principal do canal *',
        el('input', {
          type: 'url',
          name: 'p_external_url',
          className: 'input',
          required: true,
          placeholder: 'https://...',
        }),
      ),
    ]);
  }

  return el('div', { className: 'form-stack' }, [
    createField(
      'Nome do ginásio / quadra *',
      el('input', {
        type: 'text',
        name: 'p_name',
        className: 'input',
        required: true,
        placeholder: 'Ex.: Arena Mangueirinho',
      }),
    ),
    el('div', { className: 'form-grid-2' }, [
      createField(
        'Cidade *',
        el('input', { type: 'text', name: 'p_city', className: 'input', required: true }),
      ),
      createField('UF *', createStateSelect('p_state_code', true, defaultState)),
    ]),
    el('div', { className: 'form-grid-2' }, [
      createField('Bairro', el('input', { type: 'text', name: 'p_neighborhood', className: 'input' })),
      createField(
        'Referência / Endereço',
        el('input', { type: 'text', name: 'p_address_reference', className: 'input' }),
      ),
    ]),
  ]);
}

function extractPayloadFromForm(formEl) {
  const payload = {};
  const fd = new FormData(formEl);
  for (const [key, value] of fd.entries()) {
    if (!key.startsWith('p_')) continue;
    const cleanKey = key.slice(2);
    const strVal = typeof value === 'string' ? value.trim() : '';
    if (strVal !== '') {
      payload[cleanKey] = strVal;
    }
  }
  return payload;
}

export function createSubmitForm({
  prefill = {},
  onSuccess = null,
  embedded = false,
} = {}) {
  const validTypes = new Set(SUBMISSION_TYPE_OPTIONS.map((o) => o.value));
  const activePrefill = {
    tournamentId: prefill.tournamentId || null,
    tournamentName: prefill.tournamentName || null,
    matchId: prefill.matchId || null,
    matchLabel: prefill.matchLabel || null,
    stateCode: prefill.stateCode || '',
  };

  let selectedType =
    prefill.type && validTypes.has(prefill.type)
      ? prefill.type
      : activePrefill.tournamentId || activePrefill.matchId
        ? 'moment'
        : 'moment';

  const errorBannerSlot = el('div');
  const prefillChipSlot = el('div');
  const dynamicFieldsSlot = el('div');

  function renderPrefillChip() {
    clearNode(prefillChipSlot);
    const labels = [];
    if (activePrefill.matchLabel) labels.push(`Jogo: ${activePrefill.matchLabel}`);
    if (activePrefill.tournamentName) labels.push(`Torneio: ${activePrefill.tournamentName}`);
    if (labels.length === 0) return;

    prefillChipSlot.appendChild(
      el('div', { className: 'submit-prefill-chip' }, [
        el('span', { className: 'text-xs', text: `Vinculado · ${labels.join(' · ')}` }),
        el('button', {
          type: 'button',
          className: 'submit-prefill-chip__remove',
          'aria-label': 'Remover vínculo',
          text: '✕',
          onClick: () => {
            activePrefill.tournamentId = null;
            activePrefill.tournamentName = null;
            activePrefill.matchId = null;
            activePrefill.matchLabel = null;
            renderPrefillChip();
          },
        }),
      ]),
    );
  }

  function updateDynamicFields() {
    clearNode(dynamicFieldsSlot);
    const fieldsEl = renderDynamicFields(selectedType, activePrefill.stateCode);
    const ctxText = [activePrefill.matchLabel, activePrefill.tournamentName]
      .filter(Boolean)
      .join(' · ');
    if (ctxText) {
      const ctxInput = fieldsEl.querySelector('[name="p_context"]');
      if (ctxInput && !ctxInput.value) ctxInput.value = ctxText;
    }
    if (activePrefill.tournamentName) {
      const tourInput = fieldsEl.querySelector('[name="p_tournament_name"]');
      if (tourInput && !tourInput.value) tourInput.value = activePrefill.tournamentName;
    }
    dynamicFieldsSlot.appendChild(fieldsEl);
  }

  const typeSelect = el(
    'select',
    {
      name: 'submission_type',
      className: 'select',
      onChange: (event) => {
        selectedType = event.target.value;
        updateDynamicFields();
      },
    },
    SUBMISSION_TYPE_OPTIONS.map((opt) =>
      el('option', {
        value: opt.value,
        selected: opt.value === selectedType,
        text: opt.label,
      }),
    ),
  );

  const proofUrlInput = el('input', {
    type: 'url',
    name: 'proof_url',
    className: 'input',
    placeholder: 'https://instagram.com/... ou link da transmissão/tabela oficial',
  });

  const proofFileInput = el('input', {
    type: 'file',
    name: 'proof_image',
    className: 'input',
    accept: 'image/png,image/jpeg,image/webp',
  });

  const honeypotInput = el('input', {
    type: 'text',
    name: 'website',
    className: 'hp-field',
    tabindex: '-1',
    autocomplete: 'off',
    'aria-hidden': 'true',
  });

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn--primary',
    text: 'Enviar para curadoria',
  });

  const formEl = el(
    'form',
    {
      className: embedded ? 'form-stack' : 'card form-stack',
      style: embedded ? '' : 'padding:1.25rem;',
      noValidate: false,
      onSubmit: async (event) => {
        event.preventDefault();
        clearNode(errorBannerSlot);

        const proofUrl = proofUrlInput.value.trim();
        const proofFile = proofFileInput.files?.[0] || null;
        const payload = extractPayloadFromForm(formEl);

        // For moment submissions, external_url can serve as default proof_url if left blank
        const effectiveProofUrl =
          proofUrl || (selectedType === 'moment' && payload.external_url ? payload.external_url : '');

        if (!effectiveProofUrl && !proofFile) {
          const msg =
            'É obrigatório informar um link público de prova ou anexar um print comprobatório.';
          errorBannerSlot.appendChild(
            el('div', { className: 'alert-banner alert-banner--danger', role: 'alert' }, [
              el('strong', { text: 'Prova obrigatória' }),
              el('span', { className: 'text-sm', text: msg }),
            ]),
          );
          showToast(msg, 'error');
          return;
        }

        if (
          effectiveProofUrl &&
          !effectiveProofUrl.startsWith('http://') &&
          !effectiveProofUrl.startsWith('https://')
        ) {
          const msg = 'O link de prova deve começar com http:// ou https://.';
          errorBannerSlot.appendChild(
            el('div', { className: 'alert-banner alert-banner--danger', role: 'alert', text: msg }),
          );
          return;
        }

        if (proofFile) {
          if (!ALLOWED_PROOF_MIMES.has(proofFile.type)) {
            const msg = 'Formato inválido. Envie apenas imagem PNG, JPG ou WEBP.';
            errorBannerSlot.appendChild(
              el('div', { className: 'alert-banner alert-banner--danger', role: 'alert', text: msg }),
            );
            return;
          }
          if (proofFile.size > MAX_PROOF_BYTES) {
            const msg = 'A imagem de prova deve ter no máximo 5 MB.';
            errorBannerSlot.appendChild(
              el('div', { className: 'alert-banner alert-banner--danger', role: 'alert', text: msg }),
            );
            return;
          }
        }

        if (activePrefill.tournamentId && !payload.tournament_id) {
          payload.tournament_id = activePrefill.tournamentId;
        }
        if (activePrefill.tournamentName && !payload.tournament_name) {
          payload.tournament_name = activePrefill.tournamentName;
        }
        if (activePrefill.matchId && !payload.match_id) {
          payload.match_id = activePrefill.matchId;
        }
        if (Object.keys(payload).length === 0) {
          errorBannerSlot.appendChild(
            el('div', {
              className: 'alert-banner alert-banner--danger',
              role: 'alert',
              text: 'Preencha os campos da contribuição antes de enviar.',
            }),
          );
          return;
        }

        const multipart = new FormData();
        multipart.append('submission_type', selectedType);
        multipart.append('payload', JSON.stringify(payload));
        if (effectiveProofUrl) multipart.append('proof_url', effectiveProofUrl);
        if (proofFile) multipart.append('proof_image', proofFile);

        const contribName = formEl.elements.contributor_name?.value?.trim();
        const contribContact = formEl.elements.contributor_contact?.value?.trim();
        if (contribName) multipart.append('contributor_name', contribName);
        if (contribContact) multipart.append('contributor_contact', contribContact);
        multipart.append('website', honeypotInput.value || '');

        submitBtn.disabled = true;
        submitBtn.textContent = 'Enviando...';

        try {
          const { data } = await api.postForm('/submissions', multipart);
          recordAction('submit');
          showToast(data?.message || 'Envio recebido com sucesso!', 'success');
          if (typeof onSuccess === 'function') {
            onSuccess(data);
          }
        } catch (error) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Enviar para curadoria';
          const friendlyMsg =
            error?.status === 409
              ? 'Esse lance já está na fila 👀'
              : error?.message || 'Erro ao enviar contribuição.';
          errorBannerSlot.appendChild(
            el('div', { className: 'alert-banner alert-banner--danger', role: 'alert' }, [
              el('strong', { text: error?.status === 409 ? 'Link já enviado' : 'Não foi possível enviar' }),
              el('span', { className: 'text-sm', text: friendlyMsg }),
            ]),
          );
          showToast(friendlyMsg, error?.status === 409 ? 'info' : 'error');
        }
      },
    },
    [
      errorBannerSlot,
      prefillChipSlot,
      createField('O que você deseja enviar? *', typeSelect),
      dynamicFieldsSlot,
      el('div', { style: 'border-top:1px solid #242429;padding-top:1rem;' }, [
        el('h3', {
          style: 'font-size:0.95rem;font-weight:600;margin-bottom:0.65rem;',
          text: 'Prova obrigatória (link ou print)',
        }),
        el('div', { className: 'form-stack', style: 'gap:0.75rem;' }, [
          createField(
            'Link público de prova',
            proofUrlInput,
            'Para lances, o próprio link do vídeo já conta como prova se você deixar este campo em branco.',
          ),
          createField(
            'Ou anexe um print comprobatório (PNG, JPG ou WEBP até 5 MB)',
            proofFileInput,
            'Privacidade: o print enviado fica restrito ao painel da curadoria e nunca aparece publicamente.',
          ),
        ]),
      ]),
      el('div', { style: 'border-top:1px solid #242429;padding-top:1rem;' }, [
        el('h3', {
          style: 'font-size:0.95rem;font-weight:600;margin-bottom:0.65rem;',
          text: 'Seus dados (opcional e privado)',
        }),
        el('div', { className: 'form-grid-2' }, [
          createField(
            'Seu nome ou apelido',
            el('input', {
              type: 'text',
              name: 'contributor_name',
              className: 'input',
              placeholder: 'Opcional',
            }),
          ),
          createField(
            'Contato (WhatsApp ou Instagram)',
            el('input', {
              type: 'text',
              name: 'contributor_contact',
              className: 'input',
              placeholder: 'Apenas para a curadoria tirar dúvidas',
            }),
          ),
        ]),
      ]),
      honeypotInput,
      submitBtn,
    ],
  );

  renderPrefillChip();
  updateDynamicFields();
  return formEl;
}

export function openSubmitModal(prefill = {}) {
  const bodySlot = el('div', { className: 'admin-modal__body' });

  const header = el('div', { className: 'admin-modal__header' }, [
    el('div', { style: 'display:flex;flex-direction:column;gap:0.15rem;' }, [
      el('h3', { style: 'font-size:1.05rem;', text: 'Enviar para a Cena' }),
      el('span', {
        className: 'text-xs text-muted',
        text: 'Sem login. Todo envio passa pela curadoria antes de ir ao ar.',
      }),
    ]),
    el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      'aria-label': 'Fechar envio',
      text: '✕',
      onClick: () => closeModal(),
    }),
  ]);

  const formNode = createSubmitForm({
    prefill,
    embedded: true,
    onSuccess: (data) => {
      clearNode(bodySlot);
      bodySlot.appendChild(
        el('div', { className: 'empty-state', style: 'padding:1.5rem 0.5rem;' }, [
          el('span', { className: 'badge badge--success', text: 'Pendente de curadoria' }),
          el('h3', { text: 'Contribuição enviada com sucesso!' }),
          el('p', {
            className: 'text-sm text-muted',
            text:
              data?.message ||
              'Envio recebido! Nossa curadoria vai conferir a prova antes de publicar.',
          }),
          data?.id
            ? el('span', { className: 'mono text-xs text-subtle', text: `Protocolo: ${data.id}` })
            : null,
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Voltar para o feed',
            onClick: () => closeModal(),
          }),
        ]),
      );
    },
  });

  bodySlot.appendChild(formNode);

  openModal({
    id: 'submit-modal',
    variant: 'center',
    ariaLabel: 'Enviar lance ou resultado',
    sheetClassName: 'submit-modal__sheet',
    content: [header, bodySlot],
  });
}
