import { api } from '../api/apiClient.js';
import {
  OFFICIAL_GROUP_LABEL,
  OFFICIAL_GROUP_TOAST_MESSAGE,
  OFFICIAL_GROUP_URL,
} from '../config.js';
import { showToast } from '../components/toast.js';

const LIKED_STORAGE_KEY = 'vf_liked_moments';
const GROUP_INVITE_SESSION_KEY = 'vf_group_invite_shown';
const LIKE_EVENT_NAME = 'vf:moment-liked';

function readLikedSet() {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveLikedSet(set) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function isMomentLiked(momentId) {
  if (!momentId) return false;
  return readLikedSet().has(String(momentId));
}

export function formatLikesCount(count) {
  const n = Math.max(0, Number(count) || 0);
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}k`;
  }
  return String(n);
}

export function subscribeMomentLiked(handler) {
  if (typeof window === 'undefined') return () => {};
  const listener = (event) => {
    if (event?.detail) handler(event.detail);
  };
  window.addEventListener(LIKE_EVENT_NAME, listener);
  return () => window.removeEventListener(LIKE_EVENT_NAME, listener);
}

function broadcastLikeUpdate(id, likesCount, liked) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(LIKE_EVENT_NAME, {
      detail: { id: String(id), likes_count: likesCount, liked },
    }),
  );
}

function maybeShowOfficialGroupInvite() {
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (sessionStorage.getItem(GROUP_INVITE_SESSION_KEY)) return;
    sessionStorage.setItem(GROUP_INVITE_SESSION_KEY, '1');
  } catch {
    // Ignore sessionStorage errors
  }

  showToast(OFFICIAL_GROUP_TOAST_MESSAGE, 'invite', 8000, {
    actionLabel: OFFICIAL_GROUP_LABEL,
    actionHref: OFFICIAL_GROUP_URL,
  });
}

export async function likeMomentAction(moment) {
  if (!moment?.id) return { liked: false, likes_count: 0 };

  const id = String(moment.id);
  const likedSet = readLikedSet();

  if (likedSet.has(id)) {
    showToast('Você já curtiu este lance.', 'info', 2500);
    return { liked: true, likes_count: Number(moment.likes_count) || 0 };
  }

  likedSet.add(id);
  saveLikedSet(likedSet);

  const optimisticCount = (Number(moment.likes_count) || 0) + 1;
  moment.likes_count = optimisticCount;
  broadcastLikeUpdate(id, optimisticCount, true);
  maybeShowOfficialGroupInvite();

  try {
    const { data } = await api.post(`/moments/${id}/like`, {});
    const serverCount = Number(data?.likes_count ?? optimisticCount);
    moment.likes_count = serverCount;
    broadcastLikeUpdate(id, serverCount, true);
    return { liked: true, likes_count: serverCount };
  } catch (err) {
    if (err?.status === 429) {
      showToast('Muitas curtidas em pouco tempo. Aguarde um instante.', 'error', 3000);
    }
    return { liked: true, likes_count: optimisticCount };
  }
}

export async function shareMomentAction(moment) {
  if (!moment) return;

  const shareUrl =
    typeof window !== 'undefined' && moment.id
      ? `${window.location.origin}/?moment=${encodeURIComponent(moment.id)}`
      : moment.external_url || '';

  const shareTitle = moment.title || 'Lance no Varzea Futsal';

  // Use native mobile share sheet when supported on coarse pointers / mobile devices
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  if (isCoarsePointer && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: shareTitle, url: shareUrl });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copiado!', 'success', 2500);
      return;
    }
  } catch {
    // Fall through to legacy textarea copy
  }

  if (typeof document !== 'undefined') {
    const tempInput = document.createElement('textarea');
    tempInput.value = shareUrl;
    tempInput.setAttribute('readonly', '');
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    try {
      document.execCommand('copy');
      showToast('Link copiado!', 'success', 2500);
    } catch {
      showToast('Não foi possível copiar o link.', 'error', 2500);
    } finally {
      tempInput.remove();
    }
  }
}
