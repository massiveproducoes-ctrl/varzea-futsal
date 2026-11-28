const POSITION_LABELS = Object.freeze({
  goalkeeper: 'Goleiro',
  defender: 'Fixo',
  winger: 'Ala',
  pivot: 'Pivô',
  universal: 'Universal',
});

const CATEGORY_LABELS = Object.freeze({
  goals: 'Gols',
  edits: 'Edits',
  narrations: 'Narrações',
  highlights: 'Highlights',
  dribbles: 'Dribles',
  saves: 'Defesas',
  memes: 'Memes',
});

const MATCH_STATUS_LABELS = Object.freeze({
  scheduled: 'Agendada',
  live: 'AO VIVO',
  finished: 'Encerrada',
  postponed: 'Adiada',
  cancelled: 'Cancelada',
});

const MATCH_STAGE_LABELS = Object.freeze({
  group: 'Fase de Grupos',
  round_of_16: 'Oitavas de Final',
  quarterfinal: 'Quartas de Final',
  semifinal: 'Semifinal',
  third_place: 'Disputa de 3º Lugar',
  final: 'Final',
  friendly: 'Desafio Avulso',
});

const TOURNAMENT_STATUS_LABELS = Object.freeze({
  scheduled: 'Previsto',
  upcoming: 'Em breve',
  ongoing: 'Em andamento',
  finished: 'Encerrado',
  archived: 'Arquivo histórico',
});

const CREATOR_ROLE_LABELS = Object.freeze({
  broadcaster: 'Transmissão',
  media: 'Mídia Independente',
  narrator: 'Narrador',
  influencer: 'Influenciador',
  editor: 'Editor',
});

const DATA_ORIGIN_LABELS = Object.freeze({
  community_submission: 'Submissão Comunitária',
  manual_curation: 'Curadoria Manual',
  automated_scraper: 'Coleta Automatizada',
  ai_extraction: 'Extração IA',
});

const REJECTION_REASON_LABELS = Object.freeze({
  unreadable_or_insufficient_proof: 'Prova ilegível ou insuficiente',
  broken_or_expired_link: 'Link inacessível ou expirado',
  duplicate_submission: 'Submissão duplicada',
  conflicts_with_official_source: 'Informação conflitante com fonte oficial',
  out_of_scope: 'Conteúdo fora do escopo do portal',
});

const TROPHY_LABELS = Object.freeze({
  champion: 'Campeão',
  runner_up: 'Vice-campeão',
  third_place: '3º Lugar',
  top_scorer: 'Artilheiro',
  mvp: 'MVP',
});

const SUBMISSION_TYPE_LABELS = Object.freeze({
  match_result: 'Resultado de Partida',
  moment: 'Vídeo / Lance 9:16',
  tournament: 'Torneio',
  player: 'Jogador',
  creator: 'Canal / Influenciador',
  venue: 'Ginásio',
});

export const TOURNAMENT_ARCHIVE_DOC_TYPE_LABELS_PT_BR = Object.freeze({
  scoresheet: 'Súmula',
  photo: 'Registro Histórico',
  document: 'Regulamento / Tabela',
  story: 'Relato / Memória',
});

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = String(Math.floor(total / 60)).padStart(2, '0');
  const secs = String(total % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function formatDateShort(dateString) {
  if (!dateString) return '—';
  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(dateString) ? `${dateString}T12:00:00` : dateString;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  const datePart = parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  const timePart = parsed.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

export function formatTournamentPeriod(startDate, endDate) {
  if (!startDate) return '—';
  if (!endDate || endDate === startDate) return formatDateShort(startDate);
  return `${formatDateShort(startDate)} — ${formatDateShort(endDate)}`;
}

export function getPositionLabel(code) {
  return POSITION_LABELS[code] || 'Não informada';
}

export function getCategoryLabel(code) {
  return CATEGORY_LABELS[code] || code || 'Vídeo';
}

export function getMatchStatusLabel(code) {
  return MATCH_STATUS_LABELS[code] || code || '—';
}

export function getMatchStageLabel(code) {
  return MATCH_STAGE_LABELS[code] || code || 'Partida';
}

export function getTournamentStatusLabel(code) {
  return TOURNAMENT_STATUS_LABELS[code] || code || '—';
}

export function getCreatorRoleLabel(code) {
  return CREATOR_ROLE_LABELS[code] || code || 'Mídia';
}

export function getDataOriginLabel(code) {
  return DATA_ORIGIN_LABELS[code] || code || '—';
}

export function getRejectionReasonLabel(code) {
  return REJECTION_REASON_LABELS[code] || code || '—';
}

export function getTrophyLabel(code) {
  return TROPHY_LABELS[code] || code || 'Prêmio';
}

export function getSubmissionTypeLabel(code) {
  return SUBMISSION_TYPE_LABELS[code] || code || 'Envio';
}

export function getArchiveDocTypeLabel(docType) {
  return TOURNAMENT_ARCHIVE_DOC_TYPE_LABELS_PT_BR[docType] || 'Documento';
}

// CB04: distinguish homonym players by nickname + full_name (when available) + city/UF
export function formatPlayerIdentity(player) {
  if (!player) return '';
  const namePart = player.full_name
    ? `${player.nickname} (${player.full_name})`
    : player.nickname;
  const locationPart =
    player.city && player.state_code ? ` · ${player.city}/${player.state_code}` : '';
  return `${namePart}${locationPart}`;
}

export function getInitials(text) {
  if (!text) return 'VF';
  const parts = String(text).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}
