import { KNOCKOUT_STAGES } from '../constants/domain.js';
import { AppError } from '../constants/errors.js';
import { REGION_FILTERS } from '../constants/regions.js';
import { matchRepository as defaultMatchRepository } from '../repositories/matchRepository.js';
import { momentRepository as defaultMomentRepository } from '../repositories/momentRepository.js';
import { buildKnockoutBracket } from './tournamentService.js';

const REGION_FILTER_SET = new Set(REGION_FILTERS);

export function createMatchService({
  matchRepository = defaultMatchRepository,
  momentRepository = defaultMomentRepository,
} = {}) {
  return {
    async listMatches({
      region = 'ALL',
      status = null,
      tournamentId = null,
      page = 1,
      limit = 20,
    } = {}) {
      const normalizedRegion =
        typeof region === 'string' ? region.trim().toUpperCase() : 'ALL';
      if (!REGION_FILTER_SET.has(normalizedRegion)) {
        throw AppError.badRequest('Filtro regional inválido.');
      }

      const { items, total } = await matchRepository.findMany({
        regionGroup: normalizedRegion,
        status,
        tournamentId,
        page,
        limit,
      });

      return {
        items,
        meta: {
          pagination: {
            page: Number(page) || 1,
            limit: Number(limit) || 20,
            total,
          },
        },
      };
    },

    async getMatchById(id) {
      const match = await matchRepository.findById(id);
      if (!match) {
        throw AppError.notFound('Partida não encontrada.');
      }

      const isKnockout =
        Boolean(match.is_knockout) ||
        (Boolean(match.tournament_id) && KNOCKOUT_STAGES.includes(match.stage));

      const [momentsResult, tournamentMatches] = await Promise.all([
        momentRepository.findMany({
          matchId: match.id,
          onlyAvailable: true,
          page: 1,
          limit: 50,
        }),
        isKnockout && match.tournament_id
          ? matchRepository.findByTournamentId(match.tournament_id)
          : Promise.resolve(null),
      ]);

      // CB09 & RF06: bracket is strictly null for group stage and standalone challenges
      const bracket =
        isKnockout && tournamentMatches
          ? {
              current_match_id: match.id,
              stages: buildKnockoutBracket(tournamentMatches),
            }
          : null;

      return {
        ...match,
        is_knockout: isKnockout,
        moments: momentsResult.items || [],
        summary: {
          notes: match.summary_notes || null,
          events: Array.isArray(match.summary_events) ? match.summary_events : [],
          broadcaster: match.broadcaster || null,
        },
        bracket,
      };
    },

    async createMatch(payload) {
      const normalized = {
        ...payload,
        tournament_id: payload.tournament_id ?? null,
        stage: payload.stage ?? 'friendly',
        bracket_slot: payload.bracket_slot ?? null,
        next_match_id: payload.next_match_id ?? null,
        home_score: payload.home_score ?? null,
        away_score: payload.away_score ?? null,
        home_penalty_score: payload.home_penalty_score ?? null,
        away_penalty_score: payload.away_penalty_score ?? null,
        tiebreaker_note: payload.tiebreaker_note ?? null,
        winner_team_id: payload.winner_team_id ?? null,
        status: payload.status ?? 'scheduled',
        venue_id: payload.venue_id ?? null,
        fallback_state_code: payload.fallback_state_code ?? null,
        live_started_at:
          payload.status === 'live' ? new Date().toISOString() : null,
        data_origin: 'manual_curation',
      };

      validateMatchBusinessRules(normalized);
      return matchRepository.create(normalized);
    },

    async updateMatch(id, payload) {
      const existing = await matchRepository.findById(id);
      if (!existing) {
        throw AppError.notFound('Partida não encontrada.');
      }

      const merged = {
        tournament_id:
          payload.tournament_id !== undefined
            ? payload.tournament_id
            : existing.tournament_id,
        stage: payload.stage !== undefined ? payload.stage : existing.stage,
        bracket_slot:
          payload.bracket_slot !== undefined
            ? payload.bracket_slot
            : existing.bracket_slot,
        next_match_id:
          payload.next_match_id !== undefined
            ? payload.next_match_id
            : existing.next_match_id,
        home_team_id:
          payload.home_team_id !== undefined
            ? payload.home_team_id
            : existing.home_team_id,
        away_team_id:
          payload.away_team_id !== undefined
            ? payload.away_team_id
            : existing.away_team_id,
        home_score:
          payload.home_score !== undefined ? payload.home_score : existing.home_score,
        away_score:
          payload.away_score !== undefined ? payload.away_score : existing.away_score,
        home_penalty_score:
          payload.home_penalty_score !== undefined
            ? payload.home_penalty_score
            : existing.home_penalty_score,
        away_penalty_score:
          payload.away_penalty_score !== undefined
            ? payload.away_penalty_score
            : existing.away_penalty_score,
        tiebreaker_note:
          payload.tiebreaker_note !== undefined
            ? payload.tiebreaker_note
            : existing.tiebreaker_note,
        winner_team_id:
          payload.winner_team_id !== undefined
            ? payload.winner_team_id
            : existing.winner_team_id,
        status: payload.status !== undefined ? payload.status : existing.status,
        venue_id:
          payload.venue_id !== undefined ? payload.venue_id : existing.venue_id,
        fallback_state_code:
          payload.fallback_state_code !== undefined
            ? payload.fallback_state_code
            : existing.fallback_state_code,
      };

      validateMatchBusinessRules(merged);

      const updateData = { ...payload };
      if (payload.status !== undefined) {
        if (payload.status === 'live' && existing.status !== 'live') {
          updateData.live_started_at = new Date().toISOString();
        } else if (payload.status !== 'live') {
          updateData.live_started_at = null;
        }
      }

      return matchRepository.update(id, updateData);
    },

    async deleteMatch(id) {
      const removed = await matchRepository.remove(id);
      if (!removed) {
        throw AppError.notFound('Partida não encontrada.');
      }
      return true;
    },

    async getMatchMoments(matchId, { limit = 6 } = {}) {
      const match = await matchRepository.findById(matchId);
      if (!match) {
        throw AppError.notFound('Partida não encontrada.');
      }

      const cappedLimit = Math.min(Math.max(1, Number(limit) || 6), 12);
      const matchMomentsRes = await momentRepository.findMany({
        matchId: match.id,
        onlyAvailable: true,
        page: 1,
        limit: cappedLimit,
      });

      const directItems = matchMomentsRes?.items || [];
      if (directItems.length > 0) {
        return { items: directItems.slice(0, cappedLimit), source: 'match' };
      }

      if (match.tournament_id) {
        const tournamentMomentsRes = await momentRepository.findMany({
          tournamentId: match.tournament_id,
          onlyAvailable: true,
          page: 1,
          limit: cappedLimit,
        });
        const fallbackItems = tournamentMomentsRes?.items || [];
        if (fallbackItems.length > 0) {
          return { items: fallbackItems.slice(0, cappedLimit), source: 'tournament' };
        }
      }

      return { items: [], source: 'none' };
    },
  };
}

function validateMatchBusinessRules(match) {
  if (match.home_team_id === match.away_team_id) {
    throw AppError.unprocessable(
      'As equipes mandante e visitante devem ser diferentes.',
    );
  }

  if (!match.tournament_id) {
    if (match.stage !== 'friendly') {
      throw AppError.unprocessable(
        'Partidas fora de torneio devem usar a fase Desafio Avulso (friendly).',
      );
    }
    if (match.bracket_slot !== null || match.next_match_id !== null) {
      throw AppError.unprocessable(
        'Desafios avulsos não podem possuir posição de chaveamento.',
      );
    }
    if (!match.venue_id && !match.fallback_state_code) {
      throw AppError.unprocessable(
        'Para desafios avulsos sem ginásio, informe a UF da partida.',
      );
    }
  }

  const hasHomePen =
    match.home_penalty_score !== null && match.home_penalty_score !== undefined;
  const hasAwayPen =
    match.away_penalty_score !== null && match.away_penalty_score !== undefined;
  if (hasHomePen !== hasAwayPen) {
    throw AppError.unprocessable(
      'Informe o placar de pênaltis das duas equipes ou deixe ambos em branco.',
    );
  }

  if (
    match.winner_team_id &&
    match.winner_team_id !== match.home_team_id &&
    match.winner_team_id !== match.away_team_id
  ) {
    throw AppError.unprocessable(
      'A equipe vencedora deve ser uma das duas equipes participantes da partida.',
    );
  }

  const isKnockout = KNOCKOUT_STAGES.includes(match.stage);
  const isFinishedDraw =
    match.status === 'finished' &&
    match.home_score !== null &&
    match.away_score !== null &&
    match.home_score === match.away_score;

  // RN06 & CB03: Knockout draw requires winner + (distinct penalties OR tiebreaker_note)
  if (isKnockout && isFinishedDraw) {
    const hasDistinctPenalties =
      hasHomePen &&
      hasAwayPen &&
      match.home_penalty_score !== match.away_penalty_score;
    const hasTiebreakerNote =
      typeof match.tiebreaker_note === 'string' &&
      match.tiebreaker_note.trim().length >= 3;

    if (!match.winner_team_id || (!hasDistinctPenalties && !hasTiebreakerNote)) {
      throw AppError.unprocessable(
        'Em empate eliminatório encerrado, informe a equipe vencedora junto com o placar de pênaltis ou o critério oficial de desempate.',
      );
    }
  }
}

export const matchService = createMatchService();
