import { BRAZILIAN_STATE_CODES } from '../config.js';
import { api, parseStandingsImage } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  getArchiveDocTypeLabel,
  getTournamentStatusLabel,
} from '../utils/formatters.js';
import { showToast } from './toast.js';

const STATUS_OPTIONS = Object.freeze([
  { value: 'ongoing', label: 'Em andamento' },
  { value: 'upcoming', label: 'Em breve' },
  { value: 'archived', label: 'Arquivo histórico' },
  { value: 'finished', label: 'Encerrado' },
]);

const DOC_TYPE_OPTIONS = Object.freeze([
  { value: 'scoresheet', label: 'Súmula' },
  { value: 'photo', label: 'Registro Histórico (Foto)' },
  { value: 'document', label: 'Regulamento / Tabela Oficial' },
  { value: 'story', label: 'Relato / Memória' },
]);

function field(label, control) {
  return el('label', { className: 'field' }, [
    el('span', { className: 'field__label', text: label }),
    control,
  ]);
}

function makeSelect(name, options, selectedValue = '', { mono = false } = {}) {
  return el(
    'select',
    { name, className: `select ${mono ? 'mono' : ''}`.trim() },
    options.map((opt) =>
      el('option', {
        value: opt.value,
        selected: String(opt.value) === String(selectedValue ?? ''),
        text: opt.label,
      }),
    ),
  );
}

function emptyToNull(v) {
  const s = String(v ?? '').trim();
  return s === '' ? null : s;
}

function formatGoalDiff(gf, ga) {
  const diff = (Number(gf) || 0) - (Number(ga) || 0);
  return diff > 0 ? `+${diff}` : String(diff);
}

export async function mountAdminTournamentPanel(
  container,
  { onMutated = null } = {},
) {
  clearNode(container);
  container.appendChild(el('div', { className: 'skeleton', style: 'min-height:200px;' }));

  let tournaments = [];
  let editingTournament = null;
  let activeStandingsTournament = null;
  let activeArchiveTournament = null;

  async function fetchTournaments() {
    const res = await api.get('/admin/tournaments', { auth: true, query: { limit: 100 } });
    tournaments = res.data || [];
  }

  async function renderStandingsDrawer(tournament) {
    const drawer = el('div', { className: 'card form-stack', style: 'padding:1.25rem;margin-bottom:1.25rem;' });
    drawer.appendChild(el('div', { className: 'skeleton', style: 'min-height:140px;' }));

    let rows = [];
    try {
      const res = await api.get(`/admin/tournaments/${tournament.id}/standings`, { auth: true });
      rows = (res.data || []).map((r) => ({ ...r }));
    } catch {
      rows = [];
    }

    if (rows.length === 0) {
      rows.push({
        group_name: 'Classificação Geral',
        position: 1,
        team_name: '',
        points: 0,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goals_for: 0,
        goals_against: 0,
      });
    }

    const aiStatusSlot = el('div');
    const tableBody = el('tbody');

    function rebuildRows() {
      clearNode(tableBody);
      rows.forEach((row, index) => {
        const sgCell = el('td', {
          className: 'mono',
          text: formatGoalDiff(row.goals_for, row.goals_against),
        });

        const makeNumInput = (key, width = '56px', onChangeExtra = null) =>
          el('input', {
            type: 'number',
            className: 'input mono',
            style: `width:${width};min-height:32px;padding:0.2rem 0.35rem;font-size:0.75rem;`,
            value: String(row[key] ?? 0),
            onInput: (e) => {
              row[key] = e.target.value === '' ? 0 : Number(e.target.value);
              if (typeof onChangeExtra === 'function') onChangeExtra();
            },
          });

        const updateSg = () => {
          sgCell.textContent = formatGoalDiff(row.goals_for, row.goals_against);
        };

        tableBody.appendChild(
          el('tr', {}, [
            el('td', {}, [
              el('input', {
                type: 'text',
                className: 'input',
                style: 'min-width:110px;min-height:32px;padding:0.2rem 0.4rem;font-size:0.75rem;',
                value: row.group_name || 'Classificação Geral',
                onInput: (e) => {
                  row.group_name = e.target.value;
                },
              }),
            ]),
            el('td', {}, [makeNumInput('position', '48px')]),
            el('td', {}, [
              el('input', {
                type: 'text',
                className: 'input',
                style: 'min-width:140px;min-height:32px;padding:0.2rem 0.4rem;font-size:0.75rem;',
                placeholder: 'Nome da equipe',
                value: row.team_name || '',
                onInput: (e) => {
                  row.team_name = e.target.value;
                },
              }),
            ]),
            el('td', {}, [makeNumInput('points')]),
            el('td', {}, [makeNumInput('played')]),
            el('td', {}, [makeNumInput('wins')]),
            el('td', {}, [makeNumInput('draws')]),
            el('td', {}, [makeNumInput('losses')]),
            el('td', {}, [makeNumInput('goals_for', '56px', updateSg)]),
            el('td', {}, [makeNumInput('goals_against', '56px', updateSg)]),
            sgCell,
            el('td', {}, [
              el('button', {
                type: 'button',
                className: 'btn btn--danger btn--sm',
                text: '✕',
                'aria-label': 'Remover linha',
                onClick: () => {
                  rows.splice(index, 1);
                  rebuildRows();
                },
              }),
            ]),
          ]),
        );
      });
    }

    // AI Print / Screenshot Import Widget (Draft-only — never auto-saves)
    const printInput = el('input', {
      type: 'file',
      className: 'input',
      accept: 'image/png,image/jpeg,image/webp',
    });

    const parseBtn = el('button', {
      type: 'button',
      className: 'btn btn--primary btn--sm',
      text: 'Ler print da tabela (IA)',
      onClick: async () => {
        const file = printInput.files?.[0];
        if (!file) {
          showToast('Selecione o print da tabela (PNG, JPG ou WEBP) primeiro.', 'error');
          return;
        }
        clearNode(aiStatusSlot);
        parseBtn.disabled = true;
        parseBtn.textContent = 'Lendo print...';

        try {
          const fd = new FormData();
          fd.append('image', file);
          const { data } = await parseStandingsImage(tournament.id, fd);
          if (data?.rows && data.rows.length > 0) {
            rows = data.rows.map((r) => ({ ...r }));
            rebuildRows();
            aiStatusSlot.appendChild(
              el('div', {
                className: 'alert-banner alert-banner--warning',
                role: 'status',
                text: `Rascunho carregado (${rows.length} equipes via ${data.provider || 'IA'}). Revise antes de salvar — nada foi gravado no banco ainda.`,
              }),
            );
            showToast('Rascunho extraído! Revise antes de salvar.', 'success', 5500);
          } else {
            showToast('Nenhuma linha reconhecida. Preencha a tabela manualmente abaixo.', 'info', 5000);
          }
        } catch (err) {
          const msg = err.message || 'Erro ao analisar print da tabela.';
          aiStatusSlot.appendChild(
            el('div', { className: 'alert-banner alert-banner--warning', text: msg }),
          );
          showToast(msg, 'error', 6000);
        } finally {
          parseBtn.disabled = false;
          parseBtn.textContent = 'Ler print da tabela (IA)';
        }
      },
    });

    const saveStandingsBtn = el('button', {
      type: 'button',
      className: 'btn btn--primary btn--sm',
      text: 'Salvar tabela de classificação',
      onClick: async () => {
        const validRows = rows
          .filter((r) => String(r.team_name || '').trim().length > 0)
          .map((r, idx) => ({
            group_name: String(r.group_name || 'Classificação Geral').trim() || 'Classificação Geral',
            position: Math.max(1, Number(r.position) || idx + 1),
            team_name: String(r.team_name).trim(),
            points: Number(r.points) || 0,
            played: Math.max(0, Number(r.played) || 0),
            wins: Math.max(0, Number(r.wins) || 0),
            draws: Math.max(0, Number(r.draws) || 0),
            losses: Math.max(0, Number(r.losses) || 0),
            goals_for: Math.max(0, Number(r.goals_for) || 0),
            goals_against: Math.max(0, Number(r.goals_against) || 0),
          }));

        saveStandingsBtn.disabled = true;
        saveStandingsBtn.textContent = 'Salvando...';
        try {
          await api.put(
            `/admin/tournaments/${tournament.id}/standings`,
            { rows: validRows },
            { auth: true },
          );
          clearNode(aiStatusSlot);
          showToast(`Tabela de ${tournament.name} salva (${validRows.length} equipes)!`, 'success');
          if (typeof onMutated === 'function') await onMutated();
        } catch (err) {
          showToast(err.message || 'Erro ao salvar classificação.', 'error');
        } finally {
          saveStandingsBtn.disabled = false;
          saveStandingsBtn.textContent = 'Salvar tabela de classificação';
        }
      },
    });

    rebuildRows();

    clearNode(drawer);
    drawer.appendChild(
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
        el('h3', { text: `Tabela de Classificação · ${tournament.name}` }),
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Fechar editor',
          onClick: () => {
            activeStandingsTournament = null;
            renderAll();
          },
        }),
      ]),
    );

    drawer.appendChild(
      el('div', { className: 'card form-stack', style: 'padding:0.85rem;background-color:#09090B;gap:0.6rem;' }, [
        el('span', { className: 'field__label', text: 'Importar tabela a partir de print do Instagram (Visão IA)' }),
        el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;' }, [
          el('div', { style: 'flex:1;min-width:200px;' }, [printInput]),
          parseBtn,
        ]),
        aiStatusSlot,
      ]),
    );

    drawer.appendChild(
      el('div', { className: 'standings-table-wrap' }, [
        el('table', { className: 'standings-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Grupo' }),
              el('th', { text: '#' }),
              el('th', { text: 'Time' }),
              el('th', { text: 'PTS' }),
              el('th', { text: 'J' }),
              el('th', { text: 'V' }),
              el('th', { text: 'E' }),
              el('th', { text: 'D' }),
              el('th', { text: 'GP' }),
              el('th', { text: 'GC' }),
              el('th', { text: 'SG' }),
              el('th', { text: '' }),
            ]),
          ]),
          tableBody,
        ]),
      ]),
    );

    drawer.appendChild(
      el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, [
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: '+ Adicionar equipe',
          onClick: () => {
            const lastGroup = rows[rows.length - 1]?.group_name || 'Classificação Geral';
            rows.push({
              group_name: lastGroup,
              position: rows.length + 1,
              team_name: '',
              points: 0,
              played: 0,
              wins: 0,
              draws: 0,
              losses: 0,
              goals_for: 0,
              goals_against: 0,
            });
            rebuildRows();
          },
        }),
        saveStandingsBtn,
      ]),
    );

    return drawer;
  }

  async function renderArchiveDrawer(tournament) {
    const drawer = el('div', { className: 'card form-stack', style: 'padding:1.25rem;margin-bottom:1.25rem;' });
    let archives = [];
    try {
      const res = await api.get(`/admin/tournaments/${tournament.id}/archives`, { auth: true });
      archives = res.data || [];
    } catch {
      archives = [];
    }

    const mediaUrlInput = el('input', {
      type: 'url',
      name: 'media_url',
      className: 'input',
      placeholder: 'https://... (opcional se anexar arquivo abaixo)',
    });
    const fileInput = el('input', {
      type: 'file',
      name: 'file',
      className: 'input',
      accept: 'image/png,image/jpeg,image/webp,application/pdf',
    });

    const addArchiveForm = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1rem;background-color:#09090B;gap:0.75rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(addArchiveForm);
          const selectedFile = fileInput.files?.[0] || null;

          try {
            if (selectedFile) {
              const uploadFd = new FormData();
              uploadFd.append('title', String(fd.get('title') || '').trim());
              uploadFd.append('doc_type', String(fd.get('doc_type') || 'scoresheet'));
              if (emptyToNull(fd.get('recorded_year'))) {
                uploadFd.append('recorded_year', String(fd.get('recorded_year')).trim());
              }
              if (emptyToNull(fd.get('source_credit'))) {
                uploadFd.append('source_credit', String(fd.get('source_credit')).trim());
              }
              if (emptyToNull(fd.get('notes'))) {
                uploadFd.append('notes', String(fd.get('notes')).trim());
              }
              uploadFd.append('file', selectedFile);
              await api.postForm(`/admin/tournaments/${tournament.id}/archives`, uploadFd, {
                auth: true,
              });
            } else {
              const payload = {
                title: String(fd.get('title') || '').trim(),
                doc_type: String(fd.get('doc_type') || 'scoresheet'),
                recorded_year: emptyToNull(fd.get('recorded_year')),
                source_credit: emptyToNull(fd.get('source_credit')),
                media_url: emptyToNull(mediaUrlInput.value),
                notes: emptyToNull(fd.get('notes')),
              };
              await api.post(`/admin/tournaments/${tournament.id}/archives`, payload, {
                auth: true,
              });
            }
            showToast('Documento adicionado ao Acervo Histórico!', 'success');
            if (typeof onMutated === 'function') await onMutated();
            await renderAll();
          } catch (err) {
            showToast(err.message || 'Erro ao salvar documento.', 'error');
          }
        },
      },
      [
        el('strong', { text: 'Adicionar documento / súmula / foto histórica' }),
        el('div', { className: 'form-grid-2' }, [
          field(
            'Título do documento *',
            el('input', {
              type: 'text',
              name: 'title',
              className: 'input',
              required: true,
              placeholder: 'Ex.: Súmula Original — Final 2019',
            }),
          ),
          field('Tipo *', makeSelect('doc_type', DOC_TYPE_OPTIONS, 'scoresheet')),
          field(
            'Ano do registro',
            el('input', {
              type: 'number',
              name: 'recorded_year',
              className: 'input mono',
              placeholder: 'Ex.: 2019',
            }),
          ),
          field(
            'Crédito / Fonte',
            el('input', {
              type: 'text',
              name: 'source_credit',
              className: 'input',
              placeholder: 'Ex.: Acervo Presidência do Torneio',
            }),
          ),
        ]),
        field('Arquivo digitalizado (PNG, JPG, WEBP ou PDF — até 10 MB)', fileInput),
        field('Ou URL externa HTTPS da imagem / PDF', mediaUrlInput),
        field(
          'Transcrição / Notas históricas',
          el('textarea', {
            name: 'notes',
            className: 'textarea',
            placeholder: 'Contexto, escalação, placar ou transcrição da súmula...',
          }),
        ),
        el('button', {
          type: 'submit',
          className: 'btn btn--primary btn--sm',
          style: 'align-self:flex-start;',
          text: 'Salvar no Acervo',
        }),
      ],
    );

    drawer.appendChild(
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;' }, [
        el('h3', { text: `Acervo & Súmulas · ${tournament.name}` }),
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Fechar acervo',
          onClick: () => {
            activeArchiveTournament = null;
            renderAll();
          },
        }),
      ]),
    );
    drawer.appendChild(addArchiveForm);

    if (archives.length > 0) {
      drawer.appendChild(
        el(
          'div',
          { className: 'form-stack', style: 'gap:0.6rem;' },
          archives.map((doc) => {
            const safeMedia = safeUrl(doc.media_url);
            return el(
              'div',
              {
                className: 'card',
                style:
                  'padding:0.85rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;',
              },
              [
                el('div', { style: 'min-width:0;flex:1;' }, [
                  el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' }, [
                    el('span', { className: 'badge', text: getArchiveDocTypeLabel(doc.doc_type) }),
                    doc.recorded_year
                      ? el('span', { className: 'badge mono', text: String(doc.recorded_year) })
                      : null,
                  ]),
                  el('strong', { style: 'display:block;margin-top:0.25rem;', text: doc.title }),
                  doc.source_credit
                    ? el('span', { className: 'text-xs text-muted', text: `Fonte: ${doc.source_credit}` })
                    : null,
                ]),
                el('div', { style: 'display:flex;gap:0.4rem;' }, [
                  safeMedia
                    ? el('a', {
                        href: safeMedia,
                        target: '_blank',
                        rel: 'noopener noreferrer',
                        className: 'btn btn--secondary btn--sm',
                        text: 'Abrir ↗',
                      })
                    : null,
                  el('button', {
                    type: 'button',
                    className: 'btn btn--danger btn--sm',
                    text: 'Remover',
                    onClick: async () => {
                      if (!window.confirm(`Remover "${doc.title}" do acervo?`)) return;
                      try {
                        await api.delete(`/admin/tournaments/${tournament.id}/archives/${doc.id}`, {
                          auth: true,
                        });
                        showToast('Documento removido.', 'success');
                        await renderAll();
                      } catch (err) {
                        showToast(err.message || 'Erro ao remover documento.', 'error');
                      }
                    },
                  }),
                ]),
              ],
            );
          }),
        ),
      );
    } else {
      drawer.appendChild(
        el('span', { className: 'text-xs text-muted', text: 'Nenhum documento cadastrado ainda neste torneio.' }),
      );
    }

    return drawer;
  }

  async function renderAll() {
    await fetchTournaments();
    clearNode(container);

    if (activeStandingsTournament) {
      container.appendChild(await renderStandingsDrawer(activeStandingsTournament));
    }
    if (activeArchiveTournament) {
      container.appendChild(await renderArchiveDrawer(activeArchiveTournament));
    }

    const rec = editingTournament;
    const isEdit = Boolean(rec);

    const form = el(
      'form',
      {
        className: 'card form-stack',
        style: 'padding:1.25rem;margin-bottom:1.25rem;',
        onSubmit: async (e) => {
          e.preventDefault();
          const fd = new FormData(form);
          const yearRaw = emptyToNull(fd.get('season_year'));
          const payload = {
            name: String(fd.get('name') || '').trim(),
            slug: emptyToNull(fd.get('slug')) || undefined,
            edition: emptyToNull(fd.get('edition')) || yearRaw || String(new Date().getFullYear()),
            season_year: yearRaw ? Number(yearRaw) : undefined,
            city: String(fd.get('city') || '').trim(),
            state_code: String(fd.get('state_code') || 'PA').trim(),
            status: String(fd.get('status') || 'ongoing'),
            start_date: emptyToNull(fd.get('start_date')),
            cover_url: emptyToNull(fd.get('cover_url')),
            champion_team: emptyToNull(fd.get('champion_team')),
            runner_up_team: emptyToNull(fd.get('runner_up_team')),
            description: emptyToNull(fd.get('description')),
          };

          try {
            if (isEdit) {
              await api.patch(`/admin/tournaments/${rec.id}`, payload, { auth: true });
              showToast('Torneio atualizado!', 'success');
            } else {
              await api.post('/admin/tournaments', payload, { auth: true });
              showToast('Torneio cadastrado!', 'success');
            }
            editingTournament = null;
            if (typeof onMutated === 'function') await onMutated();
            await renderAll();
          } catch (err) {
            showToast(err.message || 'Erro ao salvar torneio.', 'error');
          }
        },
      },
      [
        el('h3', {
          text: isEdit ? `Editar Torneio: ${rec.name}` : 'Novo Torneio / Competição Histórica',
        }),
        el('div', { className: 'form-grid-2' }, [
          field(
            'Nome da competição *',
            el('input', {
              type: 'text',
              name: 'name',
              className: 'input',
              required: true,
              value: rec?.name || '',
              placeholder: 'Ex.: Série A de Benevides',
            }),
          ),
          field(
            'Slug (opcional — gerado automático)',
            el('input', {
              type: 'text',
              name: 'slug',
              className: 'input mono',
              value: rec?.slug || '',
              placeholder: 'serie-a-benevides-2026',
            }),
          ),
          field(
            'Ano / Temporada *',
            el('input', {
              type: 'number',
              name: 'season_year',
              className: 'input mono',
              value: rec?.season_year || rec?.edition || new Date().getFullYear(),
            }),
          ),
          field(
            'Edição',
            el('input', {
              type: 'text',
              name: 'edition',
              className: 'input mono',
              value: rec?.edition || '',
            }),
          ),
          field(
            'Cidade *',
            el('input', {
              type: 'text',
              name: 'city',
              className: 'input',
              required: true,
              value: rec?.city || '',
              placeholder: 'Ex.: Benevides',
            }),
          ),
          field(
            'UF *',
            makeSelect(
              'state_code',
              BRAZILIAN_STATE_CODES.map((uf) => ({ value: uf, label: uf })),
              rec?.state_code || 'PA',
              { mono: true },
            ),
          ),
          field('Status *', makeSelect('status', STATUS_OPTIONS, rec?.status || 'ongoing')),
          field(
            'Data de início (opcional p/ histórico)',
            el('input', {
              type: 'date',
              name: 'start_date',
              className: 'input mono',
              value: rec?.start_date || '',
            }),
          ),
          field(
            'Campeão (se encerrado/histórico)',
            el('input', {
              type: 'text',
              name: 'champion_team',
              className: 'input',
              value:
                rec?.champion_team_name ||
                (typeof rec?.champion_team === 'string' ? rec.champion_team : '') ||
                '',
              placeholder: 'Ex.: Atlético Itaituba',
            }),
          ),
          field(
            'Vice-campeão',
            el('input', {
              type: 'text',
              name: 'runner_up_team',
              className: 'input',
              value: rec?.runner_up_team_name || rec?.runner_up_team || '',
            }),
          ),
        ]),
        field(
          'URL da Capa / Banner (opcional)',
          el('input', {
            type: 'url',
            name: 'cover_url',
            className: 'input',
            value: rec?.cover_url || '',
            placeholder: 'https://...',
          }),
        ),
        field(
          'Contexto Histórico / Descrição Jornalística',
          el('textarea', {
            name: 'description',
            className: 'textarea',
            text: rec?.description || '',
          }),
        ),
        el('div', { style: 'display:flex;gap:0.5rem;flex-wrap:wrap;' }, [
          el('button', {
            type: 'submit',
            className: 'btn btn--primary btn--sm',
            text: isEdit ? 'Salvar alterações' : 'Cadastrar torneio',
          }),
          isEdit
            ? el('button', {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                text: 'Cancelar edição',
                onClick: () => {
                  editingTournament = null;
                  renderAll();
                },
              })
            : null,
        ]),
      ],
    );

    container.appendChild(form);

    const listEl = el(
      'div',
      { className: 'form-stack', style: 'gap:0.75rem;' },
      tournaments.map((t) =>
        el(
          'div',
          {
            className: 'card',
            style:
              'padding:1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;',
          },
          [
            el('div', { style: 'min-width:0;flex:1;' }, [
              el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
                el('span', {
                  className: t.status === 'ongoing' ? 'badge badge--live' : 'badge',
                  text: getTournamentStatusLabel(t.status),
                }),
                el('span', {
                  className: 'badge mono',
                  text: `${t.city}/${t.state_code} · ${t.season_year || t.edition}`,
                }),
                el('span', {
                  className: 'badge mono',
                  text: `${t.moments_count || 0} lances · ${t.archives_count || 0} docs`,
                }),
              ]),
              el('strong', { style: 'display:block;margin-top:0.3rem;', text: t.name }),
              el('span', { className: 'mono text-xs text-subtle', text: `/tournaments/${t.slug}` }),
            ]),
            el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;' }, [
              el('button', {
                type: 'button',
                className: 'btn btn--primary btn--sm',
                text: 'Tabela & Print IA',
                onClick: () => {
                  activeStandingsTournament = t;
                  activeArchiveTournament = null;
                  renderAll();
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                text: 'Acervo & Súmulas',
                onClick: () => {
                  activeArchiveTournament = t;
                  activeStandingsTournament = null;
                  renderAll();
                },
              }),
              el('button', {
                type: 'button',
                className: 'btn btn--secondary btn--sm',
                text: 'Editar',
                onClick: () => {
                  editingTournament = t;
                  renderAll();
                },
              }),
            ]),
          ],
        ),
      ),
    );

    container.appendChild(listEl);
  }

  await renderAll();
}

export const mountAdminTournamentsArchivePanel = mountAdminTournamentPanel;
