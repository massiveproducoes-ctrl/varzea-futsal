import { el } from '../utils/dom.js';

// CB06 & CA11: informative PT-BR empty state with direct CTA to /submit
export function createEmptyState({
  title = 'Nenhum registro encontrado',
  description = 'Ainda não há conteúdos cadastrados para esse filtro. Ajude a construir a memória da várzea.',
  ctaLabel = 'Enviar resultado ou vídeo',
  ctaHref = '/submit',
  showCta = true,
} = {}) {
  return el('div', { className: 'card empty-state' }, [
    el('h3', { text: title }),
    el('p', { className: 'text-sm text-muted', text: description }),
    showCta
      ? el('a', {
          href: ctaHref,
          className: 'btn btn--primary btn--sm',
          dataset: { link: 'true' },
          text: ctaLabel,
        })
      : null,
  ]);
}
