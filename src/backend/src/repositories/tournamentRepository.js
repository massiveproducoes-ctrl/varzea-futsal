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
      statuses = null,
      city = '',
      search = '',
      page = 1,
      limit = 20,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('tournaments')
        .select(TOURNAMENT_SELECT, { count: 'exact' })
        .order('start_date', { ascending: false, nullsFirst: false })
        .order('name', { ascending: true });

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      if (Array.isArray(statuses) && statuses.length > 0) {
        query = query.in('status', statuses);
      } else if (status) {
        query = query.eq('status', status);
      }

      const cleanCity = sanitizeSearchTerm(city);
      if (cleanCity) {
        query = query.ilike('city', `%${cleanCity}%`);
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

    async findCountsByTournamentIds(ids) {
      if (!Array.isArray(ids) || ids.length === 0) {
        return { momentsCount: new Map(), archivesCount: new Map() };
      }
      const client = getClient();
      const [momentsRes, archivesRes] = await Promise.all([
        client
          .from('moments')
          .select('tournament_id')
          .in('tournament_id', ids)
          .eq('is_available', true),
        client.from('tournament_archives').select('tournament_id').in('tournament_id', ids),
      ]);

      const momentsCount = new Map();
      const archivesCount = new Map();

      if (!momentsRes.error && Array.isArray(momentsRes.data)) {
        for (const row of momentsRes.data) {
          momentsCount.set(row.tournament_id, (momentsCount.get(row.tournament_id) || 0) + 1);
        }
      }
      if (!archivesRes.error && Array.isArray(archivesRes.data)) {
        for (const row of archivesRes.data) {
          archivesCount.set(row.tournament_id, (archivesCount.get(row.tournament_id) || 0) + 1);
        }
      }

      return { momentsCount, archivesCount };
    },

    async findStandingsByTournamentId(tournamentId) {
      const client = getClient();
      const { data, error } = await client
        .from('tournament_standings')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('group_name', { ascending: true })
        .order('position', { ascending: true })
        .order('points', { ascending: false })
        .order('goal_diff', { ascending: false });

      if (error) {
        // Gracefully return empty if table hasn't been migrated yet
        if (error.code === '42P01' || error.code === 'PGRST205') return [];
        throw mapSupabaseError(error, 'Erro ao buscar tabela de classificação.');
      }
      return data || [];
    },

    async listStandings(tournamentId) {
      return this.findStandingsByTournamentId(tournamentId);
    },

    async replaceStandings(tournamentId, groupNameOrRows, maybeRows = null) {
      const client = getClient();
      const isPerGroup = typeof groupNameOrRows === 'string' && Array.isArray(maybeRows);
      const groupName = isPerGroup ? groupNameOrRows.trim() || 'Classificação Geral' : null;
      const rows = isPerGroup ? maybeRows : groupNameOrRows;

      let delQuery = client
        .from('tournament_standings')
        .delete()
        .eq('tournament_id', tournamentId);
      if (groupName) {
        delQuery = delQuery.eq('group_name', groupName);
      }
      const { error: delError } = await delQuery;

      if (delError) {
        throw mapSupabaseError(delError, 'Erro ao limpar tabela de classificação anterior.');
      }

      if (!Array.isArray(rows) || rows.length === 0) {
        return [];
      }

      const normalized = rows.map((row, index) => {
        const gf = Math.max(0, Number(row.goals_for) || 0);
        const ga = Math.max(0, Number(row.goals_against) || 0);
        const gd = gf - ga;
        return {
          tournament_id: tournamentId,
          group_name:
            groupName ||
            String(row.group_name || 'Classificação Geral').trim() ||
            'Classificação Geral',
          position: Math.max(1, Number(row.position) || index + 1),
          team_name: String(row.team_name || '').trim(),
          played: Math.max(0, Number(row.played) || 0),
          wins: Math.max(0, Number(row.wins) || 0),
          draws: Math.max(0, Number(row.draws) || 0),
          losses: Math.max(0, Number(row.losses) || 0),
          goals_for: gf,
          goals_against: ga,
          goal_diff: gd,
          points: Number(row.points) || 0,
        };
      });

      const { data, error: insError } = await client
        .from('tournament_standings')
        .insert(normalized)
        .select('*')
        .order('group_name', { ascending: true })
        .order('position', { ascending: true });

      if (insError) {
        throw mapSupabaseError(insError, 'Erro ao salvar tabela de classificação.');
      }
      return data || [];
    },

    async findArchivesByTournamentId(tournamentId, { docType = null } = {}) {
      const client = getClient();
      let query = client
        .from('tournament_archives')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('recorded_year', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });

      if (docType) {
        query = query.eq('doc_type', docType);
      }

      const { data, error } = await query;

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return [];
        throw mapSupabaseError(error, 'Erro ao buscar acervo histórico do torneio.');
      }
      return data || [];
    },

    async listArchives(tournamentId, options = {}) {
      return this.findArchivesByTournamentId(tournamentId, options);
    },

    async createArchive(tournamentId, payload) {
      const client = getClient();
      const { data, error } = await client
        .from('tournament_archives')
        .insert({ ...payload, tournament_id: tournamentId })
        .select('*')
        .single();

      if (error) {
        throw mapSupabaseError(error, 'Erro ao adicionar documento ao acervo.');
      }
      return data;
    },

    async removeArchive(archiveId) {
      const client = getClient();
      const { data, error } = await client
        .from('tournament_archives')
        .delete()
        .eq('id', archiveId)
        .select('id')
        .maybeSingle();

      if (error) {
        throw mapSupabaseError(error, 'Erro ao remover documento do acervo.');
      }
      return Boolean(data);
    },

    async deleteArchive(archiveId) {
      return this.removeArchive(archiveId);
    },

    async listHistoricalArchive() {
      const client = getClient();
      const { data, error } = await client
        .from('tournaments')
        .select(TOURNAMENT_SELECT)
        .in('status', ['archived', 'finished'])
        .order('season_year', { ascending: false, nullsFirst: false })
        .order('start_date', { ascending: false, nullsFirst: false });

      if (error) {
        throw mapSupabaseError(error, 'Erro ao listar acervo histórico de torneios.');
      }

      const items = data || [];
      const ids = items.map((t) => t.id).filter(Boolean);
      const counts = await this.findCountsByTournamentIds(ids);

      return items.map((t) => ({
        ...t,
        moments_count: counts.momentsCount.get(t.id) || 0,
        archives_count: counts.archivesCount.get(t.id) || 0,
      }));
    },

    async create(payload) {
      const client = getClient();
      const slugBase = payload.slug?.trim() || `${payload.name}-${payload.edition || payload.season_year || ''}`;
      const slug = await ensureUniqueSlug(client, 'tournaments', slugBase);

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

      if (payload.slug || payload.name || payload.edition) {
        const current = await this.findById(id);
        if (!current) return null;
        const slugBase =
          payload.slug?.trim() ||
          `${payload.name ?? current.name}-${payload.edition ?? current.edition}`;
        updateData.slug = await ensureUniqueSlug(client, 'tournaments', slugBase, id);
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
