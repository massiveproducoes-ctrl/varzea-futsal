export const PORTAL_DEFAULT_NAME = 'Varzea Futsal';

export const TOURNAMENT_STATUSES = Object.freeze([
  'scheduled',
  'upcoming',
  'ongoing',
  'finished',
  'archived',
]);

export const TOURNAMENT_STATUS_LABELS_PT_BR = Object.freeze({
  scheduled: 'Previsto',
  upcoming: 'Em breve',
  ongoing: 'Em andamento',
  finished: 'Encerrado',
  archived: 'Arquivo histórico',
});

export const TOURNAMENT_ARCHIVE_DOC_TYPES = Object.freeze([
  'scoresheet',
  'photo',
  'document',
  'story',
]);

export const TOURNAMENT_ARCHIVE_DOC_TYPE_LABELS_PT_BR = Object.freeze({
  scoresheet: 'Súmula',
  photo: 'Registro Histórico',
  document: 'Regulamento / Tabela',
  story: 'Relato / Memória',
});

export const MATCH_STATUSES = Object.freeze([
  'scheduled',
  'live',
  'finished',
  'postponed',
  'cancelled',
]);

export const MATCH_STATUS_LABELS_PT_BR = Object.freeze({
  scheduled: 'Agendada',
  live: 'AO VIVO',
  finished: 'Encerrada',
  postponed: 'Adiada',
  cancelled: 'Cancelada',
});

export const MATCH_STAGES = Object.freeze([
  'group',
  'round_of_16',
  'quarterfinal',
  'semifinal',
  'third_place',
  'final',
  'friendly',
]);

export const KNOCKOUT_STAGES = Object.freeze([
  'round_of_16',
  'quarterfinal',
  'semifinal',
  'third_place',
  'final',
]);

export const MATCH_STAGE_LABELS_PT_BR = Object.freeze({
  group: 'Fase de Grupos',
  round_of_16: 'Oitavas de Final',
  quarterfinal: 'Quartas de Final',
  semifinal: 'Semifinal',
  third_place: 'Disputa de 3º Lugar',
  final: 'Final',
  friendly: 'Desafio Avulso',
});

export const MOMENT_CATEGORIES = Object.freeze([
  'goals',
  'edits',
  'narrations',
  'highlights',
  'dribbles',
  'saves',
  'memes',
]);

export const MOMENT_CATEGORY_LABELS_PT_BR = Object.freeze({
  goals: 'Gols',
  edits: 'Edits',
  narrations: 'Narrações',
  highlights: 'Highlights',
  dribbles: 'Dribles',
  saves: 'Defesas',
  memes: 'Memes',
});

export const MOMENT_PLATFORMS = Object.freeze([
  'youtube_shorts',
  'instagram_reels',
  'tiktok',
  'other',
]);

export const MOMENT_CONTENT_TYPES = Object.freeze([
  'reel',
  'highlight',
  'photo',
  'carousel',
  'live',
  'promo',
]);

export const MOMENT_CONTENT_TYPE_LABELS_PT_BR = Object.freeze({
  reel: 'Reel / Short',
  highlight: 'Highlight',
  photo: 'Foto',
  carousel: 'Carrossel',
  live: 'Transmissão LIVE',
  promo: 'Promo / Anúncio',
});

export const MOMENT_CARD_SIZES = Object.freeze(['9:16', '16:9', '1:1', '3:4']);

export const CREATOR_ROLES = Object.freeze([
  'broadcaster',
  'media',
  'narrator',
  'influencer',
  'editor',
]);

export const CREATOR_ROLE_LABELS_PT_BR = Object.freeze({
  broadcaster: 'Transmissão',
  media: 'Mídia Independente',
  narrator: 'Narrador',
  influencer: 'Influenciador',
  editor: 'Editor',
});

export const PLAYER_POSITIONS = Object.freeze([
  'goalkeeper',
  'defender',
  'winger',
  'pivot',
  'universal',
]);

export const PLAYER_POSITION_LABELS_PT_BR = Object.freeze({
  goalkeeper: 'Goleiro',
  defender: 'Fixo',
  winger: 'Ala',
  pivot: 'Pivô',
  universal: 'Universal',
});

export const TOURNAMENT_PLACEMENTS = Object.freeze([
  'champion',
  'runner_up',
  'third_place',
  'participant',
]);

export const TOURNAMENT_PLACEMENT_LABELS_PT_BR = Object.freeze({
  champion: 'Campeão',
  runner_up: 'Vice-campeão',
  third_place: '3º Lugar',
  participant: 'Participante',
});

export const DATA_ORIGINS = Object.freeze([
  'community_submission',
  'manual_curation',
  'automated_scraper',
  'ai_extraction',
]);

export const DATA_ORIGIN_LABELS_PT_BR = Object.freeze({
  community_submission: 'Submissão Comunitária',
  manual_curation: 'Curadoria Manual',
  automated_scraper: 'Coleta Automatizada',
  ai_extraction: 'Extração IA',
});

export const SUBMISSION_TYPES = Object.freeze([
  'match_result',
  'moment',
  'tournament',
  'player',
  'creator',
  'venue',
]);

export const SUBMISSION_STATUSES = Object.freeze(['pending', 'approved', 'rejected']);

export const REJECTION_REASONS = Object.freeze([
  'unreadable_or_insufficient_proof',
  'broken_or_expired_link',
  'duplicate_submission',
  'conflicts_with_official_source',
  'out_of_scope',
]);

export const REJECTION_REASON_LABELS_PT_BR = Object.freeze({
  unreadable_or_insufficient_proof: 'Prova ilegível ou insuficiente',
  broken_or_expired_link: 'Link inacessível ou expirado',
  duplicate_submission: 'Submissão duplicada',
  conflicts_with_official_source: 'Informação conflitante com fonte oficial',
  out_of_scope: 'Conteúdo fora do escopo do portal',
});

export const MEDIA_FOLDERS = Object.freeze([
  'teams',
  'players',
  'creators',
  'venues',
  'moments',
]);

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const ALLOWED_ARCHIVE_MIME_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export const PROOF_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const EDITORIAL_MEDIA_MAX_BYTES = 3 * 1024 * 1024;
export const STANDINGS_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const TOURNAMENT_ARCHIVE_MAX_BYTES = 10 * 1024 * 1024;
export const STALE_LIVE_THRESHOLD_HOURS = 3;
export const PROOF_SIGNED_URL_TTL_SECONDS = 300;
