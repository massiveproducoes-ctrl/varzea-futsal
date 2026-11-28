export const PORTAL_NAME = 'Varzea Futsal';
export const PORTAL_SHORT_MARK = 'VF';

export const SITE_URL =
  (typeof window !== 'undefined' &&
    (window.__APP_CONFIG__?.SITE_URL || window.location?.origin)) ||
  'https://varzeafutsal.pages.dev';

// Link configurável do Grupo Oficial (WhatsApp ou Telegram) exibido no toast após curtir e no modal
export const OFFICIAL_GROUP_URL =
  (typeof window !== 'undefined' && window.__APP_CONFIG__?.OFFICIAL_GROUP_URL) ||
  'https://chat.whatsapp.com/varzeafutsal';
export const OFFICIAL_GROUP_LABEL = 'Entrar no grupo oficial';
export const OFFICIAL_GROUP_TOAST_MESSAGE =
  'Curtiu o lance? Entre no nosso grupo oficial para mandar sugestões e acompanhar os jogos';

// Bloco promocional / anúncio criativo configurável dentro do Mosaico Bento
// Para usar um GIF ou banner de imagem, preencha `imageUrl` com a URL pública da mídia.
export const BENTO_PROMO_CARD = Object.freeze({
  enabled: true,
  badge: 'Parceiro',
  title: 'Sua marca na quadra da várzea',
  subtitle: 'Anuncie seu torneio, escolinha ou marca esportiva no mosaico principal.',
  ctaLabel: 'Falar com a curadoria',
  href: '/submit',
  imageUrl: '',
  cardSize: '1:1',
});

// Banner horizontal de quebra visual entre o Mosaico Bento e "Criadores e Canais"
export const HOME_BREAK_BANNER = Object.freeze({
  enabled: true,
  eyebrow: 'Espaço Parceiro · Varzea Futsal',
  title: 'Tem um torneio, marca esportiva ou canal de transmissão?',
  subtitle:
    'Destaque seu campeonato ou produto para quem vive o futsal de várzea no Pará, Norte e Nordeste.',
  ctaLabel: 'Entrar no grupo oficial',
  href: OFFICIAL_GROUP_URL,
  imageUrl: '',
});

export const MOMENT_CONTENT_TYPE_OPTIONS = Object.freeze([
  { value: 'reel', label: 'Reel / Short' },
  { value: 'highlight', label: 'Highlight' },
  { value: 'photo', label: 'Foto' },
  { value: 'carousel', label: 'Carrossel' },
  { value: 'live', label: 'Transmissão LIVE' },
  { value: 'promo', label: 'Promo / Anúncio' },
]);

export const MOMENT_CARD_SIZE_OPTIONS = Object.freeze([
  { value: '9:16', label: '9:16 (Vertical)' },
  { value: '16:9', label: '16:9 (Horizontal)' },
  { value: '1:1', label: '1:1 (Quadrado)' },
  { value: '3:4', label: '3:4 (Retrato)' },
]);

export const ADMIN_TOKEN_STORAGE_KEY = 'varzea_futsal_admin_token';

export const LOCAL_API_BASE_URL = 'http://localhost:3001/api/v1';
export const PRODUCTION_API_BASE_URL =
  'https://varzea-futsal-production.up.railway.app/api/v1';

export function getApiBaseUrl() {
  if (typeof window !== 'undefined') {
    if (window.__APP_CONFIG__?.API_BASE_URL) {
      return window.__APP_CONFIG__.API_BASE_URL.replace(/\/+$/, '');
    }
    const meta =
      typeof document !== 'undefined'
        ? document.querySelector('meta[name="api-base-url"]')
        : null;
    if (meta?.content) {
      return meta.content.replace(/\/+$/, '');
    }
    const host = window.location?.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return LOCAL_API_BASE_URL;
    }
  }
  return PRODUCTION_API_BASE_URL;
}

export const REGION_OPTIONS = Object.freeze([
  { value: 'ALL', label: 'Todos' },
  { value: 'PA', label: 'PA' },
  { value: 'AP', label: 'AP' },
  { value: 'AM', label: 'AM' },
  { value: 'NE', label: 'NE' },
  { value: 'OTHER', label: 'Outros (NO/BR)' },
]);

export const MOMENT_CATEGORY_OPTIONS = Object.freeze([
  { value: 'all', label: 'Todos' },
  { value: 'goals', label: 'Gols' },
  { value: 'edits', label: 'Edits' },
  { value: 'narrations', label: 'Narrações' },
  { value: 'highlights', label: 'Highlights' },
  { value: 'dribbles', label: 'Dribles' },
  { value: 'saves', label: 'Defesas' },
  { value: 'memes', label: 'Memes' },
]);

export const BRAZILIAN_STATE_CODES = Object.freeze([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]);
