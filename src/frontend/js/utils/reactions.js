import { reactToMoment } from '../api/apiClient.js';
import { showToast } from '../components/toast.js';
import { recordAction } from './fanProgress.js';

const STORAGE_KEY = 'vf_reactions_v1';
const REACTION_EVENT_NAME = 'vf:moment-reacted';

export const REACTION_KINDS = Object.freeze([
  { id: 'brabo', emoji: '🔥', label: 'Brabo' },
  { id: 'absurdo', emoji: '😱', label: 'Absurdo' },
  { id: 'respeito', emoji: '👏', label: 'Respeito' },
]);

function readReactionMap() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveReactionMap(map) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage failures
  }
}

export function getUserReactionsForMoment(momentId) {
  if (!momentId) return [];
  const map = readReactionMap();
  const list = map[String(momentId)];
  return Array.isArray(list) ? list : [];
}

export function hasReactedMoment(momentId, kind) {
  return getUserReactionsForMoment(momentId).includes(kind);
}

export function subscribeMomentReacted(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => {
    if (event?.detail) handler(event.detail);
  };
  window.addEventListener(REACTION_EVENT_NAME, listener);
  return () => window.removeEventListener(REACTION_EVENT_NAME, listener);
}

function broadcastReaction(id, reactions) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(REACTION_EVENT_NAME, {
      detail: { id: String(id), reactions },
    }),
  );
}

export async function reactMomentAction(moment, kind) {
  if (!moment?.id) return null;
  const id = String(moment.id);

  if (hasReactedMoment(id, kind)) {
    showToast('Você já mandou essa reação neste lance.', 'info', 2200);
    return moment.reactions || { brabo: 0, absurdo: 0, respeito: 0 };
  }

  const map = readReactionMap();
  const prevList = Array.isArray(map[id]) ? map[id] : [];
  map[id] = [...new Set([...prevList, kind])];
  saveReactionMap(map);

  const optimistic = {
    brabo: Number(moment.reactions?.brabo) || 0,
    absurdo: Number(moment.reactions?.absurdo) || 0,
    respeito: Number(moment.reactions?.respeito) || 0,
  };
  optimistic[kind] = (optimistic[kind] || 0) + 1;
  moment.reactions = optimistic;
  broadcastReaction(id, optimistic);
  recordAction('react');

  try {
    const { data } = await reactToMoment(id, kind);
    const serverReactions = {
      brabo: Number(data?.reactions?.brabo ?? optimistic.brabo),
      absurdo: Number(data?.reactions?.absurdo ?? optimistic.absurdo),
      respeito: Number(data?.reactions?.respeito ?? optimistic.respeito),
    };
    moment.reactions = serverReactions;
    broadcastReaction(id, serverReactions);
    return serverReactions;
  } catch (err) {
    if (err?.status === 429) {
      showToast('Muitas reações em pouco tempo. Aguarde um instante.', 'error', 3000);
    }
    return optimistic;
  }
}
