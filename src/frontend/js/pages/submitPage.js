import {
  BRAZILIAN_STATE_CODES,
  MOMENT_CATEGORY_OPTIONS,
} from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import { showToast } from '../components/toast.js';

const SUBMISSION_TYPE_OPTIONS = Object.freeze([
  { value: 'match_result', label: 'Resultado de Partida' },
  { value: 'moment', label: 'Vídeo / Lance 9:16' },
  { value: 'tournament', label: 'Torneio' },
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

function createStateSelect(name, required = true) {
  return el(
    'select',
    { name, className: 'select mono', required },
    [
      el('option', { value: '', text: 'UF' }),
      ...BRAZILIAN_STATE_CODES.map((uf) => el('option', { value: uf, text: uf })),
    ],
  );
}

function renderDynamicFields(type) {
  if (type === 'match_result') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Torneio (deixe vazio se for desafio avulso)',
          el('input', { type: 'text', name: 'p_tournament_name', className: 'input', placeholder: 'Ex.: Copa Belém 2026' }),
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
          el('input', { type: 'text', name: 'p_home_team', className: 'input', required: true, placeholder: 'Nome da equipe A' }),
        ),
        createField(
          'Placar mandante *',
          el('input', { type: 'number', min: '0', name: 'p_home_score', className: 'input mono', required: true }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Equipe visitante *',
          el('input', { type: 'text', name: 'p_away_team', className: 'input', required: true, placeholder: 'Nome da equipe B' }),
        ),
        createField(
          'Placar visitante *',
          el('input', { type: 'number', min: '0', name: 'p_away_score', className: 'input mono', required: true }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Pênaltis / Desempate (se empatado no mata-mata)',
          el('input', { type: 'text', name: 'p_tiebreaker', className: 'input', placeholder: 'Ex.: 5x4 pênaltis ou melhor campanha' }),
        ),
        createField('UF *', createStateSelect('p_state_code', true)),
      ]),
      createField(
        'Ginásio, autores dos gols ou observações',
        el('textarea', { name: 'p_notes', className: 'textarea', placeholder: 'Ginásio, gols, transmissão...' }),
      ),
    ]);
  }

  if (type === 'moment') {
    const categories = MOMENT_CATEGORY_OPTIONS.filter((c) => c.value !== 'all');
    return el('div', { className: 'form-stack' }, [
      createField(
        'Título curto do lance *',
        el('input', { type: 'text', name: 'p_title', className: 'input', required: true, placeholder: 'Ex.: Golaço de cavadinha na final' }),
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
          el('input', { type: 'number', min: '1', name: 'p_duration_seconds', className: 'input mono', placeholder: 'Ex.: 30' }),
        ),
      ]),
      createField(
        'Link público do vídeo 9:16 *',
        el('input', { type: 'url', name: 'p_external_url', className: 'input', required: true, placeholder: 'https://www.youtube.com/shorts/... ou Instagram/TikTok' }),
      ),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Canal / Criador autor (crédito obrigatório) *',
          el('input', { type: 'text', name: 'p_creator_name', className: 'input', required: true, placeholder: 'Ex.: @parafutsaltv' }),
        ),
        createField('UF', createStateSelect('p_state_code', false)),
      ]),
      createField(
        'Torneio, partida ou jogador relacionado',
        el('input', { type: 'text', name: 'p_context', className: 'input', placeholder: 'Ex.: Bielzinho · Final Copa Belém' }),
      ),
    ]);
  }

  if (type === 'tournament') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Nome do torneio *',
          el('input', { type: 'text', name: 'p_name', className: 'input', required: true, placeholder: 'Ex.: Copa Belém de Várzea' }),
        ),
        createField(
          'Edição / Ano *',
          el('input', { type: 'text', name: 'p_edition', className: 'input mono', required: true, placeholder: '2026' }),
        ),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Cidade *',
          el('input', { type: 'text', name: 'p_city', className: 'input', required: true, placeholder: 'Belém' }),
        ),
        createField('UF *', createStateSelect('p_state_code', true)),
      ]),
      createField(
        'Detalhes (pódio, artilheiro, MVP, ginásio, transmissão)',
        el('textarea', { name: 'p_details', className: 'textarea', placeholder: 'Informe datas, campeões e canais de transmissão...' }),
      ),
    ]);
  }

  if (type === 'player') {
    return el('div', { className: 'form-stack' }, [
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Apelido de quadra *',
          el('input', { type: 'text', name: 'p_nickname', className: 'input', required: true, placeholder: 'Ex.: Bielzinho' }),
        ),
        createField(
          'Nome completo (ajuda a diferenciar homônimos)',
          el('input', { type: 'text', name: 'p_full_name', className: 'input', placeholder: 'Ex.: Gabriel Souza' }),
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
        createField('UF *', createStateSelect('p_state_code', true)),
      ]),
      el('div', { className: 'form-grid-2' }, [
        createField(
          'Cidade *',
          el('input', { type: 'text', name: 'p_city', className: 'input', required: true }),
        ),
        createField(
          'Equipe atual ou recente',
          el('input', { type: 'text', name: 'p_team_name', className: 'input', placeholder: 'Ex.: Real Pedreira Futsal' }),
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
          el('input', { type: 'text', name: 'p_handle', className: 'input mono', placeholder: '@canal' }),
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
        createField('UF *', createStateSelect('p_state_code', true)),
      ]),
      createField(
        'Link principal do canal *',
        el('input', { type: 'url', name: 'p_external_url', className: 'input', required: true, placeholder: 'https://...' }),
      ),
    ]);
  }

  // venue
  return el('div', { className: 'form-stack' }, [
    createField(
      'Nome do ginásio / quadra *',
      el('input', { type: 'text', name: 'p_name', className: 'input', required: true, placeholder: 'Ex.: Arena Mangueirinho' }),
    ),
    el('div', { className: 'form-grid-2' }, [
      createField(
        'Cidade *',
        el('input', { type: 'text', name: 'p_city', className: 'input', required: true }),
      ),
      createField('UF *', createStateSelect('p_state_code', true)),
    ]),
    el('div', { className: 'form-grid-2' }, [
      createField(
        'Bairro',
        el('input', { type: 'text', name: 'p_neighborhood', className: 'input' }),
      ),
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

export async function renderSubmitPage({ container, searchParams }) {
  const pageWrap = el('div', { className: 'container', style: 'max-width:720px;' });
  container.appendChild(pageWrap);

  const prelinkedTournamentId = searchParams?.get('tournamentId') || null;
  const prelinkedTournamentName = searchParams?.get('tournamentName') || null;
  const requestedType = searchParams?.get('type');
  const validTypes = new Set(SUBMISSION_TYPE_OPTIONS.map((o) => o.value));

  let selectedType =
    requestedType && validTypes.has(requestedType)
      ? requestedType
      : prelinkedTournamentId
        ? 'moment'
        : 'match_result';

  function renderForm() {
    clearNode(pageWrap);

    const errorBannerSlot = el('div');
    const dynamicFieldsSlot = el('div');

    function updateDynamicFields() {
      clearNode(dynamicFieldsSlot);
      const fieldsEl = renderDynamicFields(selectedType);
      if (prelinkedTournamentName) {
        const ctxInput = fieldsEl.querySelector('[name="p_context"]');
        if (ctxInput && !ctxInput.value) ctxInput.value = prelinkedTournamentName;
        const tourInput = fieldsEl.querySelector('[name="p_tournament_name"]');
        if (tourInput && !tourInput.value) tourInput.value = prelinkedTournamentName;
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

    // D13: Hidden honeypot field (must remain empty for human submissions)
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
        className: 'card form-stack',
        style: 'padding:1.25rem;',
        noValidate: false,
        onSubmit: async (event) => {
          event.preventDefault();
          clearNode(errorBannerSlot);

          const proofUrl = proofUrlInput.value.trim();
          const proofFile = proofFileInput.files?.[0] || null;

          // CB07: Block submission without at least one verifiable proof
          if (!proofUrl && !proofFile) {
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

          if (proofUrl && !proofUrl.startsWith('http://') && !proofUrl.startsWith('https://')) {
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

          const payload = extractPayloadFromForm(formEl);
          if (prelinkedTournamentId && !payload.tournament_id) {
            payload.tournament_id = prelinkedTournamentId;
          }
          if (prelinkedTournamentName && !payload.tournament_name) {
            payload.tournament_name = prelinkedTournamentName;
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
          if (proofUrl) multipart.append('proof_url', proofUrl);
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
            showToast(data?.message || 'Envio recebido com sucesso!', 'success');
            renderSuccessScreen(data);
          } catch (error) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Enviar para curadoria';
            errorBannerSlot.appendChild(
              el('div', { className: 'alert-banner alert-banner--danger', role: 'alert' }, [
                el('strong', { text: 'Não foi possível enviar' }),
                el('span', { className: 'text-sm', text: error.message }),
              ]),
            );
            showToast(error.message || 'Erro ao enviar contribuição.', 'error');
          }
        },
      },
      [
        errorBannerSlot,
        prelinkedTournamentId
          ? el('div', { className: 'alert-banner', style: 'padding:0.65rem 0.9rem;' }, [
              el('span', {
                className: 'text-xs',
                text: `Vinculado automaticamente ao torneio: ${prelinkedTournamentName || prelinkedTournamentId}`,
              }),
            ])
          : null,
        createField('O que você deseja enviar? *', typeSelect),
        dynamicFieldsSlot,
        el('div', { style: 'border-top:1px solid #242429;padding-top:1rem;' }, [
          el('h2', { style: 'font-size:1rem;font-weight:600;margin-bottom:0.65rem;', text: 'Prova obrigatória (link ou print)' }),
          el('div', { className: 'form-stack', style: 'gap:0.75rem;' }, [
            createField(
              'Link público de prova',
              proofUrlInput,
              'Link de vídeo, postagem, transmissão ou tabela oficial do torneio.',
            ),
            createField(
              'Ou anexe um print comprobatório (PNG, JPG ou WEBP até 5 MB)',
              proofFileInput,
              'Privacidade: o print enviado fica restrito ao painel da curadoria e nunca aparece publicamente.',
            ),
          ]),
        ]),
        el('div', { style: 'border-top:1px solid #242429;padding-top:1rem;' }, [
          el('h2', { style: 'font-size:1rem;font-weight:600;margin-bottom:0.65rem;', text: 'Seus dados (opcional e privado)' }),
          el('div', { className: 'form-grid-2' }, [
            createField(
              'Seu nome ou apelido',
              el('input', { type: 'text', name: 'contributor_name', className: 'input', placeholder: 'Opcional' }),
            ),
            createField(
              'Contato (WhatsApp ou Instagram)',
              el('input', { type: 'text', name: 'contributor_contact', className: 'input', placeholder: 'Apenas para a curadoria tirar dúvidas' }),
            ),
          ]),
        ]),
        honeypotInput,
        submitBtn,
      ],
    );

    updateDynamicFields();

    pageWrap.appendChild(
      el('div', { className: 'section' }, [
        el('h1', { style: 'font-size:1.4rem;font-weight:700;margin-bottom:0.35rem;', text: 'Enviar para a Cena' }),
        el('p', {
          className: 'text-sm text-muted',
          text: 'Sem login ou cadastro. Envie resultados, lances 9:16, torneios, jogadores, canais ou ginásios com link ou print de prova. Todo envio passa pela curadoria antes de ir ao ar.',
        }),
      ]),
    );
    pageWrap.appendChild(formEl);
  }

  function renderSuccessScreen(data) {
    clearNode(pageWrap);
    pageWrap.appendChild(
      el('div', { className: 'card empty-state', style: 'padding:2rem 1.25rem;' }, [
        el('span', { className: 'badge badge--success', text: 'Pendente de curadoria' }),
        el('h1', { style: 'font-size:1.35rem;', text: 'Contribuição enviada com sucesso!' }),
        el('p', {
          className: 'text-sm text-muted',
          text:
            data?.message ||
            'Envio recebido! Nossa curadoria vai conferir a prova antes de publicar.',
        }),
        data?.id
          ? el('div', { className: 'card', style: 'padding:0.65rem 1rem;' }, [
              el('span', { className: 'text-xs text-subtle', text: 'Protocolo: ' }),
              el('span', { className: 'mono text-xs', text: data.id }),
            ])
          : null,
        el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.65rem;justify-content:center;margin-top:0.5rem;' }, [
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Enviar outra contribuição',
            onClick: renderForm,
          }),
          el('a', {
            href: '/',
            className: 'btn btn--secondary btn--sm',
            dataset: { link: 'true' },
            text: 'Voltar para o Início',
          }),
        ]),
      ]),
    );
  }

  renderForm();
}
