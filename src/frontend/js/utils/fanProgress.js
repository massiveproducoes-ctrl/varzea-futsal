const STORAGE_KEY = 'vf_fan_progress_v1';
const PROGRESS_EVENT_NAME = 'vf:fan-progress';

export const FAN_LEVELS = Object.freeze([
  { id: 'torcedor', name: 'Torcedor', minPoints: 0, icon: '⚽' },
  { id: 'arquibancada', name: 'Arquibancada', minPoints: 15, icon: '📣' },
  { id: 'olheiro', name: 'Olheiro', minPoints: 50, icon: '👀' },
  { id: 'lenda', name: 'Lenda da Várzea', minPoints: 150, icon: '🏆' },
]);

export const FAN_BADGES = Object.freeze([
  {
    id: 'arquibancada',
    name: 'Na Arquibancada',
    icon: '❤️',
    description: 'Curtiu o primeiro lance da várzea.',
    check: (s) => s.counts.like >= 1,
  },
  {
    id: 'resenha',
    name: 'Resenha de Quadra',
    icon: '🔥',
    description: 'Mandou 3 reações rápidas em lances.',
    check: (s) => s.counts.react >= 3,
  },
  {
    id: 'olheiro',
    name: 'Olheiro do Grupo',
    icon: '📲',
    description: 'Compartilhou 3 lances com a galera.',
    check: (s) => s.counts.share >= 3,
  },
  {
    id: 'reporter',
    name: 'Repórter da Várzea',
    icon: '🎬',
    description: 'Enviou um lance ou resultado para a curadoria.',
    check: (s) => s.counts.submit >= 1,
  },
  {
    id: 'historiador',
    name: 'Historiador',
    icon: '📜',
    description: 'Explorou 2 documentos no acervo histórico.',
    check: (s) => s.counts.view_archive >= 2,
  },
  {
    id: 'pe_de_quadra',
    name: 'Pé de Quadra',
    icon: '🏟️',
    description: 'Abriu detalhes rápidos de 3 partidas.',
    check: (s) => s.counts.view_match >= 3,
  },
  {
    id: 'pegando_fogo',
    name: 'Pegando Fogo',
    icon: '⚡',
    description: 'Visitou e interagiu em 3 dias seguidos.',
    check: (s) => s.streakDays >= 3,
  },
]);

const ACTION_POINTS = Object.freeze({
  like: 3,
  react: 3,
  share: 5,
  submit: 25,
  view_archive: 4,
  view_match: 2,
});

function toDayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dayDiff(prevKey, nextKey) {
  if (!prevKey || !nextKey) return null;
  const a = Date.parse(`${prevKey}T12:00:00Z`);
  const b = Date.parse(`${nextKey}T12:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

function createInitialState() {
  return {
    points: 0,
    totalActions: 0,
    streakDays: 0,
    lastActiveDay: null,
    badges: [],
    counts: {
      like: 0,
      react: 0,
      share: 0,
      submit: 0,
      view_archive: 0,
      view_match: 0,
    },
  };
}

export function resolveFanLevel(points) {
  const pts = Math.max(0, Number(points) || 0);
  let current = FAN_LEVELS[0];
  let next = null;
  for (let i = 0; i < FAN_LEVELS.length; i += 1) {
    if (pts >= FAN_LEVELS[i].minPoints) {
      current = FAN_LEVELS[i];
      next = FAN_LEVELS[i + 1] || null;
    }
  }
  const progressPct = next
    ? Math.min(
        100,
        Math.round(
          ((pts - current.minPoints) / Math.max(1, next.minPoints - current.minPoints)) * 100,
        ),
      )
    : 100;

  return { current, next, progressPct };
}

export function createFanProgress({
  storage = typeof localStorage !== 'undefined' ? localStorage : null,
  now = () => new Date(),
  onEvent = null,
} = {}) {
  let memoryFallback = createInitialState();

  function readState() {
    if (!storage) return memoryFallback;
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return {
        ...base,
        ...parsed,
        counts: { ...base.counts, ...(parsed?.counts || {}) },
        badges: Array.isArray(parsed?.badges) ? [...new Set(parsed.badges)] : [],
      };
    } catch {
      return memoryFallback;
    }
  }

  function writeState(state) {
    memoryFallback = state;
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }

  function computeSnapshot(state) {
    const levelInfo = resolveFanLevel(state.points);
    return {
      ...state,
      level: levelInfo.current,
      nextLevel: levelInfo.next,
      progressPct: levelInfo.progressPct,
      unlockedBadges: FAN_BADGES.filter((b) => state.badges.includes(b.id)),
      allBadges: FAN_BADGES.map((b) => ({
        ...b,
        unlocked: state.badges.includes(b.id),
      })),
    };
  }

  function notify(detail) {
    if (typeof onEvent === 'function') {
      try {
        onEvent(detail);
      } catch {
        // ignore listener failure
      }
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(PROGRESS_EVENT_NAME, { detail }));
    }
  }

  return {
    getProgress() {
      return computeSnapshot(readState());
    },

    recordAction(actionType) {
      const pointsToAdd = ACTION_POINTS[actionType];
      if (!pointsToAdd) {
        return {
          snapshot: computeSnapshot(readState()),
          unlockedBadges: [],
          leveledUp: false,
        };
      }

      const state = readState();
      const prevLevel = resolveFanLevel(state.points).current;
      const todayKey = toDayKey(now());

      if (!state.lastActiveDay) {
        state.streakDays = 1;
      } else if (state.lastActiveDay !== todayKey) {
        const diff = dayDiff(state.lastActiveDay, todayKey);
        state.streakDays = diff === 1 ? state.streakDays + 1 : 1;
      }
      state.lastActiveDay = todayKey;

      state.points += pointsToAdd;
      state.totalActions += 1;
      state.counts[actionType] = (state.counts[actionType] || 0) + 1;

      const newlyUnlocked = [];
      for (const badge of FAN_BADGES) {
        if (!state.badges.includes(badge.id) && badge.check(state)) {
          state.badges.push(badge.id);
          newlyUnlocked.push(badge);
        }
      }

      writeState(state);

      const snapshot = computeSnapshot(state);
      const leveledUp = snapshot.level.id !== prevLevel.id;
      const result = {
        snapshot,
        unlockedBadges: newlyUnlocked,
        leveledUp,
      };

      notify(result);
      return result;
    },

    resetProgress() {
      const fresh = createInitialState();
      memoryFallback = fresh;
      if (storage) {
        try {
          storage.removeItem(STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      const snapshot = computeSnapshot(fresh);
      notify({ snapshot, unlockedBadges: [], leveledUp: false, reset: true });
      return snapshot;
    },
  };
}

const defaultFanProgress = createFanProgress();

export function getProgress() {
  return defaultFanProgress.getProgress();
}

export function recordAction(actionType) {
  return defaultFanProgress.recordAction(actionType);
}

export function resetProgress() {
  return defaultFanProgress.resetProgress();
}

export function subscribeFanProgress(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => {
    if (event?.detail) handler(event.detail);
  };
  window.addEventListener(PROGRESS_EVENT_NAME, listener);
  return () => window.removeEventListener(PROGRESS_EVENT_NAME, listener);
}
