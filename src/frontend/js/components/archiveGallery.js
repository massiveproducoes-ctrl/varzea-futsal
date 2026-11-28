import { clearNode, el, safeUrl } from '../utils/dom.js';
import {
  TOURNAMENT_ARCHIVE_DOC_TYPE_LABELS_PT_BR,
  getArchiveDocTypeLabel,
} from '../utils/formatters.js';
import { createEmptyState } from './emptyState.js';

const FILTER_CHIPS = Object.freeze([
  { id: 'all', label: 'Todos' },
  ...Object.entries(TOURNAMENT_ARCHIVE_DOC_TYPE_LABELS_PT_BR).map(([id, label]) => ({
    id,
    label,
  })),
]);

export function openArchiveLightbox(doc, { onOpen = null } = {}) {
  const root = document.getElementById('modal-root');
  if (!root || !doc) return;

  if (typeof onOpen === 'function') {
    onOpen(doc);
  }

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

  const sheet = el(
    'div',
    {
      className: 'admin-modal__sheet archive-zoom-sheet',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': doc.title || 'Documento do acervo histórico',
    },
    [
      el('div', { className: 'admin-modal__header' }, [
        el('div', { style: 'display:flex;flex-direction:column;gap:0.25rem;min-width:0;' }, [
          el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
            el('span', { className: 'badge badge--live', text: getArchiveDocTypeLabel(doc.doc_type) }),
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
    ],
  );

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

export function createArchiveGallery(
  archives = [],
  { submitHref = '/submit', onSelectDoc = null } = {},
) {
  if (!Array.isArray(archives) || archives.length === 0) {
    return createEmptyState({
      title: 'Acervo documental em construção',
      description:
        'Possui súmulas digitalizadas, fotos antigas ou relatos históricos deste torneio? Contribua com a memória da várzea.',
      ctaLabel: 'Enviar documento histórico',
      ctaHref: submitHref,
    });
  }

  let activeDocType = 'all';
  const container = el('div', { className: 'form-stack', style: 'gap:1rem;' });
  const chipsRow = el('div', { className: 'chip-row', role: 'group', 'aria-label': 'Filtrar acervo por tipo' });
  const gridSlot = el('div');

  const openDoc = (doc) => {
    if (typeof onSelectDoc === 'function') {
      onSelectDoc(doc);
    } else {
      openArchiveLightbox(doc);
    }
  };

  function renderChips() {
    clearNode(chipsRow);
    for (const chip of FILTER_CHIPS) {
      const isActive = chip.id === activeDocType;
      chipsRow.appendChild(
        el('button', {
          type: 'button',
          className: `chip ${isActive ? 'chip--active' : ''}`.trim(),
          'aria-pressed': String(isActive),
          text: chip.label,
          onClick: () => {
            if (activeDocType === chip.id) return;
            activeDocType = chip.id;
            renderChips();
            renderGrid();
          },
        }),
      );
    }
  }

  function renderGrid() {
    clearNode(gridSlot);
    const filtered =
      activeDocType === 'all'
        ? archives
        : archives.filter((doc) => doc.doc_type === activeDocType);

    if (filtered.length === 0) {
      gridSlot.appendChild(
        el('div', { className: 'card empty-state' }, [
          el('strong', { text: 'Nenhum documento nesta categoria' }),
          el('p', {
            className: 'text-xs text-muted',
            text: 'Selecione outro filtro ou contribua enviando um registro.',
          }),
        ]),
      );
      return;
    }

    gridSlot.appendChild(
      el(
        'div',
        { className: 'cards-grid cards-grid--3' },
        filtered.map((doc) => {
          const mediaSrc = safeUrl(doc.media_url);
          const isPdf = mediaSrc && /\.pdf(\?|$)/i.test(mediaSrc);
          return el(
            'article',
            {
              className: 'card card--interactive archive-doc-card',
              role: 'button',
              tabindex: '0',
              onClick: () => openDoc(doc),
              onKeydown: (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDoc(doc);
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
                : el(
                    'div',
                    { className: 'archive-doc-card__media archive-doc-card__media--placeholder' },
                    [
                      el('span', {
                        className: 'mono text-xs text-muted',
                        text: isPdf
                          ? 'DOCUMENTO PDF'
                          : getArchiveDocTypeLabel(doc.doc_type).toUpperCase(),
                      }),
                    ],
                  ),
              el('div', { className: 'archive-doc-card__body' }, [
                el('div', { style: 'display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center;' }, [
                  el('span', { className: 'badge', text: getArchiveDocTypeLabel(doc.doc_type) }),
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

  renderChips();
  renderGrid();
  container.appendChild(chipsRow);
  container.appendChild(gridSlot);
  return container;
}
