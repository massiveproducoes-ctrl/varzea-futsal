import { getSupabaseAdminClient } from '../config/supabase.js';
import { getPaginationRange, mapSupabaseError } from './repositoryUtils.js';

async function hydrateMatches(client, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const teamIds = new Set();
  const venueIds = new Set();
  const creatorIds = new Set();
  const tournamentIds = new Set();

  for (const row of rows) {
    if (row.home_team_id) teamIds.add(row.home_team_id);
    if (row.away_team_id) teamIds.add(row.away_team_id);
    if (row.winner_team_id) teamIds.add(row.winner_team_id);
    if (row.venue_id) venueIds.add(row.venue_id);
    if (row.broadcaster_creator_id) creatorIds.add(row.broadcaster_creator_id);
    if (row.tournament_id) tournamentIds.add(row.tournament_id);
  }

  const [teamsRes, venuesRes, creatorsRes, tournamentsRes] = await Promise.all([
    teamIds.size > 0
      ? client
          .from('teams')
          .select('id, name, short_name, slug, city, state_code, badge_url')
          .in('id', [...teamIds])
      : Promise.resolve({ data: [], error: null }),
    venueIds.size > 0
      ? client
          .from('venues')
          .select('id, name, slug, city, state_code, neighborhood')
          .in('id', [...venueIds])
      : Promise.resolve({ data: [], error: null }),
    creatorIds.size > 0
      ? client
          .from('creators')
          .select('id, name, slug, handle, role, state_code, avatar_url, external_url')
          .in('id', [...creatorIds])
      : Promise.resolve({ data: [], error: null }),
    tournamentIds.size > 0
      ? client
          .from('tournaments')
          .select('id, name, edition, slug, city, state_code, status')
          .in('id', [...tournamentIds])
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (teamsRes.error) throw mapSupabaseError(teamsRes.error, 'Erro ao carregar equipes da partida.');
  if (venuesRes.error) throw mapSupabaseError(venuesRes.error, 'Erro ao carregar ginásios da partida.');
  if (creatorsRes.error) throw mapSupabaseError(creatorsRes.error, 'Erro ao carregar transmissões da partida.');
  if (tournamentsRes.error) throw mapSupabaseError(tournamentsRes.error, 'Erro ao carregar torneios da partida.');

  const teamMap = new Map((teamsRes.data || []).map((t) => [t.id, t]));
  const venueMap = new Map((venuesRes.data || []).map((v) => [v.id, v]));
  const creatorMap = new Map((creatorsRes.data || []).map((c) => [c.id, c]));
  const tournamentMap = new Map((tournamentsRes.data || []).map((t) => [t.id, t]));

  return rows.map((row) => ({
    ...row,
    home_team: teamMap.get(row.home_team_id) || null,
    away_team: teamMap.get(row.away_team_id) || null,
    winner_team: row.winner_team_id ? teamMap.get(row.winner_team_id) || null : null,
    venue: row.venue_id ? venueMap.get(row.venue_id) || null : null,
    broadcaster: row.broadcaster_creator_id
      ? creatorMap.get(row.broadcaster_creator_id) || null
      : null,
    tournament: row.tournament_id ? tournamentMap.get(row.tournament_id) || null : null,
  }));
}

export function createMatchRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({
      regionGroup = null,
      status = null,
      tournamentId = null,
      venueId = null,
      page = 1,
      limit = 20,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('v_matches_enriched')
        .select('*', { count: 'exact' })
        .order('kickoff_at', { ascending: false });

      if (regionGroup && regionGroup !== 'ALL') {
        query = query.eq('region_group', regionGroup);
      }

      if (status) {
        query = query.eq('status', status);
      }

      if (tournamentId) {
        query = query.eq('tournament_id', tournamentId);
      }

      if (venueId) {
        query = query.eq('venue_id', venueId);
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar partidas.');

      const items = await hydrateMatches(client, data || []);
      return { items, total: count ?? items.length };
    },

    async findForHome({ regionGroup = null, limit = 60 } = {}) {
      const client = getClient();
      let query = client
        .from('v_matches_enriched')
        .select('*')
        .neq('status', 'cancelled')
        .order('kickoff_at', { ascending: false })
        .limit(limit);

      if (regionGroup && regionGroup !== 'ALL') {
        query = query.eq('region_group', regionGroup);
      }

      const { data, error } = await query;
      if (error) throw mapSupabaseError(error, 'Erro ao listar partidas da Home.');

      return hydrateMatches(client, data || []);
    },

    async findById(id) {
      const client = getClient();
      const { data, error } = await client
        .from('v_matches_enriched')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao buscar partida.');
      if (!data) return null;

      const [hydrated] = await hydrateMatches(client, [data]);
      return hydrated;
    },

    async findByTournamentId(tournamentId) {
      const client = getClient();
      const { data, error } = await client
        .from('v_matches_enriched')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('bracket_slot', { ascending: true, nullsFirst: false })
        .order('kickoff_at', { ascending: true });

      if (error) throw mapSupabaseError(error, 'Erro ao listar partidas do torneio.');
      return hydrateMatches(client, data || []);
    },

    async findStaleLiveMatches() {
      const client = getClient();
      const { data, error } = await client
        .from('v_matches_enriched')
        .select('*')
        .eq('is_live_stale', true)
        .order('live_started_at', { ascending: true });

      if (error) throw mapSupabaseError(error, 'Erro ao verificar alertas de jogos ao vivo.');
      return hydrateMatches(client, data || []);
    },

    async create(payload) {
      const client = getClient();
      const { data, error } = await client
        .from('matches')
        .insert(payload)
        .select('id')
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar partida.');
      return this.findById(data.id);
    },

    async update(id, payload) {
      const client = getClient();
      const { data, error } = await client
        .from('matches')
        .update(payload)
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar partida.');
      if (!data) return null;
      return this.findById(data.id);
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('matches')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover partida.');
      return Boolean(data);
    },

    async hasActiveOrUpcomingMatchWindow({
      lookbackHours = 4,
      lookaheadHours = 6,
    } = {}) {
      const client = getClient();
      const now = Date.now();
      const windowStart = new Date(now - lookbackHours * 3600 * 1000).toISOString();
      const windowEnd = new Date(now + lookaheadHours * 3600 * 1000).toISOString();

      const [liveRes, windowRes] = await Promise.all([
        client
          .from('matches')
          .select('id')
          .eq('status', 'live')
          .limit(1),
        client
          .from('matches')
          .select('id')
          .in('status', ['scheduled', 'live'])
          .gte('kickoff_at', windowStart)
          .lte('kickoff_at', windowEnd)
          .limit(1),
      ]);

      if (liveRes.error) {
        throw mapSupabaseError(liveRes.error, 'Erro ao verificar jogos ao vivo para o radar.');
      }
      if (windowRes.error) {
        throw mapSupabaseError(windowRes.error, 'Erro ao verificar janela de jogos para o radar.');
      }

      return Boolean(
        (liveRes.data && liveRes.data.length > 0) ||
          (windowRes.data && windowRes.data.length > 0),
      );
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('matches')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar partidas.');
      return count ?? 0;
    },
  };
}

export const matchRepository = createMatchRepository();
