import { api } from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import { formatDateTime } from '../utils/formatters.js';
import { showToast } from './toast.js';

const CATEGORY_HINT_OPTIONS = Object.freeze([
  'Gols',
  'Highlights',
  'Edits',
  'Narrações',
  'Dribles',
  'Defesas',
  'Memes',
  'Torcida',
]);

function renderCookieHealthBadge(cookieHealth) {
  const status = cookieHealth?.status || 'missing';
  const label = cookieHealth?.label || 'Status indisponível';
  if (status === 'ok' || status === 'apify') {
    return el('span', { className: 'badge badge--success', text: label });
  }
  if (status === 'expired') {
    return el('span', { className: 'badge badge--danger', text: label });
  }
  return el('span', { className: 'badge badge--warning', text: label });
}

export async function mountAdminRadarPanel(container, { onQueueUpdated = null } = {}) {
  clearNode(container);
  container.appendChild(el('div', { className: 'skeleton', style: 'min-height:200px;' }));

  async function loadAndRender() {
    try {
      const { data } = await api.get('/admin/radar/profiles', { auth: true });
      const profiles = data?.profiles || [];
      const status = data?.status || {};

      clearNode(container);

      // 1. Health & Run-All Header Bar
      const runAllBtn = el('button', {
        type: 'button',
        className: 'btn btn--primary btn--sm',
        text: 'Varrer todos agora',
        onClick: async () => {
          runAllBtn.disabled = true;
          runAllBtn.textContent = 'Varrendo...';
          try {
            const res = await api.post('/admin/radar/run', {}, { auth: true });
            const summary = res.data;
            showToast(
              `Radar concluído: +${summary.queued_items} novo(s) na fila de pendentes (${summary.skipped_duplicates} duplicado(s) ignorado(s)).`,
              summary.errors > 0 ? 'info' : 'success',
              5500,
            );
            if (typeof onQueueUpdated === 'function') await onQueueUpdated();
            await loadAndRender();
          } catch (err) {
            showToast(err.message || 'Erro ao executar varredura do radar.', 'error');
            runAllBtn.disabled = false;
            runAllBtn.textContent = 'Varrer todos agora';
          }
        },
      });

      const statusBar = el('div', { className: 'card radar-status-bar' }, [
        el('div', { style: 'display:flex;flex-direction:column;gap:0.35rem;' }, [
          el('strong', { text: 'Radar Seguro de Perfis (100% fila pendente + deduplicação)' }),
          el('div', { style: 'display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;' }, [
            renderCookieHealthBadge(status.cookie_health),
            el('span', {
              className: 'text-xs text-muted',
              text: `${profiles.filter((p) => p.is_active).length} perfil(is) ativo(s) de ${profiles.length}`,
            }),
            status.last_run?.ran_at
              ? el('span', {
                  className: 'mono text-xs text-subtle',
                  text: `Última varredura: ${formatDateTime(status.last_run.ran_at)}`,
                })
              : null,
          ]),
        ]),
        runAllBtn,
      ]);

      // 2. Simple New Monitored Profile Form
      const platformSelect = el(
        'select',
        { name: 'platform', className: 'select', required: true },
        [
          el('option', { value: 'instagram', text: 'Instagram' }),
          el('option', { value: 'youtube', text: 'YouTube (RSS / API oficial)' }),
        ],
      );

      const handleInput = el('input', {
        type: 'text',
        name: 'handle_or_url',
        className: 'input mono',
        required: true,
        placeholder: '@serieabenevides ou UC... (Channel ID)',
      });

      const labelInput = el('input', {
        type: 'text',
        name: 'label',
        className: 'input',
        required: true,
        placeholder: 'Ex.: Série A Benevides',
      });

      const categorySelect = el(
        'select',
        { name: 'category_hint', className: 'select' },
        CATEGORY_HINT_OPTIONS.map((cat) => el('option', { value: cat, text: cat })),
      );

      const prioritySelect = el(
        'select',
        { name: 'priority', className: 'select' },
        [
          el('option', { value: 'matchday', text: 'Matchday (janela de jogos)' }),
          el('option', { value: 'daily', text: 'Diário (a cada 12h)' }),
        ],
      );

      const createSubmitBtn = el('button', {
        type: 'submit',
        className: 'btn btn--primary btn--sm',
        text: 'Cadastrar perfil no Radar',
      });

      const createForm = el(
        'form',
        {
          className: 'card form-stack',
          style: 'padding:1.25rem;margin-bottom:1rem;',
          onSubmit: async (e) => {
            e.preventDefault();
            createSubmitBtn.disabled = true;
            createSubmitBtn.textContent = 'Salvando...';
            try {
              await api.post(
                '/admin/radar/profiles',
                {
                  platform: platformSelect.value,
                  handle_or_url: handleInput.value.trim(),
                  label: labelInput.value.trim(),
                  category_hint: categorySelect.value,
                  priority: prioritySelect.value,
                  is_active: true,
                },
                { auth: true },
              );
              showToast('Perfil adicionado ao Radar Seguro!', 'success');
              await loadAndRender();
            } catch (err) {
              showToast(err.message || 'Erro ao cadastrar perfil.', 'error');
              createSubmitBtn.disabled = false;
              createSubmitBtn.textContent = 'Cadastrar perfil no Radar';
            }
          },
        },
        [
          el('h3', { text: 'Cadastrar perfil / canal monitorado' }),
          el('div', { className: 'form-grid-2' }, [
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: 'Plataforma *' }),
              platformSelect,
            ]),
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: '@usuário ou Channel ID / URL *' }),
              handleInput,
            ]),
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: 'Nome amigável *' }),
              labelInput,
            ]),
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: 'Categoria sugerida' }),
              categorySelect,
            ]),
            el('label', { className: 'field' }, [
              el('span', { className: 'field__label', text: 'Frequência segura' }),
              prioritySelect,
            ]),
          ]),
          el('div', { style: 'display:flex;justify-content:flex-start;' }, [createSubmitBtn]),
        ],
      );

      // 3. Monitored Profiles List
      const listContainer =
        profiles.length > 0
          ? el(
              'div',
              { className: 'form-stack', style: 'gap:0.75rem;' },
              profiles.map((profile) => {
                const scanBtn = el('button', {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  text: 'Varrer agora',
                  onClick: async () => {
                    scanBtn.disabled = true;
                    scanBtn.textContent = 'Varrendo...';
                    try {
                      const res = await api.post(
                        '/admin/radar/run',
                        { profile_id: profile.id },
                        { auth: true },
                      );
                      const sum = res.data;
                      const singleRes = sum.results?.[0];
                      if (singleRes?.status === 'cookie_expired') {
                        showToast(
                          'Cookie do Instagram expirado! Atualize INSTAGRAM_COOKIES no Railway.',
                          'error',
                          6000,
                        );
                      } else if (singleRes?.status === 'error') {
                        showToast(singleRes.error || 'Erro ao varrer perfil.', 'error');
                      } else {
                        showToast(
                          `${profile.label}: +${sum.queued_items} novo(s) na fila (${sum.skipped_duplicates} duplicado(s)).`,
                          'success',
                          4500,
                        );
                      }
                      if (typeof onQueueUpdated === 'function') await onQueueUpdated();
                      await loadAndRender();
                    } catch (err) {
                      showToast(err.message || 'Erro ao varrer perfil.', 'error');
                      scanBtn.disabled = false;
                      scanBtn.textContent = 'Varrer agora';
                    }
                  },
                });

                const toggleBtn = el('button', {
                  type: 'button',
                  className: 'btn btn--secondary btn--sm',
                  text: profile.is_active ? 'Pausar' : 'Ativar',
                  onClick: async () => {
                    toggleBtn.disabled = true;
                    try {
                      await api.patch(
                        `/admin/radar/profiles/${profile.id}`,
                        { is_active: !profile.is_active },
                        { auth: true },
                      );
                      showToast(
                        profile.is_active ? 'Perfil pausado no radar.' : 'Perfil ativado no radar.',
                        'success',
                      );
                      await loadAndRender();
                    } catch (err) {
                      showToast(err.message || 'Erro ao atualizar perfil.', 'error');
                      toggleBtn.disabled = false;
                    }
                  },
                });

                const removeBtn = el('button', {
                  type: 'button',
                  className: 'btn btn--danger btn--sm',
                  text: 'Remover',
                  onClick: async () => {
                    if (!window.confirm(`Remover "${profile.label}" do Radar de Perfis?`)) return;
                    removeBtn.disabled = true;
                    try {
                      await api.delete(`/admin/radar/profiles/${profile.id}`, { auth: true });
                      showToast('Perfil removido do radar.', 'success');
                      await loadAndRender();
                    } catch (err) {
                      showToast(err.message || 'Erro ao remover perfil.', 'error');
                      removeBtn.disabled = false;
                    }
                  },
                });

                return el('div', { className: 'card radar-profile-row' }, [
                  el('div', { style: 'display:flex;flex-direction:column;gap:0.35rem;min-width:0;flex:1;' }, [
                    el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
                      el('span', {
                        className: 'badge',
                        text: profile.platform === 'youtube' ? 'YouTube' : 'Instagram',
                      }),
                      profile.is_active
                        ? el('span', { className: 'badge badge--success', text: 'Ativo' })
                        : el('span', { className: 'badge', text: 'Pausado' }),
                      el('span', {
                        className: 'badge',
                        text: profile.priority === 'matchday' ? 'Matchday' : 'Diário',
                      }),
                      el('span', { className: 'badge', text: profile.category_hint || 'Gols' }),
                      profile.last_status === 'cookie_expired'
                        ? el('span', { className: 'badge badge--danger', text: 'Cookie expirado' })
                        : profile.last_status === 'error'
                          ? el('span', { className: 'badge badge--danger', text: 'Erro na última coleta' })
                          : null,
                    ]),
                    el('strong', { text: profile.label }),
                    el('span', { className: 'mono text-xs text-muted truncate', text: profile.handle_or_url }),
                    el('span', {
                      className: 'mono text-xs text-subtle',
                      text: profile.last_checked_at
                        ? `Última varredura: ${formatDateTime(profile.last_checked_at)}`
                        : 'Nunca varrido ainda',
                    }),
                    profile.last_error
                      ? el('span', {
                          className: 'text-xs',
                          style: 'color:var(--color-danger);',
                          text: profile.last_error,
                        })
                      : null,
                  ]),
                  el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
                    scanBtn,
                    toggleBtn,
                    removeBtn,
                  ]),
                ]);
              }),
            )
          : el('div', { className: 'card empty-state' }, [
              el('strong', { text: 'Nenhum perfil monitorado ainda' }),
              el('p', {
                className: 'text-sm text-muted',
                text: 'Cadastre perfis do Instagram ou canais do YouTube acima para alimentar a fila de aprovação automaticamente.',
              }),
            ]);

      container.appendChild(statusBar);
      container.appendChild(createForm);
      container.appendChild(listContainer);
    } catch (error) {
      clearNode(container);
      showToast(error.message || 'Erro ao carregar Radar de Perfis.', 'error');
      container.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('strong', { text: 'Erro ao carregar Radar de Perfis' }),
          el('p', {
            className: 'text-sm text-muted',
            text: error.message || 'Verifique se a migration 006_monitored_profiles.sql já foi executada no Supabase.',
          }),
          el('button', {
            type: 'button',
            className: 'btn btn--primary btn--sm',
            text: 'Tentar novamente',
            onClick: loadAndRender,
          }),
        ]),
      );
    }
  }

  await loadAndRender();
}
