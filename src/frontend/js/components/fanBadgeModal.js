import { SITE_URL } from '../config.js';
import { el } from '../utils/dom.js';
import { getProgress, resetProgress, subscribeFanProgress } from '../utils/fanProgress.js';
import { closeModal, openModal } from './modalHost.js';
import { showToast } from './toast.js';

let celebrationWired = false;

export function wireFanCelebrationToasts() {
  if (celebrationWired) return;
  celebrationWired = true;

  subscribeFanProgress((detail) => {
    if (!detail || detail.reset) return;
    if (detail.leveledUp && detail.snapshot?.level) {
      showToast(
        `${detail.snapshot.level.icon} Você subiu para ${detail.snapshot.level.name}!`,
        'celebrate',
        5500,
        {
          actionLabel: 'Ver conquistas',
          actionOnClick: () => openFanBadgeModal(),
        },
      );
      return;
    }
    if (Array.isArray(detail.unlockedBadges) && detail.unlockedBadges.length > 0) {
      const badge = detail.unlockedBadges[0];
      showToast(
        `${badge.icon} Conquista desbloqueada: ${badge.name}`,
        'celebrate',
        5000,
        {
          actionLabel: 'Ver painel',
          actionOnClick: () => openFanBadgeModal(),
        },
      );
    }
  });
}

export function openFanBadgeModal() {
  const progress = getProgress();

  const shareText = `${progress.level.icon} Sou nível ${progress.level.name} no Varzea Futsal com ${progress.points} pts e ${progress.unlockedBadges.length}/${progress.allBadges.length} conquistas!\n${SITE_URL}\n#VarzeaFutsal`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const header = el('div', { className: 'admin-modal__header' }, [
    el('div', { style: 'display:flex;flex-direction:column;gap:0.2rem;' }, [
      el('span', { className: 'text-xs text-subtle mono', text: 'CARTEIRINHA DA ARQUIBANCADA' }),
      el('h3', {
        style: 'font-size:1.1rem;',
        text: `${progress.level.icon} ${progress.level.name}`,
      }),
    ]),
    el('button', {
      type: 'button',
      className: 'btn btn--secondary btn--sm',
      'aria-label': 'Fechar conquistas',
      text: '✕',
      onClick: () => closeModal(),
    }),
  ]);

  const statsRow = el('div', { className: 'fan-modal__stats' }, [
    el('div', { className: 'card stat-box' }, [
      el('span', { className: 'text-xs text-muted', text: 'Pontos' }),
      el('strong', { className: 'stat-box__value', text: String(progress.points) }),
    ]),
    el('div', { className: 'card stat-box' }, [
      el('span', { className: 'text-xs text-muted', text: 'Conquistas' }),
      el('strong', {
        className: 'stat-box__value',
        text: `${progress.unlockedBadges.length}/${progress.allBadges.length}`,
      }),
    ]),
    el('div', { className: 'card stat-box' }, [
      el('span', { className: 'text-xs text-muted', text: 'Sequência' }),
      el('strong', {
        className: 'stat-box__value',
        text: `${progress.streakDays || 0}d`,
      }),
    ]),
  ]);

  const progressBar = el('div', { className: 'fan-modal__progress' }, [
    el('div', { className: 'fan-modal__progress-meta text-xs text-muted' }, [
      el('span', {
        text: progress.nextLevel
          ? `Próximo nível: ${progress.nextLevel.icon} ${progress.nextLevel.name} (${progress.nextLevel.minPoints} pts)`
          : 'Nível máximo atingido — Lenda da Várzea!',
      }),
      el('span', { className: 'mono', text: `${progress.progressPct}%` }),
    ]),
    el('div', { className: 'fan-modal__bar-track' }, [
      el('div', {
        className: 'fan-modal__bar-fill',
        style: `width:${progress.progressPct}%;`,
      }),
    ]),
  ]);

  const badgesGrid = el(
    'div',
    { className: 'fan-badges-grid' },
    progress.allBadges.map((b) =>
      el(
        'div',
        {
          className: `card fan-badge-card ${b.unlocked ? 'fan-badge-card--unlocked' : 'fan-badge-card--locked'}`,
        },
        [
          el('span', { className: 'fan-badge-card__icon', text: b.icon }),
          el('strong', { className: 'text-xs', text: b.name }),
          el('span', { className: 'text-xs text-muted', text: b.description }),
        ],
      ),
    ),
  );

  const body = el('div', { className: 'admin-modal__body form-stack', style: 'gap:1rem;' }, [
    statsRow,
    progressBar,
    el('p', {
      className: 'text-xs text-subtle',
      text: '100% local neste aparelho — sem login, sem cadastro e sem coleta de dados pessoais.',
    }),
    badgesGrid,
  ]);

  const footer = el('div', { className: 'admin-modal__footer' }, [
    el('div', { className: 'admin-modal__footer-primary' }, [
      el('a', {
        href: waHref,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn--primary btn--sm',
        text: 'Compartilhar no WhatsApp',
      }),
      el('button', {
        type: 'button',
        className: 'btn btn--secondary btn--sm',
        text: 'Zerar progresso',
        onClick: () => {
          if (!window.confirm('Deseja zerar seus pontos e conquistas neste aparelho?')) return;
          resetProgress();
          showToast('Progresso reiniciado.', 'info', 2500);
          closeModal();
        },
      }),
    ]),
  ]);

  openModal({
    id: 'fan-badges',
    variant: 'center',
    ariaLabel: 'Conquistas da Arquibancada',
    sheetClassName: 'fan-modal__sheet',
    content: [header, body, footer],
  });
}
