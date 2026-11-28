import { SITE_URL } from '../config.js';
import { showToast } from '../components/toast.js';
import { recordAction } from './fanProgress.js';

const CATEGORY_EMOJI = Object.freeze({
  goals: '⚽',
  edits: '🎬',
  narrations: '🎙️',
  highlights: '🔥',
  dribbles: '🪄',
  saves: '🧤',
  memes: '😂',
});

const MAX_WHATSAPP_CHARS = 280;

export function buildMomentShareUrl(moment, baseUrl = SITE_URL) {
  const cleanBase = String(baseUrl || SITE_URL).replace(/\/+$/, '');
  if (moment?.id) {
    return `${cleanBase}/?moment=${encodeURIComponent(moment.id)}`;
  }
  return moment?.external_url || cleanBase;
}

export function buildWhatsAppText(moment, baseUrl = SITE_URL) {
  const emoji = CATEGORY_EMOJI[moment?.category] || '⚽';
  const url = buildMomentShareUrl(moment, baseUrl);
  const hashtag = '#VarzeaFutsal';
  const suffix = `\n${url}\n${hashtag}`;

  const rawTitle = String(moment?.title || 'Olha esse lance na várzea!').trim();
  const contextParts = [];
  if (moment?.tournament?.name) contextParts.push(moment.tournament.name);
  else if (moment?.creator?.name || moment?.creator_name) {
    contextParts.push(moment.creator?.name || moment.creator_name);
  }
  const extra = contextParts.length > 0 ? ` · ${contextParts[0]}` : '';

  const maxHeadLen = Math.max(24, MAX_WHATSAPP_CHARS - suffix.length - emoji.length - 1);
  let headline = `${rawTitle}${extra}`;
  if (headline.length > maxHeadLen) {
    headline = `${headline.slice(0, Math.max(1, maxHeadLen - 1)).trim()}…`;
  }

  const fullText = `${emoji} ${headline}${suffix}`;
  if (fullText.length <= MAX_WHATSAPP_CHARS) return fullText;
  return fullText.slice(0, MAX_WHATSAPP_CHARS);
}

export function openWhatsAppShare(moment, baseUrl = SITE_URL) {
  const text = buildWhatsAppText(moment, baseUrl);
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  recordAction('share');
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }
  return whatsappUrl;
}

export async function copyToClipboard(text) {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast('Link copiado!', 'success', 2500);
      return true;
    }
  } catch {
    // fallback below
  }

  if (typeof document !== 'undefined') {
    const tempInput = document.createElement('textarea');
    tempInput.value = text;
    tempInput.setAttribute('readonly', '');
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.select();
    try {
      document.execCommand('copy');
      showToast('Link copiado!', 'success', 2500);
      return true;
    } catch {
      showToast('Não foi possível copiar o link.', 'error', 2500);
      return false;
    } finally {
      tempInput.remove();
    }
  }
  return false;
}
