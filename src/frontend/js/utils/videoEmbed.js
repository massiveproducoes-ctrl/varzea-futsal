import { safeUrl } from './dom.js';

const ALLOWED_IFRAME_PREFIXES = Object.freeze([
  'https://www.youtube.com/embed/',
  'https://www.tiktok.com/embed/v2/',
]);

function deriveNativeIframeSrc(rawExternalUrl) {
  const valid = safeUrl(rawExternalUrl);
  if (!valid) return null;

  try {
    const parsed = new URL(valid);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const shorts = parsed.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
      if (shorts) return `https://www.youtube.com/embed/${shorts[1]}`;
      const watchId = parsed.searchParams.get('v');
      if (parsed.pathname === '/watch' && watchId && /^[A-Za-z0-9_-]{11}$/.test(watchId)) {
        return `https://www.youtube.com/embed/${watchId}`;
      }
    }

    if (host === 'youtu.be') {
      const idMatch = parsed.pathname.match(/^\/([A-Za-z0-9_-]{11})/);
      if (idMatch) return `https://www.youtube.com/embed/${idMatch[1]}`;
    }

    if (host === 'tiktok.com' || host === 'm.tiktok.com') {
      const videoMatch = parsed.pathname.match(/\/video\/(\d+)/);
      if (videoMatch) return `https://www.tiktok.com/embed/v2/${videoMatch[1]}`;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * D08 & C06: Resolves exclusively native <iframe> playback without loading
 * third-party external CDN scripts. Falls back cleanly to 9:16 cover + direct link (CB01).
 */
export function resolveEmbedConfig(moment) {
  const externalUrl = safeUrl(moment?.external_url);
  const candidateEmbed =
    safeUrl(moment?.embed_url) || deriveNativeIframeSrc(externalUrl);

  const isAllowedIframe =
    Boolean(candidateEmbed) &&
    ALLOWED_IFRAME_PREFIXES.some((prefix) => candidateEmbed.startsWith(prefix));

  return {
    canEmbed: isAllowedIframe,
    iframeSrc: isAllowedIframe ? candidateEmbed : null,
    externalUrl,
  };
}
