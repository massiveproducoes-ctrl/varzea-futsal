import {
  BRAZILIAN_STATE_CODES,
  MOMENT_CARD_SIZE_OPTIONS,
  MOMENT_CATEGORY_OPTIONS,
  MOMENT_CONTENT_TYPE_OPTIONS,
} from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import {
  formatDateTime,
  formatPlayerIdentity,
  getCategoryLabel,
  getCreatorRoleLabel,
  getMatchStageLabel,
  getMatchStatusLabel,
  getPositionLabel,
  getTournamentStatusLabel,
} from '../utils/formatters.js';
import { showToast } from './toast.js';
import { createPublishedMomentRow } from './adminPublishedMomentsPanel.js';
import { downloadScoreboardCardPng } from './adminSocialFactoryPanel.js';

const EDITORIAL_SECTIONS = Object.freeze([
  { id: 'tournaments', label: 'Torneios & Pódio' },
  { id: 'matches', label: 'Partidas' },
  { id: 'moments', label: 'Vídeos 9:16' },
  { id: 'players', label: 'Jogadores' },
  { id: 'teams', label: 'Equipes' },
  { id: 'creators', label: 'Criadores/Canais' },
  { id: 'venues', label: 'Ginásios' },
]);

function field(labelText, control, hint = null) {
  return el('label', { className: 'field' }, [
    el('span', { className: 'field__label', text: labelText }),
    control,
    hint ? el('span', { className: 'field__hint', text: hint }) : null,
  ]);
}

function makeSelect(name, options, selectedValue = '', { required = false, mono = false } = {}) {
  return el(
    'select',
    { name, className: `select ${mono ? 'mono' : ''}`.trim(), required },
    options.map((opt) =>
      el('option', {
        value: opt.value,
        selected: String(opt.value) === String(selectedValue ?? ''),
        text: opt.label,
      }),
    ),
  );
}

function ufOptions(includeEmpty = true) {
  const list = BRAZILIAN_STATE_CODES.map((uf) => ({ value: uf, label: uf }));
  return includeEmpty ? [{ value: '', label: 'Selecione a UF' }, ...list] : list;
}

// CB04: Every player selector displays nickname + full_name (when available) + city/UF
function playerOptions(players, emptyLabel = 'Nenhum') {
  return [
    { value: '', label: emptyLabel },
    ...(players || []).map((p) => ({
      value: p.id,
      label: formatPlayerIdentity(p),
    })),
  ];
}

function teamOptions(teams, emptyLabel = 'Selecione a equipe') {
  return [
    { value: '', label: emptyLabel },
    ...(teams || []).map((t) => ({
      value: t.id,
      label: `${t.name} (${t.short_name}) · ${t.city}/${t.state_code}`,
    })),
  ];
}

function creatorOptions(creators, emptyLabel = 'Nenhum') {
  return [
    { value: '', label: emptyLabel },
    ...(creators || []).map((c) => ({
      value: c.id,
      label: `${c.name} (${c.state_code})`,
    })),
  ];
}

function venueOptions(venues, emptyLabel = 'Nenhum') {
  return [
    { value: '', label: emptyLabel },
    ...(venues || []).map((v) => ({
      value: v.id,
      label: `${v.name} · ${v.city}/${v.state_code}`,
    })),
  ];
}

function tournamentOptions(tournaments, emptyLabel = 'Nenhum (Desafio Avulso)') {
  return [
    { value: '', label: emptyLabel },
    ...(tournaments || []).map((t) => ({
      value: t.id,
      label: `${t.name} (${t.edition}) · ${t.state_code}`,
    })),
  ];
}

function toDatetimeLocalValue(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// D06: Reusable editorial upload widget to public-media bucket
function createMediaUploadRow(folder, targetUrlInput) {
  const fileInput = el('input', {
    type: 'file',
    className: 'input',
    accept: 'image/png,image/jpeg,image/webp',
  });

  const uploadBtn = el('button', {
    type: 'button',
    className: 'btn btn--secondary btn--sm',
    text: 'Enviar imagem (public-media)',
    onClick: async () => {
      const file = fileInput.files?.[0];
      if (!file) {
        showToast('Selecione uma imagem PNG, JPG ou WEBP primeiro.', 'error');
        return;
      }
      const fd = new FormData();
      fd.append('folder', folder);
      fd.append('file', file);
      uploadBtn.disabled = true;
      uploadBtn.textContent = 'Enviando...';
      try {
        const { data } = await api.postForm('/admin/media/upload', fd, { auth: true });
        targetUrlInput.value = data.public_url;
        showToast('Imagem enviada para public-media!', 'success');
      } catch (err) {
        showToast(err.message || 'Erro ao enviar imagem.', 'error');
      } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = 'Enviar imagem (public-media)';
      }
    },
  });

  return el('div', { style: 'display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;' }, [
    el('div', { style: 'flex:1;min-width:180px;' }, [fileInput]),
    uploadBtn,
  ]);
}

function emptyToNull(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === '' ? null : trimmed;
}

function toOptionalInt(val) {
  const trimmed = String(val ?? '').trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isNaN(n) ? null : n;
}

export async function mountAdminEditorialPanel(
  container,
  { initialSection = 'tournaments', onMutated } = {},
) {
  let activeSection = initialSection;
  let editingRecord = null;
  let podiumTournament = null;

  let catalogs = {
    tournaments: [],
    teams: [],
    players: [],
    creators: [],
    venues: [],
    matches: [],
    moments: [],
  };

  const navSlot = el('div');
  const bodySlot = el('div');
  clearNode(container);
  container.appendChild(navSlot);
  container.appendChild(bodySlot);

  async function loadAllCatalogs() {
    const [tRes, tmRes, pRes, cRes, vRes, mRes, momRes] = await Promise.all([
      api.get('/admin/tournaments', { auth: true, query: { limit: 100 } }),
      api.get('/admin/teams', { auth: true, query: { limit: 100 } }),
      api.get('/admin/players', { auth: true, query: { limit: 100 } }),
      api.get('/admin/creators', { auth: true, query: { limit: 100 } }),
      api.get('/admin/venues', { auth: true, query: { limit: 100 } }),
      api.get('/admin/matches', { auth: true, query: { limit: 100 } }),
      api.get('/admin/moments', { auth: true, query: { limit: 100 } }),
    ]);

    catalogs = {
      tournaments: tRes.data || [],
      teams: tmRes.data || [],
      players: pRes.data || [],
      creators: cRes.data || [],
      venues: vRes.data || [],
      matches: mRes.data || [],
      moments: momRes.data || [],
    };
  }

  function renderSubNav() {
    clearNode(navSlot);
    navSlot.appendChild(
      el(
        'div',
        { className: 'chip-row', role: 'group', 'aria-label': 'Entidades editoriais' },
        EDITORIAL_SECTIONS.map((sec) =>
          el('button', {
            type: 'button',
            className: `chip ${sec.id === activeSection ? 'chip--active' : ''}`.trim(),
            text: sec.label,
            onClick: () => {
              activeSection = sec.id;
              editingRecord = null;
              podiumTournament = null;
              renderSubNav();
              renderCurrentSection();
            },
          }),
        ),
      ),
    );
  }

  async function afterMutation(successMsg) {
    showToast(successMsg, 'success');
    editingRecord = null;
    podiumTournament = null;
    await loadAllCatalogs();
    if (typeof onMutated === 'function') await onMutated();
    renderCurrentSection();
  }

  async function handleDelete(endpoint, id, label) {
    if (!window.confirm(`Deseja realmente remover este registro de ${label}?`)) return;
    try {
      await api.delete(`/admin/${endpoint}/${id}`, { auth: true });
      await afterMutation(`${label} removido com sucesso.`);
    } catch (err) {
      showToast(err.message || 'Erro ao remover registro.', 'error');
    }
  }

  function renderPodiumEditor(tournament) {
    const slots = [
      { placement: 'champion', label: 'Campeão' },
      { placement: 'runner_up', label: 'Vice-campeão' },
      { placement: 'third_place', label: '3º Lugar (opcional)' },
    ];

    const slotControls = slots.map((slot) => {
      const teamSelect = makeSelect(
        `team_${slot.placement}`,
        teamOptions(catalogs.teams, 'Não definido'),
      );

      // CB04: player checkboxes labeled with nickname + full_name + city/UF
      const checkboxes = catalogs.players.map((p) => {
        const input = el('input', { type: 'checkbox', value: p.id });
        return {
          input,
          row: el(
            'label',
            { style: 'display:flex;align-items:center;gap:0.45rem;font-size:0.8rem;cursor:pointer;' },
            [input, el('span', { text: formatPlayerIdentity(p) })],
          ),
        };
      });

      return { slot, teamSelect, checkboxes };
    });

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const entries = [];
          for (const item of slotControls) {
            const teamId = item.teamSelect.value;
            if (!teamId) continue;
            const selectedPlayerIds = item.checkboxes
              .filter((c) => c.input.checked)
              .map((c) => c.input.value);
            entries.push({
              team_id: teamId,
              placement: item.slot.placement,
              player_ids: selectedPlayerIds,
            });
          }

          try {
            await api.put(
              `/admin/tournaments/${tournament.id}/entries`,
              { entries },
              { auth: true },
            );
            await afterMutation(
              'Pódio e elencos atualizados! Estante de Troféus recalculada automaticamente.',
            );
          } catch (err) {
            showToast(err.message || 'Erro ao salvar pódio.', 'error');
          }
        },
      },
      [
        el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;' }, [
          el('h3', { text: `Pódio e Elencos · ${tournament.name} (${tournament.edition})` }),
          el('button', {
            type: 'button',
            className: 'btn btn--secondary btn--sm',
            text: 'Fechar',
            onClick: () => {
              podiumTournament = null;
              renderCurrentSection();
            },
          }),
        ]),
        el('p', {
          className: 'text-xs text-muted',
          text: 'Os jogadores marcados no elenco Campeão e Vice recebem automaticamente o título na Estante de Troféus quando o torneio estiver Encerrado (RN03, CB08).',
        }),
        ...slotControls.map(({ slot, teamSelect, checkboxes }) =>
          el('div', { className: 'card form-stack', style: 'padding:1rem;background-color:#09090B;gap:0.75rem;' }, [
            field(`Equipe — ${slot.label}`, teamSelect),
            el('div', {}, [
              el('span', { className: 'field__label', text: `Elenco vinculado (${slot.label}) — apelido + nome + cidade/UF` }),
              el(
                'div',
                {
                  style:
                    'display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:0.4rem;max-height:160px;overflow-y:auto;padding:0.5rem;border:1px solid #242429;border-radius:6px;margin-top:0.35rem;',
                },
                checkboxes.map((c) => c.row),
              ),
            ]),
          ]),
        ),
        el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: 'Salvar Pódio e Elencos' }),
      ],
    );

    return form;
  }

  function renderTournamentsSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {
            name: String(fd.get('name') || '').trim(),
            edition: String(fd.get('edition') || '').trim(),
            city: String(fd.get('city') || '').trim(),
            state_code: String(fd.get('state_code') || '').trim(),
            start_date: String(fd.get('start_date') || '').trim(),
            end_date: emptyToNull(fd.get('end_date')),
            status: String(fd.get('status') || 'scheduled'),
            venue_id: emptyToNull(fd.get('venue_id')),
            broadcaster_creator_id: emptyToNull(fd.get('broadcaster_creator_id')),
            top_scorer_player_id: emptyToNull(fd.get('top_scorer_player_id')),
            top_scorer_goals: toOptionalInt(fd.get('top_scorer_goals')),
            mvp_player_id: emptyToNull(fd.get('mvp_player_id')),
            description: emptyToNull(fd.get('description')),
          };

          try {
            if (isEdit) {
              await api.patch(`/admin/tournaments/${rec.id}`, payload, { auth: true });
              await afterMutation('Torneio atualizado!');
            } else {
              await api.post('/admin/tournaments', payload, { auth: true });
              await afterMutation('Torneio cadastrado!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? `Editar Torneio: ${rec.name}` : 'Novo Torneio' }),
        el('div', { className: 'form-grid-2' }, [
          field('Nome *', el('input', { type: 'text', name: 'name', className: 'input', required: true, value: rec?.name || '' })),
          field('Edição / Ano *', el('input', { type: 'text', name: 'edition', className: 'input mono', required: true, value: rec?.edition || '' })),
          field('Cidade *', el('input', { type: 'text', name: 'city', className: 'input', required: true, value: rec?.city || '' })),
          field('UF *', makeSelect('state_code', ufOptions(), rec?.state_code || '', { required: true, mono: true })),
          field('Data de início *', el('input', { type: 'date', name: 'start_date', className: 'input mono', required: true, value: rec?.start_date || '' })),
          field('Data de término', el('input', { type: 'date', name: 'end_date', className: 'input mono', value: rec?.end_date || '' })),
          field(
            'Status *',
            makeSelect(
              'status',
              [
                { value: 'scheduled', label: 'Previsto' },
                { value: 'ongoing', label: 'Em andamento' },
                { value: 'finished', label: 'Encerrado' },
              ],
              rec?.status || 'scheduled',
            ),
          ),
          field('Ginásio sede principal', makeSelect('venue_id', venueOptions(catalogs.venues), rec?.venue_id || '')),
          field('Canal de transmissão principal', makeSelect('broadcaster_creator_id', creatorOptions(catalogs.creators), rec?.broadcaster_creator_id || '')),
          field('Artilheiro (CB04)', makeSelect('top_scorer_player_id', playerOptions(catalogs.players), rec?.top_scorer_player_id || '')),
          field('Gols do Artilheiro', el('input', { type: 'number', min: '0', name: 'top_scorer_goals', className: 'input mono', value: rec?.top_scorer_goals ?? '' })),
          field('MVP do Torneio (CB04)', makeSelect('mvp_player_id', playerOptions(catalogs.players), rec?.mvp_player_id || '')),
        ]),
        field('Descrição', el('textarea', { name: 'description', className: 'textarea', text: rec?.description || '' })),
        el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar alterações' : 'Criar torneio' }),
          isEdit
            ? el('button', {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                text: 'Cancelar edição',
                onClick: () => {
                  editingRecord = null;
                  renderCurrentSection();
                },
              })
            : null,
        ]),
      ],
    );

    const list = el(
      'div',
      { className: 'form-stack', style: 'gap:0.65rem;' },
      catalogs.tournaments.map((t) =>
        el('div', { className: 'card', style: 'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;' }, [
          el('div', {}, [
            el('strong', { text: `${t.name} (${t.edition})` }),
            el('div', { className: 'mono text-xs text-muted', text: `${t.city}/${t.state_code} · ${getTournamentStatusLabel(t.status)}` }),
          ]),
          el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' }, [
            el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Pódio & Elencos',
              onClick: () => {
                podiumTournament = t;
                renderCurrentSection();
              },
            }),
            el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Editar',
              onClick: () => {
                editingRecord = t;
                podiumTournament = null;
                renderCurrentSection();
              },
            }),
            el('button', {
              type: 'button',
              className: 'btn btn--danger btn--sm',
              text: 'Remover',
              onClick: () => handleDelete('tournaments', t.id, 'Torneio'),
            }),
          ]),
        ]),
      ),
    );

    return el('div', {}, [
      podiumTournament ? renderPodiumEditor(podiumTournament) : null,
      form,
      list,
    ]);
  }

  function renderMatchesSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const kickoffRaw = String(fd.get('kickoff_at') || '').trim();
          const payload = {
            tournament_id: emptyToNull(fd.get('tournament_id')),
            stage: String(fd.get('stage') || 'friendly'),
            bracket_slot: toOptionalInt(fd.get('bracket_slot')),
            home_team_id: String(fd.get('home_team_id') || ''),
            away_team_id: String(fd.get('away_team_id') || ''),
            home_score: toOptionalInt(fd.get('home_score')),
            away_score: toOptionalInt(fd.get('away_score')),
            home_penalty_score: toOptionalInt(fd.get('home_penalty_score')),
            away_penalty_score: toOptionalInt(fd.get('away_penalty_score')),
            tiebreaker_note: emptyToNull(fd.get('tiebreaker_note')),
            winner_team_id: emptyToNull(fd.get('winner_team_id')),
            status: String(fd.get('status') || 'scheduled'),
            kickoff_at: kickoffRaw ? new Date(kickoffRaw).toISOString() : new Date().toISOString(),
            venue_id: emptyToNull(fd.get('venue_id')),
            broadcaster_creator_id: emptyToNull(fd.get('broadcaster_creator_id')),
            fallback_state_code: emptyToNull(fd.get('fallback_state_code')),
            summary_notes: emptyToNull(fd.get('summary_notes')),
          };

          try {
            if (isEdit) {
              await api.patch(`/admin/matches/${rec.id}`, payload, { auth: true });
              await afterMutation('Partida atualizada!');
            } else {
              await api.post('/admin/matches', payload, { auth: true });
              await afterMutation('Partida cadastrada!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? 'Editar Partida' : 'Nova Partida / Desafio Avulso' }),
        el('div', { className: 'form-grid-2' }, [
          field('Torneio', makeSelect('tournament_id', tournamentOptions(catalogs.tournaments), rec?.tournament_id || '')),
          field(
            'Fase *',
            makeSelect(
              'stage',
              [
                { value: 'friendly', label: 'Desafio Avulso' },
                { value: 'group', label: 'Fase de Grupos' },
                { value: 'round_of_16', label: 'Oitavas de Final' },
                { value: 'quarterfinal', label: 'Quartas de Final' },
                { value: 'semifinal', label: 'Semifinal' },
                { value: 'third_place', label: 'Disputa de 3º Lugar' },
                { value: 'final', label: 'Final' },
              ],
              rec?.stage || 'friendly',
            ),
          ),
          field('Equipe Mandante *', makeSelect('home_team_id', teamOptions(catalogs.teams), rec?.home_team_id || '', { required: true })),
          field('Equipe Visitante *', makeSelect('away_team_id', teamOptions(catalogs.teams), rec?.away_team_id || '', { required: true })),
          field('Placar Mandante', el('input', { type: 'number', min: '0', name: 'home_score', className: 'input mono', value: rec?.home_score ?? '' })),
          field('Placar Visitante', el('input', { type: 'number', min: '0', name: 'away_score', className: 'input mono', value: rec?.away_score ?? '' })),
          field('Pênaltis Mandante', el('input', { type: 'number', min: '0', name: 'home_penalty_score', className: 'input mono', value: rec?.home_penalty_score ?? '' })),
          field('Pênaltis Visitante', el('input', { type: 'number', min: '0', name: 'away_penalty_score', className: 'input mono', value: rec?.away_penalty_score ?? '' })),
          field('Critério oficial de desempate (se empate sem pênaltis — RN06)', el('input', { type: 'text', name: 'tiebreaker_note', className: 'input', value: rec?.tiebreaker_note || '', placeholder: 'Ex.: Melhor campanha na fase de grupos' })),
          field('Equipe Vencedora', makeSelect('winner_team_id', teamOptions(catalogs.teams, 'Sem vencedor definido'), rec?.winner_team_id || '')),
          field(
            'Status *',
            makeSelect(
              'status',
              [
                { value: 'scheduled', label: 'Agendada' },
                { value: 'live', label: 'AO VIVO' },
                { value: 'finished', label: 'Encerrada' },
                { value: 'postponed', label: 'Adiada' },
                { value: 'cancelled', label: 'Cancelada' },
              ],
              rec?.status || 'scheduled',
            ),
          ),
          field('Data e Hora *', el('input', { type: 'datetime-local', name: 'kickoff_at', className: 'input mono', required: true, value: toDatetimeLocalValue(rec?.kickoff_at) })),
          field('Posição no chaveamento (slot)', el('input', { type: 'number', min: '1', name: 'bracket_slot', className: 'input mono', value: rec?.bracket_slot ?? '' })),
          field('Ginásio', makeSelect('venue_id', venueOptions(catalogs.venues), rec?.venue_id || '')),
          field('Transmissão', makeSelect('broadcaster_creator_id', creatorOptions(catalogs.creators), rec?.broadcaster_creator_id || '')),
          field('UF de fallback (para desafio sem ginásio)', makeSelect('fallback_state_code', ufOptions(), rec?.fallback_state_code || '', { mono: true })),
        ]),
        field('Resumo / Observações da partida', el('textarea', { name: 'summary_notes', className: 'textarea', text: rec?.summary_notes || '' })),
        el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar partida' : 'Criar partida' }),
          isEdit
            ? el('button', {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                text: 'Cancelar edição',
                onClick: () => {
                  editingRecord = null;
                  renderCurrentSection();
                },
              })
            : null,
        ]),
      ],
    );

    const list = el(
      'div',
      { className: 'form-stack', style: 'gap:0.65rem;' },
      catalogs.matches.map((m) =>
        el('div', { className: 'card', style: 'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;' }, [
          el('div', {}, [
            el('div', { style: 'display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;' }, [
              m.status === 'live'
                ? el('span', { className: 'badge badge--live', text: 'AO VIVO' })
                : el('span', { className: 'badge', text: getMatchStatusLabel(m.status) }),
              el('span', { className: 'badge', text: getMatchStageLabel(m.stage) }),
              m.is_live_stale
                ? el('span', { className: 'badge badge--warning', text: '> 3h AO VIVO' })
                : null,
            ]),
            el('strong', {
              style: 'display:block;margin-top:0.3rem;',
              text: `${m.home_team?.name || 'Mandante'} ${m.home_score ?? '-'} x ${m.away_score ?? '-'} ${m.away_team?.name || 'Visitante'}`,
            }),
            el('span', { className: 'mono text-xs text-muted', text: `${formatDateTime(m.kickoff_at)} · ${m.effective_state_code || ''}` }),
          ]),
          el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' }, [
            el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Gerar Kit Social',
              onClick: () => downloadScoreboardCardPng(m, { format: 'feed' }),
            }),
            el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Editar',
              onClick: () => {
                editingRecord = m;
                renderCurrentSection();
              },
            }),
            el('button', {
              type: 'button',
              className: 'btn btn--danger btn--sm',
              text: 'Remover',
              onClick: () => handleDelete('matches', m.id, 'Partida'),
            }),
          ]),
        ]),
      ),
    );

    return el('div', {}, [form, list]);
  }

  function renderMomentsSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);
    const categories = MOMENT_CATEGORY_OPTIONS.filter((c) => c.value !== 'all');
    const thumbInput = el('input', {
      type: 'url',
      name: 'thumbnail_url',
      className: 'input',
      value: rec?.thumbnail_url || '',
      placeholder: 'https://... (opcional — gerada automaticamente pela prévia)',
    });

    const isFeaturedInput = el('input', { type: 'checkbox', name: 'is_featured' });
    isFeaturedInput.checked = Boolean(rec?.is_featured);
    const isAvailableInput = el('input', { type: 'checkbox', name: 'is_available' });
    isAvailableInput.checked = rec ? Boolean(rec.is_available) : true;
    const isLiveInput = el('input', { type: 'checkbox', name: 'is_live' });
    isLiveInput.checked = Boolean(rec?.is_live);

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {
            title: String(fd.get('title') || '').trim(),
            category: String(fd.get('category') || 'goals'),
            content_type: String(fd.get('content_type') || 'reel'),
            card_size: String(fd.get('card_size') || '9:16'),
            is_live: isLiveInput.checked,
            external_url: String(fd.get('external_url') || '').trim(),
            thumbnail_url: emptyToNull(thumbInput.value),
            duration_seconds: toOptionalInt(fd.get('duration_seconds')),
            creator_id: emptyToNull(fd.get('creator_id')),
            tournament_id: emptyToNull(fd.get('tournament_id')),
            match_id: emptyToNull(fd.get('match_id')),
            player_id: emptyToNull(fd.get('player_id')),
            state_code: emptyToNull(fd.get('state_code')),
            is_featured: isFeaturedInput.checked,
            is_available: isAvailableInput.checked,
          };

          try {
            if (isEdit) {
              await api.patch(`/admin/moments/${rec.id}`, payload, { auth: true });
              await afterMutation('Vídeo 9:16 atualizado!');
            } else {
              await api.post('/admin/moments', payload, { auth: true });
              await afterMutation('Vídeo 9:16 publicado!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? `Editar Vídeo: ${rec.title}` : 'Novo Vídeo 9:16' }),
        el('div', { className: 'form-grid-2' }, [
          field('Título curto *', el('input', { type: 'text', name: 'title', className: 'input', required: true, value: rec?.title || '' })),
          field('Categoria *', makeSelect('category', categories, rec?.category || 'goals', { required: true })),
          field('Tipo no Mosaico (content_type)', makeSelect('content_type', MOMENT_CONTENT_TYPE_OPTIONS, rec?.content_type || 'reel')),
          field('Proporção no Bento (card_size)', makeSelect('card_size', MOMENT_CARD_SIZE_OPTIONS, rec?.card_size || '9:16', { mono: true })),
          field('Link externo público *', el('input', { type: 'url', name: 'external_url', className: 'input', required: true, value: rec?.external_url || '' })),
          field('Duração (segundos)', el('input', { type: 'number', min: '1', name: 'duration_seconds', className: 'input mono', value: rec?.duration_seconds ?? '' })),
          field('Criador / Canal autor', makeSelect('creator_id', creatorOptions(catalogs.creators, 'Nenhum / Independente'), rec?.creator_id || '')),
          field('Jogador vinculado (CB04)', makeSelect('player_id', playerOptions(catalogs.players), rec?.player_id || '')),
          field('Torneio vinculado', makeSelect('tournament_id', tournamentOptions(catalogs.tournaments, 'Nenhum'), rec?.tournament_id || '')),
          field('UF', makeSelect('state_code', ufOptions(), rec?.state_code || '', { mono: true })),
        ]),
        field('URL da capa vertical 9:16 (opcional)', thumbInput),
        createMediaUploadRow('moments', thumbInput),
        el('div', { style: 'display:flex;gap:1.25rem;flex-wrap:wrap;' }, [
          el('label', { style: 'display:flex;align-items:center;gap:0.4rem;font-size:0.875rem;' }, [
            isLiveInput,
            el('span', { text: 'LIVE ativa no mosaico (abre link externo direto)' }),
          ]),
          el('label', { style: 'display:flex;align-items:center;gap:0.4rem;font-size:0.875rem;' }, [
            isFeaturedInput,
            el('span', { text: 'Destaque editorial na Home' }),
          ]),
          el('label', { style: 'display:flex;align-items:center;gap:0.4rem;font-size:0.875rem;' }, [
            isAvailableInput,
            el('span', { text: 'Visível publicamente (desmarque para ocultar — CB01)' }),
          ]),
        ]),
        el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar vídeo' : 'Publicar vídeo' }),
          isEdit
            ? el('button', {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                text: 'Cancelar edição',
                onClick: () => {
                  editingRecord = null;
                  renderCurrentSection();
                },
              })
            : null,
        ]),
      ],
    );

    const list =
      catalogs.moments.length > 0
        ? el(
            'div',
            { className: 'form-stack', style: 'gap:0.65rem;' },
            catalogs.moments.map((mom) =>
              createPublishedMomentRow(mom, {
                onEdit: (target) => {
                  editingRecord = target;
                  renderCurrentSection();
                },
                onDeleted: async () => {
                  await loadAllCatalogs();
                  if (typeof onMutated === 'function') await onMutated();
                  renderCurrentSection();
                },
                onUpdated: (updated) => {
                  catalogs.moments = catalogs.moments.map((item) =>
                    item.id === updated.id ? { ...item, ...updated } : item,
                  );
                },
              }),
            ),
          )
        : el('div', { className: 'card empty-state' }, [
            el('strong', { text: 'Nenhum lance publicado ainda' }),
          ]);

    return el('div', {}, [form, list]);
  }

  function renderPlayersSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);
    const avatarInput = el('input', { type: 'url', name: 'avatar_url', className: 'input', value: rec?.avatar_url || '' });

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {
            nickname: String(fd.get('nickname') || '').trim(),
            full_name: emptyToNull(fd.get('full_name')),
            position: emptyToNull(fd.get('position')),
            city: String(fd.get('city') || '').trim(),
            state_code: String(fd.get('state_code') || '').trim(),
            current_team_id: emptyToNull(fd.get('current_team_id')),
            avatar_url: emptyToNull(avatarInput.value),
            social_url: emptyToNull(fd.get('social_url')),
          };

          try {
            if (isEdit) {
              await api.patch(`/admin/players/${rec.id}`, payload, { auth: true });
              await afterMutation('Jogador atualizado!');
            } else {
              await api.post('/admin/players', payload, { auth: true });
              await afterMutation('Jogador cadastrado!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? `Editar Jogador: ${formatPlayerIdentity(rec)}` : 'Novo Jogador' }),
        el('div', { className: 'form-grid-2' }, [
          field('Apelido de quadra *', el('input', { type: 'text', name: 'nickname', className: 'input', required: true, value: rec?.nickname || '' })),
          field('Nome completo', el('input', { type: 'text', name: 'full_name', className: 'input', value: rec?.full_name || '' })),
          field(
            'Posição',
            makeSelect(
              'position',
              [
                { value: '', label: 'Não informada' },
                { value: 'goalkeeper', label: 'Goleiro' },
                { value: 'defender', label: 'Fixo' },
                { value: 'winger', label: 'Ala' },
                { value: 'pivot', label: 'Pivô' },
                { value: 'universal', label: 'Universal' },
              ],
              rec?.position || '',
            ),
          ),
          field('Cidade *', el('input', { type: 'text', name: 'city', className: 'input', required: true, value: rec?.city || '' })),
          field('UF *', makeSelect('state_code', ufOptions(), rec?.state_code || '', { required: true, mono: true })),
          field('Equipe recente', makeSelect('current_team_id', teamOptions(catalogs.teams, 'Sem equipe'), rec?.current_team_id || '')),
          field('Perfil social (opcional)', el('input', { type: 'url', name: 'social_url', className: 'input', value: rec?.social_url || '' })),
          field('URL da foto/avatar', avatarInput),
        ]),
        createMediaUploadRow('players', avatarInput),
        el('div', { style: 'display:flex;gap:0.5rem;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar jogador' : 'Criar jogador' }),
          isEdit ? el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Cancelar', onClick: () => { editingRecord = null; renderCurrentSection(); } }) : null,
        ]),
      ],
    );

    const list = el(
      'div',
      { className: 'form-stack', style: 'gap:0.65rem;' },
      catalogs.players.map((p) =>
        el('div', { className: 'card', style: 'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;' }, [
          el('div', {}, [
            el('strong', { text: formatPlayerIdentity(p) }),
            el('div', { className: 'text-xs text-muted', text: getPositionLabel(p.position) }),
          ]),
          el('div', { style: 'display:flex;gap:0.4rem;' }, [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Editar', onClick: () => { editingRecord = p; renderCurrentSection(); } }),
            el('button', { type: 'button', className: 'btn btn--danger btn--sm', text: 'Remover', onClick: () => handleDelete('players', p.id, 'Jogador') }),
          ]),
        ]),
      ),
    );

    return el('div', {}, [form, list]);
  }

  function renderTeamsSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);
    const badgeInput = el('input', { type: 'url', name: 'badge_url', className: 'input', value: rec?.badge_url || '' });

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {
            name: String(fd.get('name') || '').trim(),
            short_name: String(fd.get('short_name') || '').trim().toUpperCase(),
            city: String(fd.get('city') || '').trim(),
            state_code: String(fd.get('state_code') || '').trim(),
            badge_url: emptyToNull(badgeInput.value),
          };
          try {
            if (isEdit) {
              await api.patch(`/admin/teams/${rec.id}`, payload, { auth: true });
              await afterMutation('Equipe atualizada!');
            } else {
              await api.post('/admin/teams', payload, { auth: true });
              await afterMutation('Equipe cadastrada!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? `Editar Equipe: ${rec.name}` : 'Nova Equipe (Cadastro de Apoio)' }),
        el('div', { className: 'form-grid-2' }, [
          field('Nome oficial *', el('input', { type: 'text', name: 'name', className: 'input', required: true, value: rec?.name || '' })),
          field('Sigla (2–10 letras) *', el('input', { type: 'text', name: 'short_name', className: 'input mono', required: true, value: rec?.short_name || '' })),
          field('Cidade *', el('input', { type: 'text', name: 'city', className: 'input', required: true, value: rec?.city || '' })),
          field('UF *', makeSelect('state_code', ufOptions(), rec?.state_code || '', { required: true, mono: true })),
        ]),
        field('URL do escudo', badgeInput),
        createMediaUploadRow('teams', badgeInput),
        el('div', { style: 'display:flex;gap:0.5rem;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar equipe' : 'Criar equipe' }),
          isEdit ? el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Cancelar', onClick: () => { editingRecord = null; renderCurrentSection(); } }) : null,
        ]),
      ],
    );

    const list = el(
      'div',
      { className: 'form-stack', style: 'gap:0.65rem;' },
      catalogs.teams.map((tm) =>
        el('div', { className: 'card', style: 'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;' }, [
          el('div', {}, [
            el('strong', { text: `${tm.name} (${tm.short_name})` }),
            el('div', { className: 'mono text-xs text-muted', text: `${tm.city}/${tm.state_code}` }),
          ]),
          el('div', { style: 'display:flex;gap:0.4rem;' }, [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Editar', onClick: () => { editingRecord = tm; renderCurrentSection(); } }),
            el('button', { type: 'button', className: 'btn btn--danger btn--sm', text: 'Remover', onClick: () => handleDelete('teams', tm.id, 'Equipe') }),
          ]),
        ]),
      ),
    );

    return el('div', {}, [form, list]);
  }

  function renderCreatorsSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);
    const avatarInput = el('input', { type: 'url', name: 'avatar_url', className: 'input', value: rec?.avatar_url || '' });
    const featuredInput = el('input', { type: 'checkbox', name: 'is_featured' });
    featuredInput.checked = Boolean(rec?.is_featured);

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {
            name: String(fd.get('name') || '').trim(),
            handle: emptyToNull(fd.get('handle')),
            role: String(fd.get('role') || 'media'),
            city: emptyToNull(fd.get('city')),
            state_code: String(fd.get('state_code') || '').trim(),
            external_url: String(fd.get('external_url') || '').trim(),
            avatar_url: emptyToNull(avatarInput.value),
            bio: emptyToNull(fd.get('bio')),
            is_featured: featuredInput.checked,
          };
          try {
            if (isEdit) {
              await api.patch(`/admin/creators/${rec.id}`, payload, { auth: true });
              await afterMutation('Criador/Canal atualizado!');
            } else {
              await api.post('/admin/creators', payload, { auth: true });
              await afterMutation('Criador/Canal cadastrado!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? `Editar Canal: ${rec.name}` : 'Novo Criador / Canal' }),
        el('div', { className: 'form-grid-2' }, [
          field('Nome *', el('input', { type: 'text', name: 'name', className: 'input', required: true, value: rec?.name || '' })),
          field('@handle', el('input', { type: 'text', name: 'handle', className: 'input mono', value: rec?.handle || '' })),
          field(
            'Atuação *',
            makeSelect(
              'role',
              [
                { value: 'broadcaster', label: 'Transmissão' },
                { value: 'media', label: 'Mídia Independente' },
                { value: 'narrator', label: 'Narrador' },
                { value: 'influencer', label: 'Influenciador' },
                { value: 'editor', label: 'Editor' },
              ],
              rec?.role || 'media',
            ),
          ),
          field('Cidade', el('input', { type: 'text', name: 'city', className: 'input', value: rec?.city || '' })),
          field('UF *', makeSelect('state_code', ufOptions(), rec?.state_code || '', { required: true, mono: true })),
          field('Link principal *', el('input', { type: 'url', name: 'external_url', className: 'input', required: true, value: rec?.external_url || '' })),
        ]),
        field('Bio', el('textarea', { name: 'bio', className: 'textarea', text: rec?.bio || '' })),
        field('URL do avatar', avatarInput),
        createMediaUploadRow('creators', avatarInput),
        el('label', { style: 'display:flex;align-items:center;gap:0.4rem;font-size:0.875rem;' }, [
          featuredInput,
          el('span', { text: 'Destaque editorial na faixa da Home' }),
        ]),
        el('div', { style: 'display:flex;gap:0.5rem;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar canal' : 'Criar canal' }),
          isEdit ? el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Cancelar', onClick: () => { editingRecord = null; renderCurrentSection(); } }) : null,
        ]),
      ],
    );

    const list = el(
      'div',
      { className: 'form-stack', style: 'gap:0.65rem;' },
      catalogs.creators.map((c) =>
        el('div', { className: 'card', style: 'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;' }, [
          el('div', {}, [
            el('strong', { text: c.name }),
            el('div', { className: 'text-xs text-muted', text: `${getCreatorRoleLabel(c.role)} · ${c.state_code}` }),
          ]),
          el('div', { style: 'display:flex;gap:0.4rem;' }, [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Editar', onClick: () => { editingRecord = c; renderCurrentSection(); } }),
            el('button', { type: 'button', className: 'btn btn--danger btn--sm', text: 'Remover', onClick: () => handleDelete('creators', c.id, 'Criador') }),
          ]),
        ]),
      ),
    );

    return el('div', {}, [form, list]);
  }

  function renderVenuesSection() {
    const rec = editingRecord;
    const isEdit = Boolean(rec);
    const photoInput = el('input', { type: 'url', name: 'photo_url', className: 'input', value: rec?.photo_url || '' });

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const payload = {
            name: String(fd.get('name') || '').trim(),
            city: String(fd.get('city') || '').trim(),
            state_code: String(fd.get('state_code') || '').trim(),
            neighborhood: emptyToNull(fd.get('neighborhood')),
            address_reference: emptyToNull(fd.get('address_reference')),
            photo_url: emptyToNull(photoInput.value),
          };
          try {
            if (isEdit) {
              await api.patch(`/admin/venues/${rec.id}`, payload, { auth: true });
              await afterMutation('Ginásio atualizado!');
            } else {
              await api.post('/admin/venues', payload, { auth: true });
              await afterMutation('Ginásio cadastrado!');
            }
          } catch (err) {
            showToast(err.message, 'error');
          }
        },
      },
      [
        el('h3', { text: isEdit ? `Editar Ginásio: ${rec.name}` : 'Novo Ginásio' }),
        el('div', { className: 'form-grid-2' }, [
          field('Nome *', el('input', { type: 'text', name: 'name', className: 'input', required: true, value: rec?.name || '' })),
          field('Cidade *', el('input', { type: 'text', name: 'city', className: 'input', required: true, value: rec?.city || '' })),
          field('UF *', makeSelect('state_code', ufOptions(), rec?.state_code || '', { required: true, mono: true })),
          field('Bairro', el('input', { type: 'text', name: 'neighborhood', className: 'input', value: rec?.neighborhood || '' })),
        ]),
        field('Endereço / Referência', el('input', { type: 'text', name: 'address_reference', className: 'input', value: rec?.address_reference || '' })),
        field('URL da foto', photoInput),
        createMediaUploadRow('venues', photoInput),
        el('div', { style: 'display:flex;gap:0.5rem;' }, [
          el('button', { type: 'submit', className: 'btn btn--primary btn--sm', text: isEdit ? 'Salvar ginásio' : 'Criar ginásio' }),
          isEdit ? el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Cancelar', onClick: () => { editingRecord = null; renderCurrentSection(); } }) : null,
        ]),
      ],
    );

    const list = el(
      'div',
      { className: 'form-stack', style: 'gap:0.65rem;' },
      catalogs.venues.map((v) =>
        el('div', { className: 'card', style: 'padding:0.9rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;' }, [
          el('div', {}, [
            el('strong', { text: v.name }),
            el('div', { className: 'mono text-xs text-muted', text: `${v.city}/${v.state_code}` }),
          ]),
          el('div', { style: 'display:flex;gap:0.4rem;' }, [
            el('button', { type: 'button', className: 'btn btn--secondary btn--sm', text: 'Editar', onClick: () => { editingRecord = v; renderCurrentSection(); } }),
            el('button', { type: 'button', className: 'btn btn--danger btn--sm', text: 'Remover', onClick: () => handleDelete('venues', v.id, 'Ginásio') }),
          ]),
        ]),
      ),
    );

    return el('div', {}, [form, list]);
  }

  function renderCurrentSection() {
    clearNode(bodySlot);
    if (activeSection === 'tournaments') bodySlot.appendChild(renderTournamentsSection());
    else if (activeSection === 'matches') bodySlot.appendChild(renderMatchesSection());
    else if (activeSection === 'moments') bodySlot.appendChild(renderMomentsSection());
    else if (activeSection === 'players') bodySlot.appendChild(renderPlayersSection());
    else if (activeSection === 'teams') bodySlot.appendChild(renderTeamsSection());
    else if (activeSection === 'creators') bodySlot.appendChild(renderCreatorsSection());
    else if (activeSection === 'venues') bodySlot.appendChild(renderVenuesSection());
  }

  bodySlot.appendChild(el('div', { className: 'skeleton', style: 'min-height:200px;' }));
  try {
    await loadAllCatalogs();
    renderSubNav();
    renderCurrentSection();
  } catch (error) {
    clearNode(bodySlot);
    showToast(error.message || 'Erro ao carregar catálogos editoriais.', 'error');
  }
}
