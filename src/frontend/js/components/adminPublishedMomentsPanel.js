import {
  MOMENT_CARD_SIZE_OPTIONS,
  MOMENT_CONTENT_TYPE_OPTIONS,
} from '../config.js';
import { api } from '../api/apiClient.js';
import { clearNode, el, safeUrl } from '../utils/dom.js';
import { formatDateTime, getCategoryLabel } from '../utils/formatters.js';
import { showToast } from './toast.js';
import { openMomentRepostKitModal } from './adminSocialFactoryPanel.js';

const PLATFORM_LABELS = Object.freeze({
  youtube_shorts: 'YouTube Shorts',
  instagram_reels: 'Instagram Reels',
  tiktok: 'TikTok',
  other: 'Link externo',
});

function isPhotoLikeMoment(moment) {
  if (moment?.content_type === 'photo' || moment?.content_type === 'carousel') return true;
  return /instagram\.com\/p\/|\.(png|jpe?g|webp|gif)(\?|$)/i.test(String(moment?.external_url || ''));
}

function getPlatformLabel(platform) {
  return PLATFORM_LABELS[platform] || 'Link externo';
}

function appendCacheBuster(url, cacheBust) {
  if (!url || !cacheBust) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}t=${cacheBust}`;
}

export function createPublishedMomentRow(
  initialMoment,
  { tournaments = [], onEdit = null, onDeleted = null, onUpdated = null } = {},
) {
  let moment = { ...initialMoment };
  let cacheBust = null;

  const row = el('div', { className: 'card admin-moment-row' });

  function render() {
    clearNode(row);

    const hasPreview = Boolean(safeUrl(moment.preview_url));
    const previewSrc = hasPreview ? appendCacheBuster(safeUrl(moment.preview_url), cacheBust) : null;
    const rawThumb = safeUrl(moment.thumbnail_url);
    const thumbSrc = rawThumb ? appendCacheBuster(rawThumb, cacheBust) : null;
    const externalHref = safeUrl(moment.external_url);
    // Photos have nothing to animate: their 'preview' is the post image used as cover
    const isPhoto = isPhotoLikeMoment(moment);
    const hasCover = Boolean(rawThumb);

    // 1. 9:16 compact media preview box
    const mediaBox = el('div', { className: 'admin-moment-thumb' });
    if (previewSrc) {
      const video = el('video', {
        src: previewSrc,
        poster: thumbSrc || undefined,
        autoplay: true,
        loop: true,
        muted: true,
        playsinline: true,
        preload: 'metadata',
        className: 'admin-moment-thumb__media',
        'aria-label': `Prévia de ${moment.title}`,
      });
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      mediaBox.appendChild(video);
    } else if (thumbSrc) {
      const img = el('img', {
        src: thumbSrc,
        alt: moment.title || 'Miniatura do vídeo',
        className: 'admin-moment-thumb__media',
        loading: 'lazy',
      });
      img.addEventListener('error', () => {
        mediaBox.replaceChildren(
          el('span', { className: 'admin-moment-thumb__empty', text: 'Sem capa' }),
        );
      });
      mediaBox.appendChild(img);
    } else {
      mediaBox.appendChild(
        el('span', { className: 'admin-moment-thumb__empty', text: 'Sem prévia' }),
      );
    }

    // 2. Metadata block (status, platform, title, creator, original link)
    const creatorName = moment.creator?.name || moment.creator_name || 'Canal independente';
    const infoBlock = el('div', { className: 'admin-moment-info' }, [
      el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
        moment.is_live
          ? el('span', { className: 'badge badge--live', text: 'LIVE ATIVA' })
          : null,
        isPhoto
          ? hasCover
            ? el('span', { className: 'badge badge--success', text: 'Com foto' })
            : el('span', { className: 'badge badge--warning', text: 'Sem foto' })
          : hasPreview
            ? el('span', { className: 'badge badge--success', text: 'Com prévia' })
            : el('span', { className: 'badge badge--warning', text: 'Sem prévia' }),
        el('span', { className: 'badge', text: getPlatformLabel(moment.platform) }),
        el('span', { className: 'badge', text: getCategoryLabel(moment.category) }),
        el('span', { className: 'badge mono', text: `${moment.content_type || 'reel'} · ${moment.card_size || '9:16'}` }),
        el('span', { className: 'badge mono', text: `♥ ${Number(moment.likes_count) || 0}` }),
        moment.is_featured
          ? el('span', { className: 'badge badge--champion', text: 'Destaque' })
          : null,
        moment.is_available === false
          ? el('span', { className: 'badge badge--danger', text: 'Oculto' })
          : null,
      ]),
      el('strong', { className: 'admin-moment-info__title', text: moment.title }),
      el('span', {
        className: 'text-xs text-muted',
        text: `Crédito: ${creatorName}${moment.published_at ? ` · ${formatDateTime(moment.published_at)}` : ''}`,
      }),
      externalHref
        ? el('a', {
            href: externalHref,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'mono text-xs admin-moment-info__link',
            text: externalHref,
          })
        : el('span', { className: 'text-xs text-subtle', text: 'Link original indisponível' }),
    ]);

    // 3. Preview controls (startSeconds + Generate/Regenerate + Edit + Delete)
    const startInput = el('input', {
      type: 'number',
      min: '0',
      max: '600',
      step: '0.5',
      value: '1',
      className: 'input mono admin-moment-start-input',
      'aria-label': `Início em segundos para ${moment.title}`,
    });

    const feedbackSlot = el('div', { className: 'admin-moment-feedback' });

    const regenBtn = el('button', {
      type: 'button',
      className: `btn ${(isPhoto ? hasCover : hasPreview) ? 'btn--secondary' : 'btn--primary'} btn--sm`,
      text: isPhoto
        ? hasCover
          ? 'Buscar foto de novo'
          : 'Buscar foto do post'
        : hasPreview
          ? 'Refazer prévia'
          : 'Gerar prévia',
      onClick: async () => {
        clearNode(feedbackSlot);
        const rawVal = String(startInput.value ?? '').trim();
        const parsedStart = rawVal === '' ? 1 : Number(rawVal);

        if (!Number.isFinite(parsedStart) || parsedStart < 0 || parsedStart > 600) {
          const msg = 'Informe um segundo inicial válido entre 0 e 600.';
          feedbackSlot.appendChild(
            el('span', { className: 'text-xs', style: 'color:var(--color-danger);', text: msg }),
          );
          showToast(msg, 'error');
          return;
        }

        const originalText = regenBtn.textContent;
        regenBtn.disabled = true;
        startInput.disabled = true;
        regenBtn.textContent = isPhoto ? 'Buscando foto...' : 'Gerando...';

        try {
          const { data } = await api.post(
            `/admin/moments/${moment.id}/regenerate-preview`,
            { startSeconds: parsedStart },
            { auth: true },
          );

          moment = {
            ...moment,
            ...(data?.moment || {}),
            preview_url: data?.preview_url || data?.moment?.preview_url || moment.preview_url,
            thumbnail_url: data?.thumbnail_url || data?.moment?.thumbnail_url || moment.thumbnail_url,
          };
          cacheBust = Date.now();
          showToast(isPhoto ? 'Foto do post aplicada como capa!' : 'Prévia animada gerada com sucesso!', 'success');
          render();
          if (typeof onUpdated === 'function') {
            onUpdated(moment);
          }
        } catch (err) {
          regenBtn.disabled = false;
          startInput.disabled = false;
          regenBtn.textContent = originalText;
          const errMsg = err.message || 'Não foi possível gerar a prévia deste vídeo.';
          feedbackSlot.appendChild(
            el('span', {
              className: 'text-xs',
              style: 'color:var(--color-danger);',
              role: 'alert',
              text: errMsg,
            }),
          );
          showToast(errMsg, 'error');
        }
      },
    });

    // Manual cover: for photo posts that can't be fetched automatically (or a custom cover)
    const coverFileInput = el('input', {
      type: 'file',
      accept: 'image/png,image/jpeg,image/webp',
      style: 'display:none;',
      'aria-label': `Enviar foto de capa para ${moment.title}`,
    });
    const coverUploadBtn = el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      text: isPhoto ? 'Enviar foto' : 'Enviar capa',
      onClick: () => coverFileInput.click(),
    });
    coverFileInput.addEventListener('change', async () => {
      const file = coverFileInput.files && coverFileInput.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) {
        showToast('Imagem muito grande (máx. 8 MB).', 'error');
        coverFileInput.value = '';
        return;
      }
      const formData = new FormData();
      formData.append('image', file);
      const originalText = coverUploadBtn.textContent;
      coverUploadBtn.disabled = true;
      coverUploadBtn.textContent = 'Enviando...';
      try {
        const { data } = await api.postForm(`/admin/moments/${moment.id}/cover`, formData, { auth: true });
        moment = {
          ...moment,
          ...(data?.moment || {}),
          thumbnail_url: data?.thumbnail_url || data?.moment?.thumbnail_url || moment.thumbnail_url,
        };
        cacheBust = Date.now();
        showToast('Foto de capa atualizada!', 'success');
        render();
        if (typeof onUpdated === 'function') onUpdated(moment);
      } catch (err) {
        coverUploadBtn.disabled = false;
        coverUploadBtn.textContent = originalText;
        showToast(err.message || 'Erro ao enviar a foto.', 'error');
      } finally {
        coverFileInput.value = '';
      }
    });

    const deleteBtn = el('button', {
      type: 'button',
      className: 'btn btn--danger btn--sm',
      text: 'Excluir vídeo',
      onClick: async () => {
        if (!window.confirm(`Deseja realmente excluir o vídeo "${moment.title}"?`)) {
          return;
        }
        deleteBtn.disabled = true;
        deleteBtn.textContent = 'Excluindo...';
        try {
          await api.delete(`/admin/moments/${moment.id}`, { auth: true });
          showToast('Vídeo excluído com sucesso.', 'success');
          if (typeof onDeleted === 'function') {
            await onDeleted(moment.id);
          } else {
            row.remove();
          }
        } catch (err) {
          deleteBtn.disabled = false;
          deleteBtn.textContent = 'Excluir vídeo';
          showToast(err.message || 'Erro ao excluir vídeo.', 'error');
        }
      },
    });

    // 3b. Inline Bento layout controls (content_type, card_size, is_live)
    const contentTypeSelect = el(
      'select',
      {
        className: 'select',
        style: 'min-height:32px;padding:0.25rem 0.5rem;font-size:0.75rem;width:auto;',
        'aria-label': `Tipo de conteúdo de ${moment.title}`,
      },
      MOMENT_CONTENT_TYPE_OPTIONS.map((opt) =>
        el('option', {
          value: opt.value,
          selected: opt.value === (moment.content_type || 'reel'),
          text: opt.label,
        }),
      ),
    );

    const cardSizeSelect = el(
      'select',
      {
        className: 'select mono',
        style: 'min-height:32px;padding:0.25rem 0.5rem;font-size:0.75rem;width:auto;',
        'aria-label': `Tamanho do card de ${moment.title}`,
      },
      MOMENT_CARD_SIZE_OPTIONS.map((opt) =>
        el('option', {
          value: opt.value,
          selected: opt.value === (moment.card_size || '9:16'),
          text: opt.label,
        }),
      ),
    );

    const isLiveToggle = el('input', { type: 'checkbox' });
    isLiveToggle.checked = Boolean(moment.is_live);

    const tournamentSelect = el(
      'select',
      {
        className: 'select',
        style: 'min-height:32px;padding:0.25rem 0.5rem;font-size:0.75rem;max-width:220px;',
        'aria-label': `Vincular torneio de ${moment.title}`,
      },
      [
        el('option', { value: '', selected: !moment.tournament_id, text: 'Sem torneio' }),
        ...tournaments.map((t) =>
          el('option', {
            value: t.id,
            selected: String(t.id) === String(moment.tournament_id || ''),
            text: `${t.name} (${t.season_year || t.edition || ''})`,
          }),
        ),
      ],
    );

    const saveFormatBtn = el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      text: 'Salvar formato',
      onClick: async () => {
        saveFormatBtn.disabled = true;
        saveFormatBtn.textContent = 'Salvando...';
        try {
          const { data } = await api.patch(
            `/admin/moments/${moment.id}`,
            {
              content_type: contentTypeSelect.value,
              card_size: cardSizeSelect.value,
              is_live: isLiveToggle.checked,
              tournament_id: tournamentSelect.value || null,
            },
            { auth: true },
          );
          moment = { ...moment, ...(data || {}) };
          showToast('Formato e vínculo do vídeo atualizados!', 'success');
          render();
          if (typeof onUpdated === 'function') onUpdated(moment);
        } catch (err) {
          saveFormatBtn.disabled = false;
          saveFormatBtn.textContent = 'Salvar formato';
          showToast(err.message || 'Erro ao atualizar formato.', 'error');
        }
      },
    });

    const controlsBlock = el('div', { className: 'admin-moment-controls' }, [
      el('div', { className: 'admin-moment-controls__row' }, [
        el('label', { className: 'admin-moment-start-field' }, [
          el('span', { className: 'field__label', text: 'Tipo' }),
          contentTypeSelect,
        ]),
        el('label', { className: 'admin-moment-start-field' }, [
          el('span', { className: 'field__label', text: 'Card Bento' }),
          cardSizeSelect,
        ]),
        tournaments.length > 0
          ? el('label', { className: 'admin-moment-start-field' }, [
              el('span', { className: 'field__label', text: 'Vincular ao Torneio' }),
              tournamentSelect,
            ])
          : null,
        el(
          'label',
          {
            style:
              'display:inline-flex;align-items:center;gap:0.35rem;font-size:0.75rem;min-height:32px;cursor:pointer;',
          },
          [isLiveToggle, el('span', { text: 'LIVE ativa' })],
        ),
        saveFormatBtn,
      ]),
      el('div', { className: 'admin-moment-controls__row' }, [
        isPhoto
          ? null
          : el('label', { className: 'admin-moment-start-field' }, [
              el('span', { className: 'field__label', text: 'Início (seg)' }),
              startInput,
            ]),
        regenBtn,
        coverUploadBtn,
        coverFileInput,
        el('button', {
          type: 'button',
          className: 'btn btn--secondary btn--sm',
          text: 'Gerar Kit Social',
          onClick: () => openMomentRepostKitModal(moment),
        }),
        typeof onEdit === 'function'
          ? el('button', {
              type: 'button',
              className: 'btn btn--secondary btn--sm',
              text: 'Editar',
              onClick: () => onEdit(moment),
            })
          : null,
        deleteBtn,
      ]),
      feedbackSlot,
    ]);

    row.appendChild(
      el('div', { className: 'admin-moment-row__main' }, [mediaBox, infoBlock]),
    );
    row.appendChild(controlsBlock);
  }

  render();
  return row;
}

export async function mountAdminPublishedMomentsPanel(
  container,
  { onMutated } = {},
) {
  clearNode(container);
  container.appendChild(el('div', { className: 'skeleton', style: 'min-height:180px;' }));

  async function loadAndRender() {
    try {
      const [momentsRes, tournamentsRes] = await Promise.all([
        api.get('/admin/moments', { auth: true, query: { limit: 100 } }),
        api.get('/admin/tournaments', { auth: true, query: { limit: 100 } }).catch(() => ({ data: [] })),
      ]);
      const moments = momentsRes.data || [];
      const tournaments = tournamentsRes.data || [];
      const withPreviewCount = moments.filter((m) => Boolean(safeUrl(m.preview_url))).length;

      clearNode(container);

      const headerBar = el(
        'div',
        {
          className: 'section-header',
          style: 'margin-bottom:0.75rem;flex-wrap:wrap;gap:0.5rem;',
        },
        [
          el('div', {}, [
            el('h2', { className: 'section-title', text: 'Vídeos publicados & Prévias MP4' }),
            el('p', {
              className: 'text-xs text-muted',
              text: `${moments.length} vídeo(s) publicado(s) · ${withPreviewCount} com prévia animada. Escolha o segundo inicial para cortar o loop de 3.5s.`,
            }),
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn--secondary btn--sm',
            text: 'Atualizar lista',
            onClick: loadAndRender,
          }),
        ],
      );

      container.appendChild(headerBar);

      if (moments.length === 0) {
        container.appendChild(
          el('div', { className: 'card empty-state' }, [
            el('strong', { text: 'Nenhum lance publicado ainda' }),
            el('p', {
              className: 'text-sm text-muted',
              text: 'Aprove vídeos na Fila de Curadoria ou publique pela aba Gestão Editorial.',
            }),
          ]),
        );
        return;
      }

      const listEl = el(
        'div',
        { className: 'form-stack', style: 'gap:0.75rem;' },
        moments.map((mom) =>
          createPublishedMomentRow(mom, {
            tournaments,
            onDeleted: async () => {
              if (typeof onMutated === 'function') await onMutated();
              await loadAndRender();
            },
            onUpdated: () => {
              if (typeof onMutated === 'function') onMutated();
            },
          }),
        ),
      );

      container.appendChild(listEl);
    } catch (error) {
      clearNode(container);
      showToast(error.message || 'Erro ao carregar vídeos publicados.', 'error');
      container.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('strong', { text: 'Erro ao carregar vídeos publicados' }),
          el('p', { className: 'text-sm text-muted', text: error.message || 'Tente novamente.' }),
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
