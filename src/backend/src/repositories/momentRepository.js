import { getSupabaseAdminClient } from '../config/supabase.js';
import { getPaginationRange, mapSupabaseError } from './repositoryUtils.js';

const MOMENT_SELECT = `
  *,
  creator:creators(id, name, slug, handle, role, city, state_code, avatar_url, external_url),
  tournament:tournaments(id, name, edition, slug, city, state_code),
  player:players(id, nickname, full_name, slug, city, state_code, avatar_url)
`;

export function createMomentRepository(getClient = getSupabaseAdminClient) {
  return {
    async findMany({
      category = null,
      stateCodes = null,
      creatorId = null,
      tournamentId = null,
      matchId = null,
      playerId = null,
      onlyAvailable = true,
      page = 1,
      limit = 24,
    } = {}) {
      const client = getClient();
      const { from, to } = getPaginationRange(page, limit);

      let query = client
        .from('moments')
        .select(MOMENT_SELECT, { count: 'exact' })
        .order('is_featured', { ascending: false })
        .order('published_at', { ascending: false });

      if (onlyAvailable) {
        query = query.eq('is_available', true);
      }

      if (category && category !== 'all') {
        query = query.eq('category', category);
      }

      if (Array.isArray(stateCodes) && stateCodes.length > 0) {
        query = query.in('state_code', stateCodes);
      }

      if (creatorId) {
        query = query.eq('creator_id', creatorId);
      }

      if (tournamentId) {
        query = query.eq('tournament_id', tournamentId);
      }

      if (matchId) {
        query = query.eq('match_id', matchId);
      }

      if (playerId) {
        query = query.eq('player_id', playerId);
      }

      const { data, count, error } = await query.range(from, to);
      if (error) throw mapSupabaseError(error, 'Erro ao listar vídeos.');

      return { items: data || [], total: count ?? (data || []).length };
    },

    async findLatestPublishedAtByCreator() {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .select('creator_id, published_at')
        .eq('is_available', true)
        .order('published_at', { ascending: false });

      if (error) throw mapSupabaseError(error, 'Erro ao consultar recência dos criadores.');

      const latestByCreator = new Map();
      for (const row of data || []) {
        if (!latestByCreator.has(row.creator_id)) {
          latestByCreator.set(row.creator_id, row.published_at);
        }
      }
      return latestByCreator;
    },

    async findById(id, { includeUnavailable = false } = {}) {
      const client = getClient();
      let query = client.from('moments').select(MOMENT_SELECT).eq('id', id);

      if (!includeUnavailable) {
        query = query.eq('is_available', true);
      }

      const { data, error } = await query.maybeSingle();
      if (error) throw mapSupabaseError(error, 'Erro ao buscar vídeo.');
      return data || null;
    },

    async create(payload) {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .insert(payload)
        .select(MOMENT_SELECT)
        .single();

      if (error) throw mapSupabaseError(error, 'Erro ao cadastrar vídeo.');
      return data;
    },

    async update(id, payload) {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .update(payload)
        .eq('id', id)
        .select(MOMENT_SELECT)
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao atualizar vídeo.');
      return data || null;
    },

    async remove(id) {
      const client = getClient();
      const { data, error } = await client
        .from('moments')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw mapSupabaseError(error, 'Erro ao remover vídeo.');
      return Boolean(data);
    },

    async count() {
      const client = getClient();
      const { count, error } = await client
        .from('moments')
        .select('id', { count: 'exact', head: true });

      if (error) throw mapSupabaseError(error, 'Erro ao contar vídeos.');
      return count ?? 0;
    },
  };
}

export const momentRepository = createMomentRepository();
