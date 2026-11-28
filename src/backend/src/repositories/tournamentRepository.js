import { getSupabaseAdminClient } from '../config/supabase.js';
import {
  ensureUniqueSlug,
  getPaginationRange,
  mapSupabaseError,
  sanitizeSearchTerm,
} from './repositoryUtils.js';

const TOURNAMENT_SELECT = `
  *,
  venue:venues(id, name, slug, city, state_code, neighborhood, address_reference, photo_url),
  broadcaster:creators(id, name, slug, handle, role, city, state_code, avatar_url, external_url),
  top_scorer:players!tournaments_top_scorer_player_id_fkey(id, nickname, full_name, slug, position, city, state_code, avatar_url),
  mvp:players!tournaments_mvp_player_id_fkey(id, nickname, full_name, slug, position, city, state_code, avatar_url),
  entries:tournament_entries(
    id,
    placement,
    team:teams(id, name, short_name, slug, city, state_code, badge_url)
  )
`;

const ENTRY_SELECT = `
  id,
  tournament_id,
  team_id,
  placement,
  team:teams(id, name, short_name, slug, city, state_code, badge_url),
  entry_players:tournament_entry_players(
    player:players(id, nickname, full_name, slug, position, city, state_code, avatar_url)
  )
`;

export function createTournamentRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({
      stateCodes = null,
      status = null,
      search = '',
      page = 1,
      limit = 20,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('tournaments')
        .select(TOURNAMENT_SELECT, { count: 'exact' })
        .order('start_date', { ascending: false })
        .order('name', { ascending: true });

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      if (status) {
        query = query.eq('status', status);
      }

      const term = sanitizeSearchTerm(search);
      if (term) {
        query = query.or(
          `name.ilike.%${term}%,edition.ilike.%${term}%,city.ilike.%${term}%`,
        );
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar torneios.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('tournaments')
        .select(TOURNAMENT_SELECT)
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar torneio.');
      return data || null;
    },

    async findBySlug(slug) {
      const client = getClient();
      const { data, error } = await client
        .from('tournaments')
        .select(TOURNAMENT_SELECT)
        .eq('slug', slug)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar torneio.');
      return data || null;
    },

    async findByVenueId(venueId) {
      const client = getClient();
      const { data, error } = await client
        .from('tournaments')
        .select('id, name, edition, slug, city, state_code, start_date, end_date, status')
        .eq('venue_id', venueId)
        .order('start_date', { ascending: false });

      if (error) throw mapSupabaseError(error, 'Erro ao listar torneios do ginásio.');
      return data || [];
    },

    async findByBroadcasterId(creatorId) {
      const client = getClient();
      const { data, error } = await client
        .from('tournaments')
        .select('id, name, edition, slug, city, state_code, start_date, end_date, status')
        .eq('broadcaster_creator_id', creatorId)
        .order('start_date', { ascending: false });

      if (error) throw mapSupabaseError(error, 'Erro ao listar torneios do canal.');
      return data || [];
    },

    async findEntriesByTournamentId(tournamentId) {
      const client = getClient();
      const { data, error } = await client
        .from('tournament_entries')
        .select(ENTRY_SELECT)
        .eq('tournament_id', tournamentId)
        .order('created_at', { ascending: true });

      if (error) throw mapSupabaseError(error, 'Erro ao listar participantes e pódio.');

      return (data || []).map((entry) => ({
        id: entry.id,
        tournament_id: entry.tournament_id,
        team_id: entry.team_id,
        placement: entry.placement,
        team: entry.team || null,
        players: (entry.entry_players || []).map((row) => row.player).filter(Boolean),
      }));
    },

    async replaceEntries(tournamentId, entries) {
      const client = getClient();

      const { error: deleteError } = await client
        .from('tournament_entries')
        .delete()
        .eq('tournament_id', tournamentId);

      if (deleteError) {
        throw mapSupabaseError(deleteError, 'Erro ao atualizar participantes do torneio.');
      }

      if (!Array.isArray(entries) || entries.length === 0) {
        return [];
      }

      const rowsToInsert = entries.map((entry) => ({
        tournament_id: tournamentId,
        team_id: entry.team_id,
        placement: entry.placement || 'participant',
      }));

      const { data: insertedEntries, error: insertError } = await client
        .from('tournament_entries')
        .insert(rowsToInsert)
        .select('id, team_id, placement');

      if (insertError) {
        throw mapSupabaseError(insertError, 'Erro ao salvar pódio e equipes do torneio.');
      }

      const entryByTeamId = new Map(
        (insertedEntries || []).map((row) => [row.team_id, row.id]),
      );

      const playerRows = [];
      for (const entry of entries) {
        const entryId = entryByTeamId.get(entry.team_id);
        if (!entryId || !Array.isArray(entry.player_ids)) continue;
        const uniquePlayerIds = [...new Set(entry.player_ids)];
        for (const playerId of uniquePlayerIds) {
          playerRows.push({
            tournament_entry_id: entryId,
            player_id: playerId,
          });
        }
      }

      if (playerRows.length > 0) {
        const { error: playersError } = await client
          .from('tournament_entry_players')
          .insert(playerRows);

        if (playersError) {
          throw mapSupabaseError(
            playersError,
            'Erro ao vincular jogadores ao elenco do pódio.',
          );
        }
      }

      return this.findEntriesByTournamentId(tournamentId);
    },

    async create(payload) {
      const client = getClient();
      const slug = await ensureUniqueSlug(
        client,
        'tournaments',
        `${payload.name}-${payload.edition}`,
      );

      const { data, error } = await client
        .from('tournaments')
        .insert({ ...payload, slug })
        .select(TOURNAMENT_SELECT)
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar torneio.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const updateData = { ...payload };

      if (payload.name || payload.edition) {
        const current = await this.findById(id);
        if (!current) return null;
        updateData.slug = await ensureUniqueSlug(
          client,
          'tournaments',
          `${payload.name ?? current.name}-${payload.edition ?? current.edition}`,
          id,
        );
      }

      const { data, error } = await client
        .from('tournaments')
        .update(updateData)
        .eq('id', id)
        .select(TOURNAMENT_SELECT)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar torneio.');
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('tournaments')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover torneio.');
      return Boolean(data);
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('tournaments')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar torneios.');
      return count ?? 0;
    },
  };
}

export const tournamentRepository = createTournamentRepository();
